const {
  app,
  BrowserWindow,
  ipcMain,
  protocol,
  session,
  shell,
} = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {
  getSafeDevOrigin,
  isAllowedInAppUrl,
  isAuthorizedIpcEvent,
  isSafeLocalImageFilename,
  isTrustedExternalUrl,
  validateImageCacheUrl,
  validateLocalImageSavePayload,
  validatePaperWidth,
  validatePrintThermalPayload,
  validateSaveConfigPayload,
  validateStorageKey,
  validateStorageWritePayload,
} = require('./security.cjs');

// Disable remote debugging / Node-mode inspection in packaged production builds
if (app.isPackaged) {
  for (const switchName of ['remote-debugging-port', 'remote-debugging-pipe', 'inspect', 'inspect-brk']) {
    if (app.commandLine.hasSwitch(switchName)) {
      app.commandLine.removeSwitch(switchName);
    }
  }
}

// Register custom secure protocol before app ready
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'gracias',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

// Allow incoming order alert chimes via Web Audio without waiting for first user click
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
};

const DIST_DIR = path.resolve(__dirname, '../dist');
const DIST_INDEX_PATH = path.join(DIST_DIR, 'index.html');
const CONFIG_DEFAULT = {
  printerName: '',
  usePrinterDefaultPageSize: false,
};

const ELECTRON_CSP = [
  "default-src 'self' gracias:",
  "script-src 'self' gracias:",
  "style-src 'self' 'unsafe-inline' gracias: https://fonts.googleapis.com",
  "font-src 'self' gracias: https://fonts.gstatic.com data:",
  "img-src 'self' gracias: data: blob: https:",
  "connect-src 'self' gracias: https://*.supabase.co wss://*.supabase.co",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

let mainWindow = null;
let printQueue = Promise.resolve();
const storageWriteQueues = new Map();

function getPosDataDir() {
  return path.join(app.getPath('userData'), 'pos-data');
}

function getPosImagesDir() {
  return path.join(getPosDataDir(), 'images');
}

function getImageExtensionFromUrlOrMime(rawUrl, contentType) {
  const mime = String(contentType || '').toLowerCase();
  if (mime.includes('image/webp')) return '.webp';
  if (mime.includes('image/png')) return '.png';
  if (mime.includes('image/jpeg') || mime.includes('image/jpg')) return '.jpg';

  try {
    const ext = path.extname(new URL(rawUrl).pathname).toLowerCase();
    if (ext === '.webp' || ext === '.png' || ext === '.jpg' || ext === '.jpeg') {
      return ext === '.jpeg' ? '.jpg' : ext;
    }
  } catch {
    // Fallback below
  }
  return '.webp';
}

async function saveLocalImageBuffer(fileName, buffer) {
  const imagesDir = getPosImagesDir();
  await fs.promises.mkdir(imagesDir, { recursive: true });
  const targetPath = path.resolve(imagesDir, fileName);
  if (!targetPath.startsWith(imagesDir + path.sep)) {
    throw new Error('Invalid image path');
  }
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  try {
    await fs.promises.writeFile(tmpPath, buffer);
    await atomicRenameWithRetry(tmpPath, targetPath);
    return {
      ok: true,
      fileName,
      localUrl: `gracias://pos/local-images/${encodeURIComponent(fileName)}`,
    };
  } catch (err) {
    await fs.promises.unlink(tmpPath).catch(() => {});
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Image write failed',
    };
  }
}

