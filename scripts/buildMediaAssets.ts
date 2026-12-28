import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import type { AddressInfo } from 'node:net';
import { chromium, type Page } from 'playwright';
import { buildPublishedCatalog, computeRecordHash } from '../src/core/catalogStore';
import type { CatalogIndexFile } from './generateCatalogIndex';

interface CliOptions {
  maxRender: number;
  concurrency: number;
  fps: number;
  size: number;
  baseUrl: string;
  skipRemote: boolean;
  idsFilter: Set<string> | null;
}

const DEFAULT_PAGES_BASE_URL =
  process.env.FERRO_PAGES_BASE_URL || 'https://emilianofeletti-design.github.io/ferro-editor/';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.ico': 'image/x-icon',
};

function parseCliArgs(argv: string[]): CliOptions {
  let maxRender = Number.POSITIVE_INFINITY;
  let concurrency = 2;
  let fps = 20;
  let size = 480;
  let baseUrl = DEFAULT_PAGES_BASE_URL;
  let skipRemote = false;
  let idsFilter: Set<string> | null = null;

  for (const arg of argv) {
    if (arg.startsWith('--max-render=')) {
      const val = Number(arg.slice('--max-render='.length));
      if (Number.isFinite(val) && val >= 0) maxRender = Math.floor(val);
    } else if (arg.startsWith('--concurrency=')) {
      const val = Number(arg.slice('--concurrency='.length));
      if (Number.isFinite(val) && val >= 1) concurrency = Math.min(4, Math.floor(val));
    } else if (arg.startsWith('--fps=')) {
      const val = Number(arg.slice('--fps='.length));
      if (Number.isFinite(val) && val >= 10 && val <= 60) fps = Math.floor(val);
    } else if (arg.startsWith('--size=')) {
      const val = Number(arg.slice('--size='.length));
      if (Number.isFinite(val) && val >= 160 && val <= 1080) size = Math.floor(val);
    } else if (arg.startsWith('--base-url=')) {
      baseUrl = arg.slice('--base-url='.length);
    } else if (arg === '--skip-remote') {
      skipRemote = true;
    } else if (arg.startsWith('--ids=')) {
      const list = arg
        .slice('--ids='.length)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (list.length > 0) idsFilter = new Set(list);
    }
  }

  if (!baseUrl.endsWith('/')) baseUrl += '/';
  return { maxRender, concurrency, fps, size, baseUrl, skipRemote, idsFilter };
}

async function fetchWithTimeout(url: string, timeoutMs = 12000): Promise<Response | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    return res;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchPublishedCatalogIndex(
  baseUrl: string
): Promise<Map<string, { hash: string; videoUrl?: string | null; posterUrl?: string | null }>> {
  const map = new Map<string, { hash: string; videoUrl?: string | null; posterUrl?: string | null }>();
  const url = `${baseUrl}catalog-index.json`;
  const res = await fetchWithTimeout(url, 10000);
  if (!res || !res.ok) {
    console.log(`[media] No previous catalog-index.json found at ${url} (starting fresh).`);
    return map;
  }
  try {
    const data = (await res.json()) as Partial<CatalogIndexFile>;
    if (Array.isArray(data.exercises)) {
      for (const entry of data.exercises) {
        if (entry && typeof entry.id === 'string' && typeof entry.hash === 'string') {
          map.set(entry.id, {
            hash: entry.hash,
            videoUrl: entry.videoUrl ?? null,
            posterUrl: entry.posterUrl ?? null,
          });
        }
      }
    }
    console.log(`[media] Loaded previous remote catalog-index.json (${map.size} exercises).`);
  } catch {
    console.log('[media] Could not parse remote catalog-index.json; starting fresh.');
  }
  return map;
}

async function downloadFileIfOk(url: string, destPath: string, minBytes: number): Promise<boolean> {
  const res = await fetchWithTimeout(url, 20000);
  if (!res || !res.ok) return false;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < minBytes) return false;
  fs.writeFileSync(destPath, buf);
  return true;
}

function startStaticDistServer(distDir: string): Promise<{ server: http.Server; port: number }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const rawUrl = req.url || '/';
      const cleanPath = decodeURIComponent(rawUrl.split('?')[0]);
      const rel = cleanPath === '/' ? 'index.html' : cleanPath.replace(/^\/+/, '');
      let filePath = path.resolve(distDir, rel);

      if (!filePath.startsWith(distDir)) {
        res.statusCode = 403;
        res.end('Forbidden');
        return;
      }
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(distDir, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
      fs.createReadStream(filePath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      resolve({ server, port: addr.port });
    });
  });
}

