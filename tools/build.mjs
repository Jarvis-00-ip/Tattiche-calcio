#!/usr/bin/env node
// Generazione del sito statico.
//
// Le pagine delle singole esercitazioni NON si scrivono a mano: si generano da
// `content/scene/*.json`. Aggiungere la settima esercitazione deve costare un
// file di dati e un comando, non una pagina copiata e incollata.
// I testi stanno in `content/sito.json`.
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

/** I buchi da riempire ([COSI]) restano visibili: non devono finire online. */
const testo = (s) =>
  esc(s).replace(/\[([^\]]+)\]/g, '<span class="da-scrivere">[$1]</span>');

/** Blocco di bozza: si vede a colpo d'occhio che quel testo non e' ancora vero. */
const blocco = (contenuto, inBozza) =>
  inBozza
    ? `<div class="bozza-blocco"><p class="bozza-blocco__nota">Bozza — riscrivere con i dati veri</p>${contenuto}</div>`
    : contenuto;

// Campo verde con pallone: basta a riconoscere la scheda fra venti aperte.
const FAVICON =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="4" fill="%230c7a2e"/><circle cx="16" cy="16" r="6" fill="%23fff"/></svg>',
  );

const layout = ({ title, description, head = '', body, depth, banner = '' }) => {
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
${banner}
${nav}
<main class="contenitore">
${body}
</main>
<footer class="pie"><div class="contenitore">Schemi animati, misure reali del campo.</div></footer>
</body>
</html>
`;
};

const bannerBozza = (sito) =>
  sito.bozza
    ? `<div class="banner-bozza">Bozza di lavoro: i testi sono una prima stesura, non sono ancora quelli veri. Si tolgono da <code>content/sito.json</code>.</div>`
    : '';

function openGraph({ title, description, image, url }) {
  const tags = [
    ['og:type', 'article'],
    ['og:title', title],
    ['og:description', description],
    ['og:image', image],
    ['twitter:card', 'summary_large_image'],
  ];
  if (url) tags.push(['og:url', url]);
  return tags.map(([p, c]) => `<meta property="${p}" content="${esc(c)}">`).join('\n');
}

const listBlock = (titolo, voci) =>
  Array.isArray(voci) && voci.length
    ? `<h2>${esc(titolo)}</h2><ul class="punti">${voci.map((v) => `<li>${esc(v)}</li>`).join('')}</ul>`
    : '';

// --- pagina di una esercitazione -----------------------------------------

function scenePage({ data, duration }, sito) {
  const base = sito.baseUrl ? sito.baseUrl.replace(/\/$/, '') : '';
  const ogImage = base ? `${base}/media/${data.id}-og.png` : `../../media/${data.id}-og.png`;
  const body = `
<article>
  <p class="etichetta">${esc(data.category || 'esercitazione')}</p>
  <h1>${esc(data.title)}</h1>
  <p class="principio">${esc(data.principle)}</p>

  <div id="scena"></div>
  <p class="testo">${esc(data.description || '')}</p>
  <p class="scarica"><a href="../../media/${data.id}.mp4" download>Scarica il video (MP4, ${duration.toFixed(1)}s)</a></p>

  ${listBlock('Punti chiave', data.coachingPoints)}
  ${listBlock('Errori tipici da correggere', data.commonErrors)}

  ${data.source ? `<h2>Fonte</h2><p class="fonte">${esc(data.source)}</p>` : ''}

  ${contattoBlocco(sito, '../../')}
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
    banner: bannerBozza(sito),
    head: openGraph({
      title: data.title,
      description: data.principle,
      image: ogImage,
      url: base ? `${base}/esercizi/${data.id}/` : '',
    }),
    body,
  });
}

// --- blocchi della homepage ----------------------------------------------

function whatsappLink(contatto) {
  const numero = String(contatto?.whatsapp || '').replace(/[^0-9]/g, '');
  if (!numero) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(contatto.messaggioWhatsapp || '')}`;
}

/** Contatto: nel calcio dilettantistico il messaggio parte da WhatsApp. */
function contattoBlocco(sito, up = '') {
  const c = sito.contatto || {};
  const wa = whatsappLink(c);
  const azioni = [];
  if (wa) {
    azioni.push(`<a class="bottone bottone--whatsapp" href="${esc(wa)}">Scrivi su WhatsApp</a>`);
  } else {
    azioni.push('<span class="da-scrivere">[NUMERO WHATSAPP DA METTERE IN content/sito.json]</span>');
  }
  if (c.email) {
    azioni.push(`<a class="bottone" href="mailto:${esc(c.email)}">${esc(c.email)}</a>`);
  } else {
    azioni.push('<span class="da-scrivere">[EMAIL DA METTERE IN content/sito.json]</span>');
  }

  const modulo = c.email
    ? `
<form class="modulo" id="modulo-contatto" data-email="${esc(c.email)}">
  <label>Nome<input name="nome" type="text" autocomplete="name" required></label>
  <label>Società o ruolo<input name="ruolo" type="text" required></label>
  <label>Messaggio<textarea name="messaggio" rows="4" required></textarea></label>
  <button class="bottone bottone--pieno" type="submit">Invia</button>
  <p class="modulo__nota">Il modulo apre il programma di posta con il messaggio già scritto: il sito è statico e non conserva nulla.</p>
