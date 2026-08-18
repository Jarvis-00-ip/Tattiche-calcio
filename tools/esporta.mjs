#!/usr/bin/env node
// Esportazione delle scene.
//
// Per ogni animazione produce:
//   public/media/<id>.mp4          il video, quello che finisce nelle slide e su WhatsApp
//   public/media/<id>-schema.png   il fotogramma finale: anteprima della galleria
//   public/media/<id>-og.png       la stessa immagine col titolo, per l'anteprima dei link
//
// I fotogrammi vengono catturati da un browser headless a passi di tempo fissi,
// quindi il video e' identico a quello che si vede nella pagina, senza
// dipendere dalla velocita' della macchina.
//
//   node tools/esporta.mjs                tutte le scene
//   node tools/esporta.mjs passante       una sola
//   node tools/esporta.mjs --fps 30

import { readdir, mkdir, writeFile, rm } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import process from 'node:process';
import { createRequire } from 'node:module';
import { startServer } from './serve.mjs';
import { viewAspect } from '../src/engine/pitch.js';

const execFileAsync = promisify(execFile);
const require = createRequire(import.meta.url);
const ROOT = path.resolve(new URL('..', import.meta.url).pathname);

const VIDEO = { width: 1280, height: 1072 };
const SCHEMA = { width: 1600 };
const OG = { width: 1200, height: 630 };
// proporzione dell'inquadratura standard, per non deformare il PNG dello schema
const VIEW_ASPECT = viewAspect('attacking-half');

const args = process.argv.slice(2);
const fpsArg = args.indexOf('--fps');
const fps = fpsArg >= 0 ? Number(args[fpsArg + 1]) : 25;
const wanted = args.filter((a) => !a.startsWith('--') && a !== String(fps));

/** Trova un ffmpeg che sappia fare H.264. Il bundle di Playwright non basta. */
function findFfmpeg() {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  try {
    return require('ffmpeg-static');
  } catch {
    return 'ffmpeg';
  }
}

async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch {
    throw new Error(
      'Playwright non e\' installato. Esegui `npm install` (i browser sono gia\' presenti in ambiente CI).',
    );
  }
}

const dataUrlToBuffer = (url) => Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');

async function shot(page, origin, id, { width, height, caption, at }) {
  const url = `${origin}/tools/render.html?scene=${id}&w=${width}&h=${height}&caption=${caption ? 1 : 0}`;
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('body[data-ready="true"]');
  const duration = await page.evaluate(() => window.__scene.duration);
  const t = at === 'end' ? duration : at;
  return page.evaluate((time) => {
    window.__scene.frame(time);
    return document.getElementById('c').toDataURL('image/png');
  }, t);
}

async function exportScene(page, origin, id, ffmpeg, outDir) {
  const framesDir = path.join(ROOT, '.cache', 'frames', id);
  await rm(framesDir, { recursive: true, force: true });
  await mkdir(framesDir, { recursive: true });

  // --- video -----------------------------------------------------------
  const url = `${origin}/tools/render.html?scene=${id}&w=${VIDEO.width}&h=${VIDEO.height}&caption=0`;
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('body[data-ready="true"]');
  const duration = await page.evaluate(() => window.__scene.duration);
  const total = Math.ceil(duration * fps);
  process.stdout.write(`  ${id}: ${total} fotogrammi a ${fps} fps `);

  for (let i = 0; i <= total; i++) {
    const t = Math.min(i / fps, duration);
    const dataUrl = await page.evaluate((time) => {
      window.__scene.frame(time);
      return document.getElementById('c').toDataURL('image/png');
    }, t);
    await writeFile(path.join(framesDir, `f${String(i).padStart(5, '0')}.png`), dataUrlToBuffer(dataUrl));
    if (i % 25 === 0) process.stdout.write('.');
  }
  process.stdout.write('\n');

  const mp4 = path.join(outDir, `${id}.mp4`);
  await execFileAsync(ffmpeg, [
    '-y',
    '-framerate', String(fps),
    '-i', path.join(framesDir, 'f%05d.png'),
    '-c:v', 'libx264',
    '-preset', 'slow',
    '-crf', '20',
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    mp4,
  ]);
  await rm(framesDir, { recursive: true, force: true });

  // --- immagini fisse ---------------------------------------------------
  const schemaHeight = Math.round(SCHEMA.width / VIEW_ASPECT);
  const schema = await shot(page, origin, id, {
    width: SCHEMA.width,
    height: schemaHeight,
    caption: false,
    at: 'end',
  });
  await writeFile(path.join(outDir, `${id}-schema.png`), dataUrlToBuffer(schema));

  const og = await shot(page, origin, id, { ...OG, caption: true, at: 'end' });
  await writeFile(path.join(outDir, `${id}-og.png`), dataUrlToBuffer(og));

  return { id, mp4, duration };
}

/**
 * Avvia Chromium. Se i browser scaricati da Playwright non corrispondono alla
 * versione installata (capita sulle macchine CI con i browser preinstallati),
 * si ripiega su un eseguibile gia' presente sul disco.
 */
async function launchChromium(chromium) {
  try {
    return await chromium.launch();
  } catch (err) {
    const found = discoverChromium();
    if (!found) throw err;
    console.log(`  (uso il Chromium di sistema: ${found})`);
    return chromium.launch({ executablePath: found });
  }
}

function discoverChromium() {
  const candidates = [process.env.CHROMIUM_PATH, '/usr/bin/chromium', '/usr/bin/google-chrome'];
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH;
  if (base && existsSync(base)) {
    for (const dir of readdirSync(base)) {
      if (!dir.startsWith('chromium')) continue;
      candidates.push(path.join(base, dir, 'chrome-linux', 'chrome'));
    }
  }
  return candidates.find((p) => p && existsSync(p)) || null;
}

const { chromium } = await loadPlaywright();
const sceneDir = path.join(ROOT, 'content', 'scene');
const ids = (await readdir(sceneDir))
  .filter((f) => f.endsWith('.json'))
  .map((f) => path.basename(f, '.json'))
  .filter((id) => !wanted.length || wanted.includes(id));

if (!ids.length) {
  console.error('Nessuna scena da esportare.');
  process.exit(1);
}

const outDir = path.join(ROOT, 'public', 'media');
await mkdir(outDir, { recursive: true });

const ffmpeg = findFfmpeg();
const server = await startServer(ROOT, 0);
const browser = await launchChromium(chromium);
const page = await browser.newPage({ viewport: { width: 400, height: 300 }, deviceScaleFactor: 1 });

console.log(`\nEsportazione (${ids.length} scena/e)\n`);
try {
  for (const id of ids) {
    const res = await exportScene(page, server.origin, id, ffmpeg, outDir);
    console.log(`  ✔ ${res.id} — ${res.duration.toFixed(1)}s → public/media/${id}.mp4 + png\n`);
  }
} finally {
  await browser.close();
  await server.close();
}
