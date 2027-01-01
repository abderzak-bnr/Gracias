import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire, registerHooks, stripTypeScriptTypes } from 'node:module';

const require = createRequire(import.meta.url);
const rootDir = path.resolve(import.meta.dirname, '..');

// Register lightweight in-process TS loader using Node's built-in stripTypeScriptTypes
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !path.extname(specifier) &&
      context.parentURL?.startsWith('file://')
    ) {
      const parentDir = path.dirname(new URL(context.parentURL).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
      const candidateTs = path.resolve(parentDir, `${specifier}.ts`);
      if (fs.existsSync(candidateTs)) {
        return {
          url: `file:///${candidateTs.replace(/\\/g, '/')}`,
          shortCircuit: true,
        };
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith('.ts')) {
      const filePath = new URL(url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
      const raw = fs.readFileSync(filePath, 'utf8');
      const stripped = stripTypeScriptTypes(raw, { mode: 'strip' });
      return {
        format: 'module',
        source: stripped,
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
});

const electronSecurity = require('../electron/security.cjs');
const frontendSecurity = await import('../src/lib/security.ts');
const thermalPrinter = await import('../src/lib/thermalPrinter.ts');

test('Electron URL & DevTools isolation rules', () => {
  assert.equal(
    electronSecurity.isAllowedInAppUrl(
      'gracias://pos/index.html#/admin',
      undefined,
      true
    ),
    true
  );
  assert.equal(
    electronSecurity.isAllowedInAppUrl(
      'http://localhost:5173/#/admin',
      'http://localhost:5173',
      false
    ),
    true
  );
  // Packaged build must ignore ELECTRON_DEV_URL even if set by an attacker
  assert.equal(
    electronSecurity.isAllowedInAppUrl(
      'http://localhost:5173/#/admin',
      'http://localhost:5173',
      true
    ),
    false
  );
  assert.equal(
    electronSecurity.isAllowedInAppUrl(
      'https://evil.example.com',
      'https://evil.example.com',
      false
    ),
    false
  );

  // shell.openExternal allows HTTPS public domains only
  assert.equal(
    electronSecurity.isTrustedExternalUrl('https://supabase.com/docs'),
    true
  );
  assert.equal(
    electronSecurity.isTrustedExternalUrl('http://example.com'),
    false
  );
  assert.equal(
    electronSecurity.isTrustedExternalUrl('file:///C:/Windows/System32/cmd.exe'),
    false
  );
  assert.equal(
    electronSecurity.isTrustedExternalUrl('javascript:alert(1)'),
    false
  );
  assert.equal(
    electronSecurity.isTrustedExternalUrl('tel:0560687462'),
    false
  );
  assert.equal(
    electronSecurity.isTrustedExternalUrl('https://localhost:3000'),
    false
  );
});

test('Electron IPC sender and payload validation', () => {
  const fakeWebContents = { getURL: () => 'gracias://pos/index.html#/admin' };
  const fakeMainWindow = {
    isDestroyed: () => false,
    webContents: fakeWebContents,
  };

  assert.equal(
    electronSecurity.isAuthorizedIpcEvent(
      {
        sender: fakeWebContents,
        senderFrame: { url: 'gracias://pos/index.html#/admin' },
      },
      fakeMainWindow,
      undefined,
      true
    ),
    true
  );

  assert.equal(
    electronSecurity.isAuthorizedIpcEvent(
      {
        sender: fakeWebContents,
        senderFrame: { url: 'https://attacker.example/' },
      },
      fakeMainWindow,
      undefined,
      true
    ),
    false
  );

  assert.equal(electronSecurity.validateSaveConfigPayload(null).ok, false);
  assert.equal(electronSecurity.validateSaveConfigPayload([]).ok, false);
  assert.equal(
    electronSecurity.validateSaveConfigPayload({
      printerName: 'EPSON\nMALICIOUS',
    }).ok,
    false
  );
  assert.equal(
    electronSecurity.validateSaveConfigPayload({
      usePrinterDefaultPageSize: 'yes',
    }).ok,
    false
  );
  assert.deepEqual(
    electronSecurity.validateSaveConfigPayload({
      printerName: '  EPSON TM-T20III  ',
      usePrinterDefaultPageSize: true,
    }),
    {
      ok: true,
      value: {
        printerName: 'EPSON TM-T20III',
        usePrinterDefaultPageSize: true,
      },
    }
  );

  // Print HTML XSS rejection & CSP injection
  assert.equal(
    electronSecurity.validatePrintThermalPayload({
      paperWidth: '80mm',
      customerHtml: '<html><body><script>alert(1)</script></body></html>',
    }).ok,
    false
  );
  assert.equal(
    electronSecurity.validatePrintThermalPayload({
      paperWidth: '80mm',
      customerHtml: '<img src="x" onerror="alert(1)">',
    }).ok,
    false
  );
  assert.equal(
    electronSecurity.validatePrintThermalPayload({
      paperWidth: '99mm',
      customerHtml: '<div>Ticket</div>',
    }).ok,
    false
  );

  const validPrint = electronSecurity.validatePrintThermalPayload({
    paperWidth: '80mm',
    customerHtml:
      '<!doctype html><html><head><meta charset="UTF-8"></head><body><div>OK</div></body></html>',
    printKitchenCopy: false,
  });
  assert.equal(validPrint.ok, true);
  assert.match(validPrint.value.customerHtml, /Content-Security-Policy/);

  // Persistent POS disk storage whitelist & payload validation
  assert.equal(electronSecurity.validateStorageKey('orders.json').ok, true);
  assert.equal(electronSecurity.validateStorageKey('settings.json').ok, true);
  assert.equal(electronSecurity.validateStorageKey('../secrets.json').ok, false);
  assert.equal(electronSecurity.validateStorageKey('pos-config.json').ok, false);
  assert.equal(
    electronSecurity.validateStorageWritePayload('menu.json', { ok: true }).ok,
    true
  );
  assert.equal(
    electronSecurity.validateStorageWritePayload('menu.json', undefined).ok,
    false
  );
  assert.equal(
    electronSecurity.validateStorageWritePayload('../../etc/passwd', {}).ok,
    false
  );

  // Local image cache validation (Electron disk image storage)
  assert.equal(electronSecurity.isSafeLocalImageFilename('abc123.webp'), true);
  assert.equal(electronSecurity.isSafeLocalImageFilename('../evil.webp'), false);
  assert.equal(electronSecurity.isSafeLocalImageFilename('evil.svg'), false);
  assert.equal(
    electronSecurity.validateImageCacheUrl('https://ujnntyurubbitsusjxjq.supabase.co/storage/v1/object/public/menu-images/items/a.webp').ok,
    true
  );
  assert.equal(
    electronSecurity.validateImageCacheUrl('http://127.0.0.1/secret.png').ok,
    false
  );
  assert.equal(
    electronSecurity.validateLocalImageSavePayload({
      fileName: 'local-1.webp',
      base64Data: 'UklGRg==',
    }).ok,
    true
  );
  assert.equal(
    electronSecurity.validateLocalImageSavePayload({
      fileName: '../local-1.webp',
      base64Data: 'UklGRg==',
    }).ok,
    false
  );
});

test('Customer order input validation & bounds', () => {
  const sampleItem = {
    lineId: '1',
    item: {
      id: '11111111-1111-1111-1111-111111111111',
      categoryId: 'tacos',
      name: { fr: 'Tacos', ar: 'تاكوس' },
      description: { fr: '', ar: '' },
      price: 550,
      image: '',
    },
    quantity: 1,
    selectedSupplements: [],
    note: '',
    unitTotal: 550,
  };

  assert.equal(
    frontendSecurity.validateCustomerOrderInput({
      fulfillment: 'dine-in',
      tableNumber: '5',
      items: [],
    }).ok,
    false
  );

  assert.equal(
    frontendSecurity.validateCustomerOrderInput({
      fulfillment: 'delivery',
      phone: '12345',
      address: 'Takbou',
      items: [sampleItem],
    }).ok,
    false
  );

  assert.equal(
    frontendSecurity.validateCustomerOrderInput({
      fulfillment: 'dine-in',
      items: [{ ...sampleItem, quantity: 0 }],
    }).ok,
    false
  );

  assert.equal(
    frontendSecurity.validateCustomerOrderInput({
      fulfillment: 'dine-in',
      items: [{ ...sampleItem, note: 'x'.repeat(201) }],
    }).ok,
    false
  );

  assert.equal(
    frontendSecurity.validateCustomerOrderInput({
      fulfillment: 'delivery',
      phone: '0560687462',
      address: 'Takbou / Medea',
      items: [sampleItem],
    }).ok,
    true
  );
});

test('Image upload MIME, extension & magic-bytes validation', () => {
  const pngHeader = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13,
  ]);
  const jpegHeader = new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1,
  ]);
  const webpHeader = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x12, 0, 0, 0, 0x57, 0x45, 0x42, 0x50,
  ]);
  const htmlSpoof = new TextEncoder().encode('<html><script>alert(1)</script>');
  const exeSpoof = new Uint8Array([
    0x4d, 0x5a, 0x90, 0, 0x03, 0, 0, 0, 0x04, 0, 0, 0,
  ]);

  assert.equal(
    frontendSecurity.validateImageFileMetaAndBytes({
      mimeType: 'image/png',
      fileName: 'burger.png',
      fileSizeBytes: 1024,
      headerBytes: pngHeader,
    }).ok,
    true
  );
  assert.equal(
    frontendSecurity.validateImageFileMetaAndBytes({
      mimeType: 'image/jpeg',
      fileName: 'burger.jpg',
      fileSizeBytes: 1024,
      headerBytes: jpegHeader,
    }).ok,
    true
  );
  assert.equal(
    frontendSecurity.validateImageFileMetaAndBytes({
      mimeType: 'image/webp',
      fileName: 'burger.webp',
      fileSizeBytes: 1024,
      headerBytes: webpHeader,
    }).ok,
    true
  );

  // Reject SVG, spoofed HTML/EXE, oversized files
  assert.equal(
    frontendSecurity.validateImageFileMetaAndBytes({
      mimeType: 'image/svg+xml',
      fileName: 'xss.svg',
      fileSizeBytes: 512,
      headerBytes: htmlSpoof,
    }).ok,
    false
  );
  assert.equal(
    frontendSecurity.validateImageFileMetaAndBytes({
      mimeType: 'image/png',
      fileName: 'fake.png',
      fileSizeBytes: 512,
      headerBytes: htmlSpoof,
    }).ok,
    false
  );
  assert.equal(
    frontendSecurity.validateImageFileMetaAndBytes({
      mimeType: 'image/png',
      fileName: 'payload.png',
      fileSizeBytes: 512,
      headerBytes: exeSpoof,
    }).ok,
    false
  );
  assert.equal(
    frontendSecurity.validateImageFileMetaAndBytes({
      mimeType: 'image/png',
      fileName: 'huge.png',
      fileSizeBytes: 11 * 1024 * 1024,
      headerBytes: pngHeader,
    }).ok,
    false
  );
});

