const { app, BrowserWindow, ipcMain, protocol, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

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
const CONFIG_DEFAULT = {
  printerName: '',
  usePrinterDefaultPageSize: false,
};

let mainWindow = null;
let printQueue = Promise.resolve();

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

function registerGraciasProtocol() {
  protocol.handle('gracias', async (request) => {
    try {
      const parsedUrl = new URL(request.url);
      let reqPath = decodeURIComponent(parsedUrl.pathname || '/');
      if (reqPath === '/' || reqPath === '') {
        reqPath = '/index.html';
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
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        });
      }

      const ext = path.extname(targetFile).toLowerCase();
      const mimeType = MIME_TYPES[ext] || 'application/octet-stream';
      const fileData = await fs.promises.readFile(targetFile);
      return new Response(fileData, {
        status: 200,
        headers: { 'Content-Type': mimeType },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Not found';
      return new Response(msg, { status: 404 });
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
      },
    });

    await printWin.loadFile(tempFilePath);

    const scrollHeightPx = await printWin.webContents.executeJavaScript(`
      (async () => {
        if (document.fonts && document.fonts.ready) {
          await document.fonts.ready;
        }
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

function isAllowedInAppUrl(targetUrl) {
  if (targetUrl.startsWith('gracias://')) return true;
  const devUrl = process.env.ELECTRON_DEV_URL;
  if (devUrl) {
    try {
      const targetOrigin = new URL(targetUrl).origin;
      const devOrigin = new URL(devUrl).origin;
      return targetOrigin === devOrigin;
    } catch {
      return false;
    }
  }
  return false;
}

function handleExternalNavigation(url) {
  if (
    url.startsWith('http://') ||
    url.startsWith('https://') ||
    url.startsWith('tel:')
  ) {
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
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow) return;
    mainWindow.maximize();
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedInAppUrl(url)) {
      return { action: 'allow' };
    }
    handleExternalNavigation(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedInAppUrl(url)) {
      event.preventDefault();
      handleExternalNavigation(url);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const devUrl = process.env.ELECTRON_DEV_URL;
  if (devUrl) {
    const cleanBase = devUrl.replace(/\/+$/, '');
    void mainWindow.loadURL(`${cleanBase}/#/admin`);
  } else {
    void mainWindow.loadURL('gracias://pos/index.html#/admin');
  }
}

function registerIpcHandlers() {
  ipcMain.handle('gracias:get-printers', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return [];
    const printers = await mainWindow.webContents.getPrintersAsync();
    return printers;
  });

  ipcMain.handle('gracias:get-config', () => {
    return readPosConfig();
  });

  ipcMain.handle('gracias:save-config', (_event, partial) => {
    return writePosConfig(partial);
  });

  ipcMain.handle('gracias:get-app-version', () => {
    return app.getVersion();
  });

  ipcMain.handle('gracias:print-thermal', async (_event, payload) => {
    const config = readPosConfig();
    const paperWidth = payload?.paperWidth === '58mm' ? '58mm' : '80mm';
    const customerHtml = payload?.customerHtml || payload?.html;
    const kitchenHtml =
      payload?.printKitchenCopy && payload?.kitchenHtml
        ? payload.kitchenHtml
        : null;

    if (!customerHtml) {
      return { ok: false, error: 'Empty thermal receipt HTML' };
    }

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

  ipcMain.handle('gracias:print-test', async (_event, paperWidth) => {
    const config = readPosConfig();
    const widthMode = paperWidth === '58mm' ? '58mm' : '80mm';
    const testHtml = buildFrenchTestTicketHtml(widthMode);
    return enqueuePrintJob(() =>
      printSingleTicketHtml(testHtml, widthMode, config)
    );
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