function runFfmpegEncodeMp4(frames: Buffer[], fps: number, outPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tmpPath = `${outPath}.tmp.mp4`;
    const args = [
      '-y',
      '-loglevel',
      'error',
      '-f',
      'image2pipe',
      '-vcodec',
      'png',
      '-framerate',
      String(fps),
      '-i',
      '-',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-profile:v',
      'baseline',
      '-level',
      '3.1',
      '-crf',
      '24',
      '-movflags',
      '+faststart',
      '-an',
      tmpPath,
    ];
    const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'pipe'] });
    let stderr = '';
    ff.stderr.on('data', (chunk) => {
      stderr += String(chunk);
    });
    ff.on('error', reject);
    ff.on('close', (code) => {
      if (code === 0 && fs.existsSync(tmpPath)) {
        fs.renameSync(tmpPath, outPath);
        resolve();
      } else {
        if (fs.existsSync(tmpPath)) fs.rmSync(tmpPath, { force: true });
        reject(new Error(`ffmpeg MP4 failed (code ${code}): ${stderr.trim()}`));
      }
    });

    (async () => {
      try {
        for (const frame of frames) {
          if (!ff.stdin.write(frame)) {
            await new Promise<void>((r) => ff.stdin.once('drain', r));
          }
        }
        ff.stdin.end();
      } catch (err) {
        ff.kill('SIGKILL');
        reject(err);
      }
    })();
  });
}

function runFfmpegEncodeWebp(pngFrame: Buffer, outPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tmpPath = `${outPath}.tmp.webp`;
    const args = [
      '-y',
      '-loglevel',
      'error',
      '-f',
      'image2pipe',
      '-vcodec',
      'png',
      '-i',
      '-',
      '-frames:v',
      '1',
      '-c:v',
      'libwebp',
      '-quality',
      '82',
      '-compression_level',
      '4',
      tmpPath,
    ];
    const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'pipe'] });
    let stderr = '';
    ff.stderr.on('data', (chunk) => {
      stderr += String(chunk);
    });
    ff.on('error', reject);
    ff.on('close', (code) => {
      if (code === 0 && fs.existsSync(tmpPath)) {
        fs.renameSync(tmpPath, outPath);
        resolve();
      } else {
        if (fs.existsSync(tmpPath)) fs.rmSync(tmpPath, { force: true });
        reject(new Error(`ffmpeg WebP failed (code ${code}): ${stderr.trim()}`));
      }
    });
    ff.stdin.end(pngFrame);
  });
}