test('Thermal receipt HTML escaping prevents XSS & rejects tampered strings', () => {
  const maliciousOrder = {
    id: 'ord-1',
    order_number: '#GR-999<script>alert(1)</script>',
    source: 'qr',
    order_type: 'delivery',
    status: 'rejected',
    table_number: '5"><img src=x onerror=alert(1)>',
    customer_phone: '0560<script>',
    delivery_address: '<svg onload=alert(1)>Takbou',
    items: [
      {
        item_id: 'item-1',
        name_fr: 'Tacos <b>XSS</b>',
        name_ar: 'تاكوس',
        size: 'L',
        qty: 1,
        unit_price: 750,
        supplements: [],
        note: '<script>steal()</script>',
        line_total: 'NaN<script>',
      },
    ],
    subtotal: 750,
    delivery_fee: 100,
    total: 850,
    rejection_reason: '<img src=x onerror=alert(2)>',
    printed_at: null,
    created_at: '2026-12-30T12:00:00Z',
  };

  const customerHtml = thermalPrinter.buildCustomerReceiptBodyHtml(maliciousOrder);
  const kitchenHtml = thermalPrinter.buildKitchenTicketBodyHtml(maliciousOrder);

  assert.equal(customerHtml.includes('<script>'), false);
  assert.equal(customerHtml.includes('<img src=x'), false);
  assert.equal(customerHtml.includes('<svg'), false);
  assert.equal(kitchenHtml.includes('<script>'), false);
  assert.ok(customerHtml.includes('<img class="receipt-logo" src="data:image/jpeg;base64,'));
  assert.equal((customerHtml.match(/<img\b/gi) ?? []).length, 1);
  assert.ok(customerHtml.includes('&lt;script&gt;'));
  assert.ok(customerHtml.includes('&lt;img src=x onerror=alert(2)&gt;'));
  assert.ok(customerHtml.includes('0 DA')); // coerced NaN safely

  // Confirm a clean real receipt with embedded inline logo passes Electron IPC print validator
  const cleanOrder = {
    ...maliciousOrder,
    order_number: '#GR-101',
    status: 'accepted',
    table_number: '3',
    customer_phone: '0560687462',
    delivery_address: 'Takbou / Medea',
    rejection_reason: null,
    items: [
      {
        item_id: 'item-1',
        name_fr: 'Tacos Mixte',
        name_ar: 'تاكوس ميكس',
        size: 'L',
        qty: 1,
        unit_price: 750,
        supplements: [],
        line_total: 750,
      },
    ],
  };
  const cleanDoc = thermalPrinter.buildThermalDocumentHtml(cleanOrder, {
    printer_width: '80mm',
    print_kitchen_copy: false,
  });
  const printValidation = electronSecurity.validatePrintThermalPayload({
    paperWidth: '80mm',
    customerHtml: cleanDoc,
    printKitchenCopy: false,
  });
  assert.equal(printValidation.ok, true);
});

