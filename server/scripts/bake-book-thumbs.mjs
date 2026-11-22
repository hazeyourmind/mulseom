import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');
const OUT_SQ = path.join(ROOT_DIR, 'assets/book_thumbs/sq');
const OUT_WIDE = path.join(ROOT_DIR, 'assets/book_thumbs/wide');
const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const rawPath = (req.url || '/').split('?')[0];
        let relPath = decodeURIComponent(rawPath);
        if (relPath === '/' || relPath === '') relPath = '/index.html';
        const safeRel = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
        const fullPath = path.join(rootDir, safeRel);
        if (!fullPath.startsWith(rootDir)) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }
        if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
          res.writeHead(404);
          res.end('Not Found');
          return;
        }
        const ext = path.extname(fullPath).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME_MAP[ext] || 'application/octet-stream',
          'Cache-Control': 'no-store',
        });
        fs.createReadStream(fullPath).pipe(res);
      } catch (err) {
        res.writeHead(500);
        res.end(String(err));
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

function validateAndSaveWebp(dataUrl, outPath) {
  const prefix = 'data:image/webp;base64,';
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith(prefix)) {
    throw new Error(`Invalid dataUrl format for ${outPath}: ${String(dataUrl).slice(0, 80)}`);
  }
  const b64 = dataUrl.slice(prefix.length);
  const buf = Buffer.from(b64, 'base64');
  if (buf.length < 500) {
    throw new Error(`WebP too small (${buf.length} bytes) for ${outPath}`);
  }
  if (buf.subarray(0, 4).toString('ascii') !== 'RIFF' || buf.subarray(8, 12).toString('ascii') !== 'WEBP') {
    throw new Error(`Invalid RIFF/WEBP header for ${outPath}`);
  }
  fs.writeFileSync(outPath, buf);
  return buf.length;
}

async function main() {
  const pwModulePath = process.env.PW_MODULE_PATH || '/tmp/pw_bake/node_modules/playwright-core/index.mjs';
  if (!fs.existsSync(pwModulePath)) {
    throw new Error(`playwright-core not found at ${pwModulePath}. Set PW_MODULE_PATH or install it there.`);
  }
  const pw = await import(pathToFileURL(pwModulePath).href);
  const chromium = pw.chromium || pw.default?.chromium;
  if (!chromium) throw new Error('Failed to load chromium from playwright-core');

  fs.mkdirSync(OUT_SQ, { recursive: true });
  fs.mkdirSync(OUT_WIDE, { recursive: true });

  const { server, port } = await startStaticServer(ROOT_DIR);
  let browser = null;

  try {
    browser = await chromium.launch({
      executablePath: CHROME_PATH,
      headless: true,
      args: [
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        '--use-gl=angle',
        '--use-angle=metal',
        '--autoplay-policy=no-user-gesture-required',
      ],
    });
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 2,
      locale: 'ko-KR',
    });
    const page = await context.newPage();

    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });

    await page.waitForFunction(
      () =>
        Boolean(window.oceanApp) &&
        Boolean(window.oceanApp.creaturesMgr) &&
        Boolean(window.oceanApp.renderer) &&
        window.oceanApp.isSceneReady === true,
      { timeout: 30000 }
    );
    await page.evaluate(() => (document.fonts ? document.fonts.ready : Promise.resolve()));
    await page.waitForTimeout(800);

    await page.evaluate(() => {
      window.oceanApp.creaturesMgr._ensureThumbStudio({
        sqW: 256,
        sqH: 256,
        wdW: 512,
        wdH: 340,
      });
    });

    const speciesMeta = await page.evaluate(() => {
      const list = window.oceanApp.creaturesMgr.getSpeciesList();
      return list.map((f, idx) => ({
        index: idx,
        id: f.id,
        rarity: f.rarity || 'common',
      }));
    });

    console.log(`Loaded ${speciesMeta.length} species from catalog. Baking 3D WebP thumbnails...`);

    const sizes = [];
    for (const sp of speciesMeta) {
      const targets = [
        { isSquare: true, showColor: true, outPath: path.join(OUT_SQ, `${sp.id}.webp`) },
        { isSquare: false, showColor: true, outPath: path.join(OUT_WIDE, `${sp.id}.webp`) },
      ];
      if (sp.rarity === 'legend') {
        targets.push({ isSquare: true, showColor: false, outPath: path.join(OUT_SQ, `${sp.id}_sil.webp`) });
        targets.push({ isSquare: false, showColor: false, outPath: path.join(OUT_WIDE, `${sp.id}_sil.webp`) });
      }

      for (const t of targets) {
        const dataUrl = await page.evaluate(
          ({ index, showColor, isSquare }) => {
            const mgr = window.oceanApp.creaturesMgr;
            const list = mgr.getSpeciesList();
            const fish = list[index];
            return mgr.getCreatureThumbnailUrl(fish, showColor, isSquare, window.oceanApp.renderer, {
              forceLiveRender: true,
              overrideShowColor: showColor,
              skipCache: true,
            });
          },
          { index: sp.index, showColor: t.showColor, isSquare: t.isSquare }
        );
        const bytes = validateAndSaveWebp(dataUrl, t.outPath);
        sizes.push({ path: path.relative(ROOT_DIR, t.outPath), bytes });
      }
    }

    const totalBytes = sizes.reduce((acc, s) => acc + s.bytes, 0);
    const minEntry = sizes.reduce((a, b) => (b.bytes < a.bytes ? b : a), sizes[0]);
    const maxEntry = sizes.reduce((a, b) => (b.bytes > a.bytes ? b : a), sizes[0]);

    console.log(
      JSON.stringify(
        {
          ok: true,
          speciesCount: speciesMeta.length,
          fileCount: sizes.length,
          totalBytes,
          totalKB: Number((totalBytes / 1024).toFixed(1)),
          totalMB: Number((totalBytes / (1024 * 1024)).toFixed(2)),
          minFile: minEntry,
          maxFile: maxEntry,
        },
        null,
        2
      )
    );
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    server.close();
  }
}

main().catch((err) => {
  console.error('BAKE_ERROR:', err);
  process.exit(1);
});
