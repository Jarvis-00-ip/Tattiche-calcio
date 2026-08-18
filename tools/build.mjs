#!/usr/bin/env node
// Generazione del sito statico.
//
// Le pagine delle singole esercitazioni NON si scrivono a mano: si generano da
// `content/scene/*.json`. Aggiungere la settima esercitazione deve costare un
// file di dati e un comando, non una pagina copiata e incollata.
//
//   node tools/build.mjs        -> dist/

import { readFile, readdir, mkdir, writeFile, cp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileScene } from '../src/engine/scene.js';
import { viewAspect } from '../src/engine/pitch.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DIST = path.join(ROOT, 'dist');

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** I testi ancora da scrivere restano visibili, cosi' non finiscono online per sbaglio. */
const testo = (s) =>
  String(s ?? '').startsWith('DA SCRIVERE')
    ? `<span class="da-scrivere">${esc(s)}</span>`
    : esc(s);

// Campo verde con pallone: basta a riconoscere la scheda fra venti aperte.
const FAVICON =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="4" fill="%230c7a2e"/><circle cx="16" cy="16" r="6" fill="%23fff"/></svg>',
  );

const layout = ({ title, description, head = '', body, depth }) => {
  const up = '../'.repeat(depth) || './';
  const nav =
    depth === 0
      ? ''
      : `<header class="intestazione"><div class="contenitore"><a href="${up}">← tutte le esercitazioni</a></div></header>`;
  return `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="icon" href="${FAVICON}">
<link rel="stylesheet" href="${up}stile.css">
${head}
</head>
<body>
${nav}
<main class="contenitore">
${body}
</main>
<footer class="pie"><div class="contenitore">Schemi animati, misure reali del campo. Generato da <code>tools/build.mjs</code>.</div></footer>
</body>
</html>
`;
};

function openGraph({ title, description, image, url }) {
  const tags = [
    ['og:type', 'article'],
    ['og:title', title],
    ['og:description', description],
    ['og:image', image],
    ['twitter:card', 'summary_large_image'],
  ];
  if (url) tags.push(['og:url', url]);
  return tags
    .map(([p, c]) => `<meta property="${p}" content="${esc(c)}">`)
    .join('\n');
}

function scenePage(scene, sito) {
  const { data } = scene;
  const base = sito.baseUrl ? sito.baseUrl.replace(/\/$/, '') : '';
  const ogImage = base ? `${base}/media/${data.id}-og.png` : `../../media/${data.id}-og.png`;
  const body = `
<article>
  <p class="etichetta">${esc(data.category || 'esercitazione')}</p>
  <h1>${esc(data.title)}</h1>
  <p class="principio">${esc(data.principle)}</p>

  <div id="scena"></div>
  <p>${esc(data.description || '')}</p>
  <p class="scarica"><a href="../../media/${data.id}.mp4" download>Scarica il video (MP4, ${scene.duration.toFixed(1)}s)</a></p>

  ${listBlock('Punti chiave', data.coachingPoints)}
  ${listBlock('Errori tipici da correggere', data.commonErrors)}

  ${data.source ? `<h2>Fonte</h2><p class="fonte">${esc(data.source)}</p>` : ''}
</article>

<script type="module">
  import { mount } from '../../assets/engine/index.js';
  const dati = await fetch('../../dati/${data.id}.json').then((r) => r.json());
  mount(document.getElementById('scena'), dati, { autoplay: false });
</script>
`;
  return layout({
    title: `${data.title} — schema animato`,
    description: data.principle,
    depth: 2,
    head: openGraph({
      title: data.title,
      description: data.principle,
      image: ogImage,
      url: base ? `${base}/esercizi/${data.id}/` : '',
    }),
    body,
  });
}

const listBlock = (titolo, voci) =>
  Array.isArray(voci) && voci.length
    ? `<h2>${esc(titolo)}</h2><ul class="punti">${voci.map((v) => `<li>${esc(v)}</li>`).join('')}</ul>`
    : '';

function indexPage(scenes, sito) {
  const cards = scenes
    .map(
      (s) => `<li class="scheda">
  <a href="esercizi/${s.data.id}/">
    <img src="media/${s.data.id}-schema.png" alt="Schema completo: ${esc(s.data.title)}" loading="lazy" width="1600" height="${Math.round(1600 / viewAspect(s.data.view))}">
    <div class="scheda__testo">
      <p class="scheda__titolo">${esc(s.data.title)}</p>
      <p class="scheda__riga">${esc(s.data.principle)}</p>
      <p class="etichetta">${esc(s.data.category || '')}</p>
    </div>
  </a>
</li>`,
    )
    .join('\n');

  const body = `
<h1>${testo(sito.nome)}</h1>
<p class="principio testo">${testo(sito.frase)}</p>

<div class="avviso">
  <strong>Anteprima di lavoro.</strong> Questa pagina serve a guardare e far validare le
  animazioni. L'homepage vera (apertura, chi c'è dietro, cosa possiamo fare, contatti) si
  costruisce quando i testi sono scritti: i segnaposto gialli sono in <code>content/sito.json</code>.
</div>

<h2>Esercitazioni</h2>
<ul class="galleria">
${cards}
</ul>
`;
  return layout({
    title: sito.nome?.startsWith('DA SCRIVERE') ? 'Animazioni tattiche' : sito.nome,
    description: 'Esercitazioni di calcio animate, con misure reali del campo.',
    depth: 0,
    body,
  });
}

// --- costruzione ----------------------------------------------------------

await rm(DIST, { recursive: true, force: true });
await mkdir(path.join(DIST, 'dati'), { recursive: true });
await mkdir(path.join(DIST, 'esercizi'), { recursive: true });

const sito = JSON.parse(await readFile(path.join(ROOT, 'content', 'sito.json'), 'utf8'));
const sceneDir = path.join(ROOT, 'content', 'scene');
const files = (await readdir(sceneDir)).filter((f) => f.endsWith('.json')).sort();

const scenes = [];
for (const file of files) {
  const raw = await readFile(path.join(sceneDir, file), 'utf8');
  const data = JSON.parse(raw);
  const scene = compileScene(data); // se il descrittore e' rotto, il build si ferma qui
  scenes.push({ data, duration: scene.duration });
  await writeFile(path.join(DIST, 'dati', `${data.id}.json`), raw);
  const dir = path.join(DIST, 'esercizi', data.id);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'index.html'), scenePage({ data, duration: scene.duration }, sito));
}

await writeFile(path.join(DIST, 'index.html'), indexPage(scenes, sito));
await cp(path.join(ROOT, 'site', 'stile.css'), path.join(DIST, 'stile.css'));
await cp(path.join(ROOT, 'src', 'engine'), path.join(DIST, 'assets', 'engine'), { recursive: true });

const media = path.join(ROOT, 'public', 'media');
if (existsSync(media)) {
  await cp(media, path.join(DIST, 'media'), { recursive: true });
} else {
  console.warn('  ! nessun media esportato: esegui `npm run esporta` per avere video e anteprime');
}

console.log(`\n  ✔ dist/ pronto — ${scenes.length} esercitazione/i\n`);
for (const s of scenes) console.log(`    esercizi/${s.data.id}/  (${s.duration.toFixed(1)}s)`);
console.log('');