test('Static security invariants across Electron, React, API, and SQL migrations', () => {
  const mainCjs = fs.readFileSync(path.join(rootDir, 'electron/main.cjs'), 'utf8');
  assert.match(mainCjs, /nodeIntegration:\s*false/);
  assert.match(mainCjs, /contextIsolation:\s*true/);
  assert.match(mainCjs, /sandbox:\s*true/);
  assert.match(mainCjs, /webSecurity:\s*true/);
  assert.match(mainCjs, /allowRunningInsecureContent:\s*false/);
  assert.match(mainCjs, /devTools:\s*!app\.isPackaged/);

  const receiptTpl = fs.readFileSync(
    path.join(rootDir, 'src/components/admin/ThermalReceiptTemplate.tsx'),
    'utf8'
  );
  assert.equal(receiptTpl.includes('dangerouslySetInnerHTML'), false);

  const rlsSql = fs.readFileSync(
    path.join(
      rootDir,
      'supabase/migrations/20261230170000_security_rls_and_admin_roles.sql'
    ),
    'utf8'
  );
  assert.match(rlsSql, /ENABLE ROW LEVEL SECURITY/);
  assert.match(rlsSql, /CREATE OR REPLACE FUNCTION public\.is_admin\(\)/);

  const pricingSql = fs.readFileSync(
    path.join(
      rootDir,
      'supabase/migrations/20261230170100_server_side_order_pricing_and_validation.sql'
    ),
    'utf8'
  );
  assert.match(pricingSql, /SECURITY DEFINER/);
  assert.match(pricingSql, /SET search_path = public, pg_temp/);
  assert.match(pricingSql, /FROM public\.menu_items/);
  assert.match(pricingSql, /FROM public\.store_settings/);
  assert.match(pricingSql, /v_total := v_subtotal \+ v_delivery_fee/);

  const vercelJson = JSON.parse(
    fs.readFileSync(path.join(rootDir, 'vercel.json'), 'utf8')
  );
  const headerKeys = new Set(
    (vercelJson.headers?.[0]?.headers ?? []).map((h) => h.key)
  );
  assert.ok(headerKeys.has('Content-Security-Policy'));
  assert.ok(headerKeys.has('Strict-Transport-Security'));
  assert.ok(headerKeys.has('X-Content-Type-Options'));
  assert.ok(headerKeys.has('Referrer-Policy'));

  const viteCfg = fs.readFileSync(path.join(rootDir, 'vite.config.ts'), 'utf8');
  assert.match(viteCfg, /sourcemap:\s*false/);
});

