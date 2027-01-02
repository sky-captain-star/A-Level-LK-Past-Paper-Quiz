import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { chromium } from 'playwright';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'screenshots');
const MANIFEST_PATH = fs.existsSync(path.join(ROOT, 'manifest.webmanifest'))
  ? path.join(ROOT, 'manifest.webmanifest')
  : path.join(ROOT, 'manifest.json');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2'
};

function startServer() {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let filePath = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html');
      }
      if (!filePath.startsWith(ROOT) || !fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}/` });
    });
  });
}

async function waitForSettled(page) {
  await page.evaluate(async () => {
    if (document.fonts?.ready) await document.fonts.ready;
    if (window.MathJax?.typesetPromise) {
      await window.MathJax.typesetPromise([document.body]).catch(() => {});
    }
  });
  await page.waitForTimeout(350);
}

async function captureSet(browser, baseUrl, shots, config) {
  const context = await browser.newContext({
    viewport: { width: config.width, height: config.height },
    deviceScaleFactor: 1,
    isMobile: config.formFactor === 'narrow',
    hasTouch: config.formFactor === 'narrow'
  });
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await waitForSettled(page);

  for (const shot of shots) {
    if (typeof shot.setup === 'function') {
      await shot.setup(page);
      await waitForSettled(page);
    }
    const outFile = path.join(OUT_DIR, shot.file);
    await page.screenshot({ path: outFile, fullPage: false });
  }
  await context.close();
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const { server, baseUrl } = await startServer();
  const browser = await chromium.launch();

  try {
    const mobileShots = [
      { file: 'mobile-home.png' },
      {
        file: 'mobile-quiz.png',
        setup: async p => {
          const start = p.locator('#start');
          if (await start.count()) await start.click();
        }
      },
      {
        file: 'mobile-checked.png',
        setup: async p => {
          const opt = p.locator('#options .option').first();
          if (await opt.count()) await opt.click();
          const check = p.locator('#check');
          if (await check.count() && await check.isEnabled()) await check.click();
        }
      }
    ];

    const desktopShots = [
      { file: 'desktop-home.png' },
      {
        file: 'desktop-quiz.png',
        setup: async p => {
          const start = p.locator('#start');
          if (await start.count()) await start.click();
        }
      }
    ];

    await captureSet(browser, baseUrl, mobileShots, { width: 540, height: 960, formFactor: 'narrow' });
    await captureSet(browser, baseUrl, desktopShots, { width: 1280, height: 720, formFactor: 'wide' });

    const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
    manifest.screenshots = [
      ...mobileShots.map((s, i) => ({
        src: `./screenshots/${s.file}`,
        sizes: '540x960',
        type: 'image/png',
        form_factor: 'narrow',
        label: `Mobile quiz view ${i + 1}`
      })),
      ...desktopShots.map((s, i) => ({
        src: `./screenshots/${s.file}`,
        sizes: '1280x720',
        type: 'image/png',
        form_factor: 'wide',
        label: `Desktop quiz view ${i + 1}`
      }))
    ];
    fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n');
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