async function renderExerciseMedia(
  page: Page,
  exerciseId: string,
  fps: number,
  mediaDir: string
): Promise<{ frames: number; mp4Bytes: number; webpBytes: number; durationSec: number }> {
  const switched = await page.evaluate((id) => {
    return typeof window.__ferroSelectExercise === 'function'
      ? window.__ferroSelectExercise(id)
      : false;
  }, exerciseId);
  if (!switched) {
    throw new Error(`Could not select exercise ${exerciseId} in capture page`);
  }

  // Wait two animation frames so React commits recordRef.current cleanly
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      )
  );

  const durationSec = await page.evaluate(() => {
    if (!window.__ferroCapture) throw new Error('__ferroCapture unavailable');
    return window.__ferroCapture.getDurationSec();
  });

  const frameCount = Math.max(16, Math.round(durationSec * fps));
  const frames: Buffer[] = [];
  for (let i = 0; i < frameCount; i++) {
    const u = i / frameCount;
    const dataUrl = await page.evaluate((phase) => {
      if (!window.__ferroCapture) throw new Error('__ferroCapture unavailable');
      return window.__ferroCapture.renderFrameDataUrl(phase);
    }, u);
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) throw new Error(`Invalid PNG data URL for exercise ${exerciseId}`);
    frames.push(Buffer.from(dataUrl.slice(commaIdx + 1), 'base64'));
  }

  const mp4Path = path.join(mediaDir, `${exerciseId}.mp4`);
  const webpPath = path.join(mediaDir, `${exerciseId}.webp`);
  const posterFrame = frames[Math.floor(frameCount * 0.5)] ?? frames[0];

  await Promise.all([
    runFfmpegEncodeMp4(frames, fps, mp4Path),
    runFfmpegEncodeWebp(posterFrame, webpPath),
  ]);

  return {
    frames: frameCount,
    mp4Bytes: fs.statSync(mp4Path).size,
    webpBytes: fs.statSync(webpPath).size,
    durationSec,
  };
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  const distDir = path.resolve(process.cwd(), 'dist');
  const mediaDir = path.join(distDir, 'media');
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error('dist/index.html not found. Run `vite build` before buildMediaAssets.ts.');
  }
  fs.mkdirSync(mediaDir, { recursive: true });

  const publishedCatalog = buildPublishedCatalog();
  const targetRecords = opts.idsFilter
    ? publishedCatalog.filter((r) => opts.idsFilter!.has(r.exercise.id))
    : publishedCatalog;

  const remoteIndex = opts.skipRemote
    ? new Map<string, { hash: string; videoUrl?: string | null; posterUrl?: string | null }>()
    : await fetchPublishedCatalogIndex(opts.baseUrl);

  let reusedCount = 0;
  const toRender: { id: string; name: string; hash: string }[] = [];

  // Step 1: Reuse already-published media assets whenever hash matches and files exist online
  const downloadQueue = targetRecords.map((rec) => ({
    id: rec.exercise.id,
    name: rec.exercise.name,
    hash: computeRecordHash(rec),
  }));

  const downloadConcurrency = 8;
  let dlCursor = 0;
  await Promise.all(
    Array.from({ length: Math.min(downloadConcurrency, downloadQueue.length) }, async () => {
      while (dlCursor < downloadQueue.length) {
        const item = downloadQueue[dlCursor++];
        const remote = remoteIndex.get(item.id);
        const mp4Path = path.join(mediaDir, `${item.id}.mp4`);
        const webpPath = path.join(mediaDir, `${item.id}.webp`);

        if (remote && remote.hash === item.hash && remote.videoUrl) {
          const mp4Url = `${opts.baseUrl}${remote.videoUrl.replace(/^\/+/, '')}`;
          const webpRel = remote.posterUrl || `media/${item.id}.webp`;
          const webpUrl = `${opts.baseUrl}${webpRel.replace(/^\/+/, '')}`;
          const [okMp4, okWebp] = await Promise.all([
            downloadFileIfOk(mp4Url, mp4Path, 1024),
            downloadFileIfOk(webpUrl, webpPath, 256),
          ]);
          if (okMp4 && okWebp) {
            reusedCount++;
            continue;
          }
          if (fs.existsSync(mp4Path)) fs.rmSync(mp4Path, { force: true });
          if (fs.existsSync(webpPath)) fs.rmSync(webpPath, { force: true });
        }

        toRender.push(item);
      }
    })
  );

  // Deterministic order by catalog position
  const orderMap = new Map(downloadQueue.map((item, idx) => [item.id, idx]));
  toRender.sort((a, b) => (orderMap.get(a.id) ?? 0) - (orderMap.get(b.id) ?? 0));

  const renderBatch =
    Number.isFinite(opts.maxRender) ? toRender.slice(0, opts.maxRender) : toRender;
  const deferredCount = Math.max(0, toRender.length - renderBatch.length);

  console.log(
    `[media] Plan: ${targetRecords.length} total | ${reusedCount} reused from Pages | ${renderBatch.length} to render | ${deferredCount} deferred`
  );

  if (renderBatch.length === 0) {
    console.log('[media] Nothing to render. All media assets up to date.');
    return;
  }

  const { server, port } = await startStaticDistServer(distDir);

  let executablePath: string | undefined = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  if (!executablePath) {
    try {
      const defaultPath = chromium.executablePath();
      if (!fs.existsSync(defaultPath)) {
        const candidates = [
          '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell',
          '/usr/bin/chromium',
          '/usr/bin/chromium-browser',
          '/usr/bin/google-chrome',
        ];
        executablePath = candidates.find((p) => fs.existsSync(p));
      }
    } catch {
      // Fall back to Playwright default launch resolution
    }
  }

  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--no-sandbox',
    ],
  });

  const startedAt = Date.now();
  let renderedCount = 0;
  let failedCount = 0;

  try {
    const workerCount = Math.min(opts.concurrency, renderBatch.length);
    let cursor = 0;

    await Promise.all(
      Array.from({ length: workerCount }, async (_, workerIdx) => {
        const context = await browser.newContext({
          viewport: { width: opts.size, height: opts.size },
          deviceScaleFactor: 1,
        });
        const page = await context.newPage();
        try {
          const initialItem = renderBatch[workerIdx] ?? renderBatch[0];
          const bootUrl = `http://127.0.0.1:${port}/?embed=1&exercise=${encodeURIComponent(
            initialItem.id
          )}&capture=1`;
          await page.goto(bootUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
          await page.waitForFunction(
            () => Boolean(window.__ferroCapture && window.__ferroCapture.isReady()),
            undefined,
            { timeout: 60000 }
          );

          while (cursor < renderBatch.length) {
            const item = renderBatch[cursor++];
            const t0 = Date.now();
            try {
              const res = await renderExerciseMedia(page, item.id, opts.fps, mediaDir);
              renderedCount++;
              const sec = ((Date.now() - t0) / 1000).toFixed(1);
              console.log(
                `[media] [${renderedCount}/${renderBatch.length}] #${item.id} ${item.name} -> ${res.frames}f (${res.durationSec.toFixed(1)}s) | ${(res.mp4Bytes / 1024).toFixed(1)} KB mp4, ${(res.webpBytes / 1024).toFixed(1)} KB webp (${sec}s)`
              );
            } catch (err) {
              failedCount++;
              console.error(`[media] FAILED #${item.id} ${item.name}:`, err);
            }
          }
        } finally {
          await context.close();
        }
      })
    );
  } finally {
    await browser.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(
    `[media] Complete in ${elapsedSec}s: ${reusedCount} reused, ${renderedCount} rendered, ${failedCount} failed, ${deferredCount} deferred.`
  );

  if (failedCount > 0 && renderedCount === 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('[media] Fatal error:', err);
  process.exit(1);
});