</form>
<script>
  document.getElementById('modulo-contatto').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target;
    var corpo = f.messaggio.value + '\\n\\n' + f.nome.value + ' — ' + f.ruolo.value;
    location.href = 'mailto:' + f.dataset.email +
      '?subject=' + encodeURIComponent('Animazioni tattiche — ' + f.nome.value) +
      '&body=' + encodeURIComponent(corpo);
  });
</script>`
    : '';

  return blocco(
    `<section id="contatto">
  <h2>${esc(c.titolo || 'Contatto')}</h2>
  <p class="testo">${testo(c.testo)}</p>
  <p class="azioni">${azioni.join(' ')}</p>
  ${modulo}
</section>`,
    c.daVerificare,
  );
}

const card = (s) => `<li class="scheda">
  <a href="esercizi/${s.data.id}/">
    <img src="media/${s.data.id}-schema.png" alt="Schema completo: ${esc(s.data.title)}" loading="lazy" width="1600" height="${Math.round(1600 / viewAspect(s.data.view))}">
    <div class="scheda__testo">
      <p class="scheda__titolo">${esc(s.data.title)}</p>
      <p class="scheda__riga">${esc(s.data.principle)}</p>
      <p class="etichetta">${esc(s.data.category || '')}</p>
    </div>
  </a>
</li>`;

/** La galleria segue l'ordine didattico dichiarato nelle scene, non l'alfabeto. */
function galleria(scenes) {
  const gruppi = new Map();
  for (const s of scenes) {
    const g = s.data.group || 'Le animazioni';
    if (!gruppi.has(g)) gruppi.set(g, []);
    gruppi.get(g).push(s);
  }
  return [...gruppi.entries()]
    .map(
      ([titolo, voci]) => `<h3 class="gruppo">${esc(titolo)}</h3>
<ul class="galleria">
${voci.map(card).join('\n')}
</ul>`,
    )
    .join('\n');
}

function homePage(scenes, sito) {
  const apertura = scenes.find((s) => s.data.id === sito.apertura?.scena) || scenes[0];
  const chi = sito.chiCeDietro || {};
  const chiTesto = `<h2>${esc(chi.titolo || "Chi c'è dietro")}</h2>
${(chi.paragrafi || []).map((p) => `<p class="testo">${testo(p)}</p>`).join('\n')}`;

  const servizi = sito.cosaPossiamoFare || {};

  const body = `
<section class="apertura">
  <h1>${testo(sito.titolo)}</h1>
  <p class="principio testo">${testo(sito.frase)}</p>
  ${apertura ? '<div id="apertura"></div>' : ''}
  ${sito.apertura?.didascalia ? `<p class="didascalia testo">${esc(sito.apertura.didascalia)}</p>` : ''}
</section>

<section>
  <h2>${esc(sito.galleria?.titolo || 'Le animazioni')}</h2>
  <p class="testo">${esc(sito.galleria?.intro || '')}</p>
  ${galleria(scenes)}
</section>

<section class="chi">
  <div>${blocco(chiTesto, chi.daVerificare)}</div>
  ${
    chi.foto
      ? `<img class="chi__foto" src="${esc(chi.foto)}" alt="${esc(chi.fotoAlt || '')}">`
      : `<div class="chi__foto chi__foto--vuota"><span class="da-scrivere">[FOTO SUL CAMPO]</span></div>`
  }
</section>

<section>
  <h2>${esc(servizi.titolo || 'Cosa possiamo fare')}</h2>
  <div class="servizi">
${(servizi.voci || [])
  .map(
    (v) => `    <div class="servizio">
      <h3>${esc(v.titolo)}</h3>
      <p>${testo(v.testo)}</p>
    </div>`,
  )
  .join('\n')}
  </div>
</section>

${contattoBlocco(sito)}

${
  apertura
    ? `<script type="module">
  import { mount } from './assets/engine/index.js';
  const dati = await fetch('./dati/${apertura.data.id}.json').then((r) => r.json());
  mount(document.getElementById('apertura'), dati, { autoplay: true });
</script>`
    : ''
}
`;

  return layout({
    title: sito.nome || 'Animazioni tattiche',
    description: sito.frase || '',
    depth: 0,
    banner: bannerBozza(sito),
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
  const entry = { data, duration: scene.duration };
  scenes.push(entry);
  await writeFile(path.join(DIST, 'dati', `${data.id}.json`), raw);
  const dir = path.join(DIST, 'esercizi', data.id);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'index.html'), scenePage(entry, sito));
}

// ordine didattico: prima i principi offensivi, poi i comportamenti difensivi
scenes.sort((a, b) => (a.data.order ?? 99) - (b.data.order ?? 99));

await writeFile(path.join(DIST, 'index.html'), homePage(scenes, sito));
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
if (sito.bozza) console.log('\n    i testi sono ancora una bozza (content/sito.json)');
console.log('');