async function cacheRemoteImageToDisk(rawUrl) {
  const urlHash = crypto.createHash('sha256').update(rawUrl).digest('hex').slice(0, 24);
  const imagesDir = getPosImagesDir();

  // Fast path: check if already cached on disk
  for (const ext of ['.webp', '.png', '.jpg']) {
    const existingName = `${urlHash}${ext}`;
    const existingPath = path.join(imagesDir, existingName);
    try {
      const stat = await fs.promises.stat(existingPath);
      if (stat.isFile() && stat.size > 0) {
        return {
          ok: true,
          fileName: existingName,
          localUrl: `gracias://pos/local-images/${existingName}`,
        };
      }
    } catch {
      // Not cached yet
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(rawUrl, { signal: controller.signal });
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` };
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.toLowerCase().startsWith('image/')) {
      return { ok: false, error: 'Non-image response' };
    }
    const arrayBuf = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    if (!buffer.length || buffer.length > 5 * 1024 * 1024) {
      return { ok: false, error: 'Image too large or empty' };
    }
    const ext = getImageExtensionFromUrlOrMime(rawUrl, contentType);
    const fileName = `${urlHash}${ext}`;
    return await saveLocalImageBuffer(fileName, buffer);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Image download failed',
    };
  } finally {
    clearTimeout(timer);
  }
}

function enqueueStorageWrite(key, taskFn) {
  const prev = storageWriteQueues.get(key) || Promise.resolve();
  const next = prev.then(taskFn, taskFn);
  storageWriteQueues.set(
    key,
    next.catch(() => {})
  );
  return next;
}

async function readPosDataFile(key) {
  const dataDir = getPosDataDir();
  const targetPath = path.resolve(dataDir, key);
  if (!targetPath.startsWith(dataDir + path.sep)) {
    throw new Error('Invalid storage path');
  }
  try {
    const raw = await fs.promises.readFile(targetPath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return null;
    }
    // Preserve corrupted file once for recovery diagnostics rather than crashing POS
    try {
      const backupPath = `${targetPath}.corrupt-${Date.now()}`;
      await fs.promises.rename(targetPath, backupPath);
    } catch {
      // Ignore backup rename failure
    }
    return null;
  }
}

async function atomicRenameWithRetry(tmpPath, targetPath) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      await fs.promises.rename(tmpPath, targetPath);
      return;
    } catch (err) {
      const code = err && err.code;
      if ((code === 'EPERM' || code === 'EBUSY' || code === 'EACCES') && attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, 25 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
}

async function writePosDataFile(key, serializedJson) {
  return enqueueStorageWrite(key, async () => {
    const dataDir = getPosDataDir();
    await fs.promises.mkdir(dataDir, { recursive: true });
    const targetPath = path.resolve(dataDir, key);
    if (!targetPath.startsWith(dataDir + path.sep)) {
      throw new Error('Invalid storage path');
    }
    const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.${Math.random()
      .toString(36)
      .slice(2, 6)}.tmp`;
    try {
      await fs.promises.writeFile(tmpPath, serializedJson, 'utf8');
      await atomicRenameWithRetry(tmpPath, targetPath);
      return { ok: true };
    } catch (err) {
      await fs.promises.unlink(tmpPath).catch(() => {});
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Disk write failed',
      };
    }
  });
}

function getConfigPath() {
  return path.join(app.getPath('userData'), 'pos-config.json');
}

function readPosConfig() {
  try {
    const raw = fs.readFileSync(getConfigPath(), 'utf8');
    const parsed = JSON.parse(raw);
    return {
      printerName:
        typeof parsed.printerName === 'string' ? parsed.printerName : '',
      usePrinterDefaultPageSize: Boolean(parsed.usePrinterDefaultPageSize),
    };
  } catch {
    return { ...CONFIG_DEFAULT };
  }
}

function writePosConfig(partial) {
  const current = readPosConfig();
  const next = {
    printerName:
      typeof partial?.printerName === 'string'
        ? partial.printerName
        : current.printerName,
    usePrinterDefaultPageSize:
      typeof partial?.usePrinterDefaultPageSize === 'boolean'
        ? partial.usePrinterDefaultPageSize
        : current.usePrinterDefaultPageSize,
  };
  fs.mkdirSync(path.dirname(getConfigPath()), { recursive: true });
  fs.writeFileSync(getConfigPath(), JSON.stringify(next, null, 2), 'utf8');
  return next;
}