test('Slug validation, text sanitization & keep-alive handler security', async () => {
  assert.equal(frontendSecurity.isSafeCategorySlug('tacos-xl'), true);
  assert.equal(frontendSecurity.isSafeCategorySlug('Tacos'), false);
  assert.equal(frontendSecurity.isSafeCategorySlug('../admin'), false);
  assert.equal(
    frontendSecurity.sanitizeText('  Hello\u0000\u0007World  ', 50),
    'HelloWorld'
  );

  const { default: keepAliveHandler } = await import('../api/keep-alive.js');
  const makeRes = () => {
    const headers = {};
    let statusCode = 200;
    let body = null;
    return {
      headers,
      get statusCode() {
        return statusCode;
      },
      get body() {
        return body;
      },
      setHeader(k, v) {
        headers[k] = v;
      },
      status(code) {
        statusCode = code;
        return this;
      },
      json(data) {
        body = data;
        return this;
      },
    };
  };

  // Rejects non-GET/HEAD
  const postRes = makeRes();
  await keepAliveHandler({ method: 'POST', headers: {} }, postRes);
  assert.equal(postRes.statusCode, 405);

  // Rejects unauthorized when CRON_SECRET is set
  const prevSecret = process.env.CRON_SECRET;
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_ANON_KEY;
  try {
    process.env.CRON_SECRET = 'test-cron-secret';
    const unauthRes = makeRes();
    await keepAliveHandler(
      { method: 'GET', headers: { authorization: 'Bearer wrong' } },
      unauthRes
    );
    assert.equal(unauthRes.statusCode, 401);

    // Rejects non-HTTPS Supabase URL
    delete process.env.CRON_SECRET;
    process.env.SUPABASE_URL = 'http://insecure.supabase.co';
    process.env.SUPABASE_ANON_KEY = 'anon-key';
    const httpRes = makeRes();
    await keepAliveHandler({ method: 'GET', headers: {} }, httpRes);
    assert.equal(httpRes.statusCode, 500);
  } finally {
    if (prevSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = prevSecret;
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_ANON_KEY;
    else process.env.SUPABASE_ANON_KEY = prevKey;
  }
});