function resolveAppIcon() {
  const buildIcon = path.join(__dirname, '../build/icon.png');
  if (fs.existsSync(buildIcon)) return buildIcon;
  const publicLogo = path.join(__dirname, '../public/logo.png');
  if (fs.existsSync(publicLogo)) return publicLogo;
  return undefined;
}

function buildProtocolHeaders(contentType) {
  return {
    'Content-Type': contentType,
    'Content-Security-Policy': ELECTRON_CSP,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  };
}

function registerGraciasProtocol() {
  protocol.handle('gracias', async (request) => {
    try {
      const parsedUrl = new URL(request.url);
      let reqPath = decodeURIComponent(parsedUrl.pathname || '/');
      if (reqPath === '/' || reqPath === '') {
        reqPath = '/index.html';
      }

      // Serve locally cached POS menu images from userData/pos-data/images/
      if (reqPath.startsWith('/local-images/')) {
        const fileName = reqPath.slice('/local-images/'.length);
        if (!isSafeLocalImageFilename(fileName)) {
          return new Response('Forbidden', { status: 403 });
        }
        const imagesDir = getPosImagesDir();
        const imgPath = path.resolve(imagesDir, fileName);
        if (!imgPath.startsWith(imagesDir + path.sep)) {
          return new Response('Forbidden', { status: 403 });
        }
        try {
          const imgData = await fs.promises.readFile(imgPath);
          const ext = path.extname(imgPath).toLowerCase();
          const mimeType = MIME_TYPES[ext] || 'image/webp';
          return new Response(imgData, {
            status: 200,
            headers: {
              ...buildProtocolHeaders(mimeType),
              'Cache-Control': 'public, max-age=31536000, immutable',
            },
          });
        } catch {
          return new Response('Not found', { status: 404 });
        }
      }

      const relativePath = reqPath.replace(/^\/+/, '');
      const resolvedPath = path.resolve(DIST_DIR, relativePath);

      // Strict path-traversal protection
      if (
        resolvedPath !== DIST_DIR &&
        !resolvedPath.startsWith(DIST_DIR + path.sep)
      ) {
        return new Response('Forbidden', { status: 403 });
      }

      let targetFile = resolvedPath;
      let existsAsFile = false;
      try {
        const stat = await fs.promises.stat(targetFile);
        existsAsFile = stat.isFile();
      } catch {
        existsAsFile = false;
      }

      if (!existsAsFile) {
        const fallbackIndex = path.join(DIST_DIR, 'index.html');
        const indexData = await fs.promises.readFile(fallbackIndex);
        return new Response(indexData, {
          status: 200,
          headers: buildProtocolHeaders('text/html; charset=utf-8'),
        });
      }

      const ext = path.extname(targetFile).toLowerCase();
      const mimeType = MIME_TYPES[ext] || 'application/octet-stream';
      const fileData = await fs.promises.readFile(targetFile);
      return new Response(fileData, {
        status: 200,
        headers: buildProtocolHeaders(mimeType),
      });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}

function enqueuePrintJob(taskFn) {
  const job = printQueue.then(taskFn, taskFn);
  printQueue = job.catch(() => {});
  return job;
}

async function printSingleTicketHtml(html, paperWidth, config) {
  const widthMode = paperWidth === '58mm' ? '58mm' : '80mm';
  const tempFileName = `gracias-ticket-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}.html`;
  const tempFilePath = path.join(app.getPath('temp'), tempFileName);

  let printWin = null;
  try {
    await fs.promises.writeFile(tempFilePath, html, 'utf8');

    printWin = new BrowserWindow({
      show: false,
      width: widthMode === '58mm' ? 280 : 380,
      height: 800,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true,
        allowRunningInsecureContent: false,
        webviewTag: false,
        devTools: false,
      },
    });

    printWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    printWin.webContents.on('will-navigate', (event) => {
      event.preventDefault();
    });

    await printWin.loadFile(tempFilePath);

    const scrollHeightPx = await printWin.webContents.executeJavaScript(`
      (async () => {
        if (document.fonts && document.fonts.ready) {
          await document.fonts.ready;
        }
        const imgs = Array.from(document.images || []);
        await Promise.all(
          imgs.map((img) => {
            if (img.complete && img.naturalWidth > 0) {
              return typeof img.decode === 'function'
                ? img.decode().catch(() => {})
                : Promise.resolve();
            }
            return new Promise((resolve) => {
              const done = () => resolve();
              img.addEventListener('load', done, { once: true });
              img.addEventListener('error', done, { once: true });
              setTimeout(done, 2000);
            });
          })
        );
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve))
        );
        return Math.ceil(
          document.documentElement.scrollHeight ||
            document.body.scrollHeight ||
            200
        );
      })()
    `);

    const pageWidthMicrons = widthMode === '58mm' ? 58000 : 80000;
    const pageHeightMicrons = Math.max(
      55000,
      Math.ceil(Number(scrollHeightPx || 200) * 264.583) + 6000
    );

    const pageSizeOpt = config.usePrinterDefaultPageSize
      ? {}
      : {
          pageSize: {
            width: pageWidthMicrons,
            height: pageHeightMicrons,
          },
        };

    const result = await new Promise((resolve) => {
      printWin.webContents.print(
        {
          silent: true,
          printBackground: true,
          deviceName: config.printerName ? config.printerName : undefined,
          margins: { marginType: 'none' },
          copies: 1,
          ...pageSizeOpt,
        },
        (success, failureReason) => {
          if (success) {
            resolve({ ok: true });
          } else {
            resolve({
              ok: false,
              error: failureReason || 'Thermal print failed',
            });
          }
        }
      );
    });

    return result;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Thermal print error',
    };
  } finally {
    if (printWin && !printWin.isDestroyed()) {
      printWin.destroy();
    }
    await fs.promises.unlink(tempFilePath).catch(() => {});
  }
}

function buildFrenchTestTicketHtml(paperWidth) {
  const widthMode = paperWidth === '58mm' ? '58mm' : '80mm';
  const safeWidth = widthMode === '58mm' ? '48mm' : '72mm';
  const nowStr = new Date().toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  return `<!doctype html>
<html lang="fr" dir="ltr">
  <head>
    <meta charset="UTF-8" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'none'; script-src 'none'; frame-src 'none';" />
    <title>Test Impression Gracias</title>
    <style>
      @page { size: ${widthMode} auto; margin: 0; }
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body {
        width: ${safeWidth};
        background: #FFFFFF;
        color: #000000;
        direction: ltr;
        font-family: 'Courier New', 'Consolas', 'Arial', monospace;
        font-size: ${widthMode === '58mm' ? '11px' : '12px'};
        line-height: 1.35;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .ticket {
        width: ${safeWidth};
        padding: 3mm 1mm 5mm;
        border: 1.5px solid #000000;
      }
      .ruler {
        display: flex;
        justify-content: space-between;
        border-bottom: 1.5px dashed #000000;
        padding-bottom: 3px;
        margin-bottom: 6px;
        font-size: 10px;
        font-weight: 800;
      }
      .center { text-align: center; }
      .brand { font-size: 18px; font-weight: 900; letter-spacing: 2px; }
      .title { font-size: 12px; font-weight: 800; margin-top: 4px; }
      .meta { font-size: 11px; font-weight: 700; margin-top: 4px; }
      .divider { border-top: 1px dashed #000000; margin: 6px 0; }
      .ruler-bottom {
        display: flex;
        justify-content: space-between;
        border-top: 1.5px dashed #000000;
        padding-top: 3px;
        margin-top: 6px;
        font-size: 10px;
        font-weight: 800;
      }
    </style>
  </head>
  <body dir="ltr">
    <div class="ticket" dir="ltr" lang="fr">
      <div class="ruler">
        <span>|&lt; 0mm</span>
        <span>TEST ${widthMode}</span>
        <span>${safeWidth} &gt;|</span>
      </div>
      <div class="center brand">GRACIAS POS</div>
      <div class="center title">TEST D'IMPRESSION THERMIQUE</div>
      <div class="divider"></div>
      <div class="center meta">Format papier : ${widthMode} (zone ${safeWidth})</div>
      <div class="center meta">Date : ${nowStr}</div>
      <div class="divider"></div>
      <div class="center meta">Alignement &amp; découpe OK</div>
      <div class="ruler-bottom">
        <span>|&lt; GAUCHE</span>
        <span>CENTRE</span>
        <span>DROITE &gt;|</span>
      </div>
    </div>
  </body>
</html>`;
}

function handleExternalNavigation(url) {
  if (isTrustedExternalUrl(url)) {
    void shell.openExternal(url);
  }
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    title: 'Gracias POS',
    width: 1366,
    height: 820,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#FFFFFF',
    icon: resolveAppIcon(),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      devTools: !app.isPackaged,
      autoplayPolicy: 'no-user-gesture-required',
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow) return;
    mainWindow.maximize();
    mainWindow.show();
  });

  if (app.isPackaged) {
    mainWindow.setMenuBarVisibility(false);
    mainWindow.removeMenu();
    mainWindow.webContents.on('devtools-opened', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.closeDevTools();
      }
    });
    mainWindow.webContents.on('before-input-event', (event, input) => {
      const key = String(input.key || '').toLowerCase();
      const isDevToolsShortcut =
        key === 'f12' ||
        ((input.control || input.meta) &&
          input.shift &&
          (key === 'i' || key === 'j' || key === 'c')) ||
        (input.meta && input.alt && key === 'i');
      if (isDevToolsShortcut) {
        event.preventDefault();
      }
    });
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    handleExternalNavigation(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (
      !isAllowedInAppUrl(
        url,
        process.env.ELECTRON_DEV_URL,
        app.isPackaged,
        DIST_INDEX_PATH
      )
    ) {
      event.preventDefault();
      handleExternalNavigation(url);
    }
  });

  let usedFileFallback = false;
  const loadBundledFallback = async () => {
    if (!mainWindow || mainWindow.isDestroyed() || usedFileFallback) return;
    usedFileFallback = true;
    try {
      await mainWindow.loadFile(DIST_INDEX_PATH, { hash: '/admin' });
    } catch {
      // Nothing further to load
    }
  };

  mainWindow.webContents.on(
    'did-fail-load',
    (_event, errorCode, _errorDescription, _validatedURL, isMainFrame) => {
      // Ignore ERR_ABORTED (-3) from intentional redirects
      if (!isMainFrame || errorCode === -3) return;
      void loadBundledFallback();
    }
  );

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const safeDevOrigin = getSafeDevOrigin(
    process.env.ELECTRON_DEV_URL,
    app.isPackaged
  );
  if (safeDevOrigin) {
    void mainWindow.loadURL(`${safeDevOrigin}/#/admin`).catch(() => {
      void mainWindow
        ?.loadURL('gracias://pos/index.html#/admin')
        .catch(() => loadBundledFallback());
    });
  } else {
    void mainWindow
      .loadURL('gracias://pos/index.html#/admin')
      .catch(() => loadBundledFallback());
  }
}

function assertAuthorizedSender(event) {
  if (
    !isAuthorizedIpcEvent(
      event,
      mainWindow,
      process.env.ELECTRON_DEV_URL,
      app.isPackaged,
      DIST_INDEX_PATH
    )
  ) {
    throw new Error('Unauthorized IPC sender');
  }
}

function registerIpcHandlers() {
  ipcMain.handle('gracias:get-printers', async (event) => {
    assertAuthorizedSender(event);
    if (!mainWindow || mainWindow.isDestroyed()) return [];
    const printers = await mainWindow.webContents.getPrintersAsync();
    return printers;
  });

  ipcMain.handle('gracias:get-config', (event) => {
    assertAuthorizedSender(event);
    return readPosConfig();
  });

  ipcMain.handle('gracias:save-config', (event, partial) => {
    assertAuthorizedSender(event);
    const check = validateSaveConfigPayload(partial);
    if (!check.ok) {
      throw new Error(check.error);
    }
    return writePosConfig(check.value);
  });

  ipcMain.handle('gracias:get-app-version', (event) => {
    assertAuthorizedSender(event);
    return app.getVersion();
  });

  ipcMain.handle('gracias:print-thermal', async (event, payload) => {
    assertAuthorizedSender(event);
    const check = validatePrintThermalPayload(payload);
    if (!check.ok) {
      return { ok: false, error: check.error };
    }

    const config = readPosConfig();
    const { paperWidth, customerHtml, kitchenHtml } = check.value;

    const firstRes = await enqueuePrintJob(() =>
      printSingleTicketHtml(customerHtml, paperWidth, config)
    );
    if (!firstRes.ok) {
      return firstRes;
    }

    if (kitchenHtml) {
      const secondRes = await enqueuePrintJob(() =>
        printSingleTicketHtml(kitchenHtml, paperWidth, config)
      );
      return secondRes;
    }

    return { ok: true };
  });

  ipcMain.handle('gracias:print-test', async (event, paperWidth) => {
    assertAuthorizedSender(event);
    const widthCheck = validatePaperWidth(paperWidth);
    if (!widthCheck.ok) {
      return { ok: false, error: widthCheck.error };
    }
    const config = readPosConfig();
    const testHtml = buildFrenchTestTicketHtml(widthCheck.value);
    return enqueuePrintJob(() =>
      printSingleTicketHtml(testHtml, widthCheck.value, config)
    );
  });

  ipcMain.handle('storage:read', async (event, key) => {
    assertAuthorizedSender(event);
    const keyCheck = validateStorageKey(key);
    if (!keyCheck.ok) {
      throw new Error(keyCheck.error);
    }
    return readPosDataFile(keyCheck.value);
  });

  ipcMain.handle('storage:write', async (event, key, data) => {
    assertAuthorizedSender(event);
    const check = validateStorageWritePayload(key, data);
    if (!check.ok) {
      return { ok: false, error: check.error };
    }
    return writePosDataFile(check.value.key, check.value.serialized);
  });

  ipcMain.handle('images:cache-url', async (event, rawUrl) => {
    assertAuthorizedSender(event);
    const check = validateImageCacheUrl(rawUrl);
    if (!check.ok) {
      return { ok: false, error: check.error };
    }
    return cacheRemoteImageToDisk(check.value);
  });

  ipcMain.handle('images:save-local', async (event, payload) => {
    assertAuthorizedSender(event);
    const check = validateLocalImageSavePayload(payload);
    if (!check.ok) {
      return { ok: false, error: check.error };
    }
    return saveLocalImageBuffer(check.value.fileName, check.value.buffer);
  });

  ipcMain.handle('images:list-local', async (event) => {
    assertAuthorizedSender(event);
    try {
      const entries = await fs.promises.readdir(getPosImagesDir());
      return entries.filter((f) => isSafeLocalImageFilename(f));
    } catch {
      return [];
    }
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      if (!mainWindow.isVisible()) mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    // Deny sensitive browser permission requests by default (camera, mic, geo, etc.)
    session.defaultSession.setPermissionRequestHandler(
      (_webContents, _permission, callback) => {
        callback(false);
      }
    );

    registerGraciasProtocol();
    registerIpcHandlers();
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
