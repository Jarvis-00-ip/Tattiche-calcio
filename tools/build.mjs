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
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createZip } from './zip.mjs';
import { compileScene } from '../src/engine/scene.js';
import { viewAspect } from '../src/engine/pitch.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DIST = path.join(ROOT, 'dist');
const ARCHIVIO = 'animazioni-tattiche.zip';

/**
 * Timbro di versione. Serve a rispondere alla domanda «l'aggiornamento e'
 * arrivato o sto guardando la pagina vecchia in cache?»: e' scritto in pagina,
 * quindi si legge senza aprire niente.
 */
function versione() {
  const quando = new Date().toISOString().slice(0, 16).replace('T', ' ');
  try {
    const sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return `${quando} · ${sha}`;
  } catch {
    return quando; // fuori da un repo git: basta la data
  }
}

const VERSIONE = versione();

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** I buchi da riempire ([COSI]) restano visibili: non devono finire online. */
const testo = (s) => esc(s).replace(/\[([^\]]+)\]/g, '<span class="da-scrivere">[$1]</span>');

/** Blocco di bozza: si vede a colpo d'occhio che quel testo non e' ancora vero. */
const blocco = (contenuto, inBozza) =>
  inBozza
    ? `<div class="bozza-blocco"><p class="bozza-blocco__nota">Bozza — riscrivere con i dati veri</p>${contenuto}</div>`
    : contenuto;

// --- marchio --------------------------------------------------------------
// Un giocatore, la traiettoria, il pallone: le tre cose che il sito disegna.
// Si legge anche a 24 px, quindi vale sia da logo sia da icona della scheda.
const LOGO = `<svg class="marchio__segno" viewBox="0 0 40 40" width="34" height="34" aria-hidden="true" focusable="false">
  <rect width="40" height="40" rx="9" fill="#0c7a2e"/>
  <path class="marchio__traccia" d="M10.5 30.5C14 17.5 23 13.5 28.5 13" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"/>
  <circle cx="10.5" cy="30.5" r="3.6" fill="#f03c17" stroke="#0a5f24" stroke-width="1"/>
  <circle cx="29.5" cy="12.6" r="4.4" fill="#ffffff"/>
  <circle cx="29.5" cy="12.6" r="1.8" fill="#141414"/>
</svg>`;

const FAVICON =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="9" fill="#0c7a2e"/><path d="M10.5 30.5C14 17.5 23 13.5 28.5 13" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><circle cx="10.5" cy="30.5" r="3.6" fill="#f03c17"/><circle cx="29.5" cy="12.6" r="4.4" fill="#fff"/><circle cx="29.5" cy="12.6" r="1.8" fill="#141414"/></svg>',
  );

// --- impalcatura della pagina --------------------------------------------

function whatsappLink(contatto) {
  const numero = String(contatto?.whatsapp || '').replace(/[^0-9]/g, '');
  if (!numero) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(contatto.messaggioWhatsapp || '')}`;
}

const ICONA_WHATSAPP = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15L2 22l5.2-1.4A10 10 0 1 0 12 2Zm5.6 14.1c-.2.7-1.2 1.3-1.9 1.4-.5.1-1.1.2-3.2-.7-2.7-1.1-4.4-3.9-4.6-4.1-.1-.2-1-1.4-1-2.6s.6-1.8.9-2.1c.2-.2.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2 0 .4-.1.5l-.4.5c-.1.1-.3.3-.1.6.1.3.6 1.1 1.4 1.8 1 .9 1.8 1.2 2.1 1.3.2.1.4.1.6-.1l.7-.8c.2-.2.4-.2.6-.1l1.9.9c.2.1.4.2.4.4.1.1.1.7-.1 1.4Z"/></svg>`;

function barra(sito, up, { attiva = '' } = {}) {
  const wa = whatsappLink(sito.contatto);
  const voci = [
    ['animazioni', 'Animazioni'],
    ['chi', "Chi c'è dietro"],
    ['cosa', 'Cosa possiamo fare'],
  ]
    .map(
      ([id, label]) =>
        `<a href="${up}#${id}"${attiva === id ? ' aria-current="page"' : ''}>${esc(label)}</a>`,
    )
    .join('');

  return `<header class="barra" id="barra">
  <div class="contenitore barra__riga">
    <a class="marchio" href="${up}">
      ${LOGO}
      <span class="marchio__nome">${esc(sito.nome || 'Schemi animati')}</span>
    </a>
    <nav class="menu" aria-label="Sezioni del sito">${voci}</nav>
    ${sito.bozza ? `<span class="versione" title="Versione pubblicata">${esc(VERSIONE)}</span>` : ''}
    ${
      wa
        ? `<a class="bottone bottone--whatsapp barra__cta" href="${esc(wa)}">${ICONA_WHATSAPP}<span>WhatsApp</span></a>`
        : ''
    }
  </div>
</header>`;
}

function pie(sito, up) {
  const c = sito.contatto || {};
  const wa = whatsappLink(c);
  const righe = [];
  if (c.email) righe.push(`<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>`);
  if (wa) righe.push(`<a href="${esc(wa)}">${esc(c.whatsapp)}</a>`);
  return `<footer class="pie">
  <div class="contenitore pie__riga">
    <a class="marchio marchio--pie" href="${up}">${LOGO}<span class="marchio__nome">${esc(sito.nome || '')}</span></a>
    <p class="pie__contatti">${righe.join(' · ')}</p>
    <p class="pie__nota">Schemi animati su misure reali del campo. <span class="versione">${esc(VERSIONE)}</span></p>
  </div>
</footer>`;
}

const bannerBozza = (sito) =>
  sito.bozza
    ? `<p class="banner-bozza">Bozza di lavoro: i testi sono una prima stesura. Si tolgono da <code>content/sito.json</code>.</p>`
    : '';

/** Piccole comparse allo scorrimento, spente per chi ha il movimento ridotto. */
const SCRIPT_ANIMAZIONI = `<script>
(function () {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var barra = document.getElementById('barra');
  if (barra) {
    var onScroll = function () { barra.classList.toggle('barra--staccata', window.scrollY > 8); };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }
  var elementi = document.querySelectorAll('[data-comparsa]');
  if (!elementi.length || !('IntersectionObserver' in window)) return;
  var mostra = function (el) { el.classList.add('comparsa--visibile'); };
  elementi.forEach(function (el) { el.classList.add('comparsa'); });
  var obs = new IntersectionObserver(function (voci) {
    voci.forEach(function (v) {
      if (!v.isIntersecting) return;
      mostra(v.target);
      obs.unobserve(v.target);
    });
  }, { rootMargin: '0px 0px -40px 0px', threshold: 0 });
  elementi.forEach(function (el) { obs.observe(el); });
  // Rete di sicurezza: qualunque cosa vada storta nell'osservatore, dopo un
  // secondo e mezzo il contenuto si vede comunque. Un testo nascosto da un
  // effetto e' un testo perso.
  setTimeout(function () { elementi.forEach(mostra); }, 1500);
})();
</script>`;

const layout = ({ title, description, head = '', body, depth, sito, attiva }) => {
  const up = '../'.repeat(depth) || './';
  return `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#0c7a2e">
<link rel="icon" href="${FAVICON}">
<link rel="stylesheet" href="${up}stile.css">
${head}
</head>
<body>
${bannerBozza(sito)}
${barra(sito, up, { attiva })}
${body}
${pie(sito, up)}
${SCRIPT_ANIMAZIONI}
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
  return tags.map(([p, c]) => `<meta property="${p}" content="${esc(c)}">`).join('\n');
}

const listBlock = (titolo, voci, classe = '') =>
  Array.isArray(voci) && voci.length
    ? `<h2>${esc(titolo)}</h2><ul class="punti ${classe}">${voci.map((v) => `<li>${esc(v)}</li>`).join('')}</ul>`
    : '';

// --- contatto -------------------------------------------------------------

/** Nel calcio dilettantistico il messaggio parte da WhatsApp, non da un form. */
function contattoBlocco(sito) {
  const c = sito.contatto || {};
  const wa = whatsappLink(c);
  const azioni = [];
  if (wa) {
    azioni.push(
      `<a class="bottone bottone--whatsapp bottone--grande" href="${esc(wa)}">${ICONA_WHATSAPP}<span>Scrivi su WhatsApp</span></a>`,
    );
  } else {
    azioni.push('<span class="da-scrivere">[NUMERO WHATSAPP DA METTERE IN content/sito.json]</span>');
  }
  if (c.email) {
    azioni.push(`<a class="bottone bottone--grande" href="mailto:${esc(c.email)}">${esc(c.email)}</a>`);
  } else {
    azioni.push('<span class="da-scrivere">[EMAIL DA METTERE IN content/sito.json]</span>');
  }

  const modulo = c.email
    ? `
<form class="modulo" id="modulo-contatto" data-email="${esc(c.email)}">
  <label>Nome<input name="nome" type="text" autocomplete="name" required></label>
  <label>Società o ruolo<input name="ruolo" type="text" required></label>
  <label>Messaggio<textarea name="messaggio" rows="4" required></textarea></label>
  <button class="bottone bottone--pieno" type="submit">Invia la mail</button>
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
    `<section class="contatto" id="contatto" data-comparsa>
  <div class="contatto__testo">
    <h2>${esc(c.titolo || 'Contatto')}</h2>
    <p>${testo(c.testo)}</p>
    <p class="azioni">${azioni.join('')}</p>
  </div>
  ${modulo}
</section>`,
    c.daVerificare,
  );
}

// --- pagina di una esercitazione -----------------------------------------

function scenePage({ data, duration }, sito, vicine) {
  const base = sito.baseUrl ? sito.baseUrl.replace(/\/$/, '') : '';
  const ogImage = base ? `${base}/media/${data.id}-og.png` : `../../media/${data.id}-og.png`;
  const altre = vicine
    .map(
      (s) => `<li class="scheda scheda--mini">
      <a href="../${s.data.id}/">
        <img src="../../media/${s.data.id}-schema.png" alt="" loading="lazy">
        <span>${esc(s.data.title)}</span>
      </a>
    </li>`,
    )
    .join('\n');

  const body = `
<main class="contenitore pagina">
  <article>
    <p class="briciole"><a href="../../#animazioni">${esc(data.group || 'Animazioni')}</a></p>
    <h1>${esc(data.title)}</h1>
    <p class="principio">${esc(data.principle)}</p>
    <p class="etichetta">${esc(data.category || 'esercitazione')}</p>

    <div id="scena"></div>
    <p class="testo">${esc(data.description || '')}</p>

    <div class="scarica">
      <a class="bottone" href="../../media/${data.id}.mp4" download>↓ Video MP4 · ${duration.toFixed(1)}s</a>
      <a class="bottone" href="../../media/${data.id}-schema.png" download>↓ Immagine dello schema</a>
      <button class="bottone" type="button" id="condividi" hidden>Condividi il video</button>
    </div>

    <div class="due-colonne" data-comparsa>
      <div>${listBlock('Punti chiave', data.coachingPoints, 'punti--si')}</div>
      <div>${listBlock('Errori tipici da correggere', data.commonErrors, 'punti--no')}</div>
    </div>

    ${data.source ? `<h2>Fonte</h2><p class="fonte">${esc(data.source)}</p>` : ''}
  </article>

  ${altre ? `<section data-comparsa><h2>Altre animazioni</h2><ul class="galleria galleria--mini">${altre}</ul></section>` : ''}

  ${contattoBlocco(sito)}
</main>

<script type="module">
  import { mount } from '../../assets/engine/index.js';
  const dati = await fetch('../../dati/${data.id}.json').then((r) => r.json());
  mount(document.getElementById('scena'), dati, { autoplay: false });
</script>

<script>
// Sul telefono conviene passare dal foglio di condivisione: da li' il video
// finisce su WhatsApp in due tocchi, senza cercarlo nei download.
(function () {
  var btn = document.getElementById('condividi');
  if (!btn || !navigator.share) return;
  btn.hidden = false;
  btn.addEventListener('click', async function () {
    var titolo = ${JSON.stringify(data.title)};
    try {
      var risposta = await fetch('../../media/${data.id}.mp4');
      var file = new File([await risposta.blob()], '${data.id}.mp4', { type: 'video/mp4' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: titolo });
        return;
      }
    } catch (e) {
      // niente file: si condivide comunque il link
    }
    try {
      await navigator.share({ title: titolo, url: location.href });
    } catch (e) {
      // condivisione annullata
    }
  });
})();
</script>
`;
  return layout({
    title: `${data.title} — ${sito.nome || 'Schemi animati'}`,
    description: data.principle,
    depth: 2,
    sito,
    attiva: 'animazioni',
    head: openGraph({
      title: data.title,
      description: data.principle,
      image: ogImage,
      url: base ? `${base}/esercizi/${data.id}/` : '',
    }),
    body,
  });
}

// --- homepage -------------------------------------------------------------

const card = (s, i) => `<li class="scheda" data-comparsa style="--ritardo:${(i % 3) * 70}ms">
  <a class="scheda__link" href="esercizi/${s.data.id}/">
    <span class="scheda__immagine">
      <img src="media/${s.data.id}-schema.png" alt="Schema completo: ${esc(s.data.title)}" loading="lazy" width="1600" height="${Math.round(1600 / viewAspect(s.data.view))}">
    </span>
    <span class="scheda__testo">
      <span class="scheda__titolo">${esc(s.data.title)}</span>
      <span class="scheda__riga">${esc(s.data.principle)}</span>
      <span class="etichetta">${esc(s.data.category || '')}</span>
    </span>
  </a>
  <p class="scheda__scarica">
    <a href="media/${s.data.id}.mp4" download>↓ Video</a>
    <a href="media/${s.data.id}-schema.png" download>↓ Immagine</a>
  </p>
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

function homePage(scenes, sito, pesoArchivio) {
  const apertura = scenes.find((s) => s.data.id === sito.apertura?.scena) || scenes[0];
  const chi = sito.chiCeDietro || {};
  const servizi = sito.cosaPossiamoFare || {};
  const wa = whatsappLink(sito.contatto);

  const chiTesto = `<h2>${esc(chi.titolo || "Chi c'è dietro")}</h2>
${(chi.paragrafi || []).map((p) => `<p>${testo(p)}</p>`).join('\n')}`;

  const fatti = (sito.fatti || [])
    .map(
      (f) => `<li><span class="fatto__numero">${esc(f.numero)}</span><span>${esc(f.testo)}</span></li>`,
    )
    .join('');

  const body = `
<main>

<section class="hero">
  <div class="contenitore hero__griglia">
    <div class="hero__testo">
      <p class="occhiello">Esercitazioni animate</p>
      <h1>${testo(sito.titolo)}</h1>
      <p class="sottotitolo">${testo(sito.frase)}</p>
      <p class="azioni">
        <a class="bottone bottone--pieno bottone--grande" href="#animazioni">Guarda le animazioni</a>
        ${wa ? `<a class="bottone bottone--whatsapp bottone--grande" href="${esc(wa)}">${ICONA_WHATSAPP}<span>Scrivici su WhatsApp</span></a>` : ''}
      </p>
    </div>
    <div class="hero__campo">
      ${apertura ? '<div id="apertura"></div>' : ''}
      ${sito.apertura?.didascalia ? `<p class="didascalia">${esc(sito.apertura.didascalia)}</p>` : ''}
    </div>
  </div>
  ${fatti ? `<div class="contenitore"><ul class="fatti">${fatti}</ul></div>` : ''}
</section>

<section class="contenitore sezione" id="animazioni" data-comparsa>
  <h2>${esc(sito.galleria?.titolo || 'Le animazioni')}</h2>
  <p class="testo">${esc(sito.galleria?.intro || '')}</p>
  <p class="azioni">
    <a class="bottone" href="media/${ARCHIVIO}" download>↓ Scarica tutti i video e gli schemi (${pesoArchivio})</a>
  </p>
  ${galleria(scenes)}
</section>

<section class="fascia" id="chi">
  <div class="contenitore chi" data-comparsa>
    <div>${blocco(chiTesto, chi.daVerificare)}</div>
    ${
      chi.foto
        ? `<img class="chi__foto" src="${esc(chi.foto)}" alt="${esc(chi.fotoAlt || '')}">`
        : `<div class="chi__foto chi__foto--vuota"><span class="da-scrivere">[FOTO SUL CAMPO]</span></div>`
    }
  </div>
</section>

<section class="contenitore sezione" id="cosa" data-comparsa>
  <h2>${esc(servizi.titolo || 'Cosa possiamo fare')}</h2>
  <div class="servizi">
${(servizi.voci || [])
  .map(
    (v, i) => `    <div class="servizio">
      <span class="servizio__numero">${i + 1}</span>
      <h3>${esc(v.titolo)}</h3>
      <p>${testo(v.testo)}</p>
    </div>`,
  )
  .join('\n')}
  </div>
</section>

<div class="contenitore">
  ${contattoBlocco(sito)}
</div>

</main>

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

  const base = sito.baseUrl ? sito.baseUrl.replace(/\/$/, '') : '';
  return layout({
    title: `${sito.nome || 'Schemi animati'} — esercitazioni di calcio animate`,
    description: sito.frase || '',
    depth: 0,
    sito,
    head: apertura
      ? openGraph({
          title: sito.nome || 'Schemi animati',
          description: sito.frase || '',
          image: base
            ? `${base}/media/${apertura.data.id}-og.png`
            : `./media/${apertura.data.id}-og.png`,
          url: base ? `${base}/` : '',
        })
      : '',
    body,
  });
}

/**
 * Archivio unico con tutti i video e tutti gli schemi. Chi prepara una serata
 * tecnica non vuole scaricare tredici volte: vuole una cartella.
 */
async function creaArchivio(elenco, mediaDir) {
  const voci = [];
  const indice = ["Animazioni tattiche — video e schemi", ''];

  for (const { data, duration } of elenco) {
    const mp4 = path.join(mediaDir, `${data.id}.mp4`);
    const png = path.join(mediaDir, `${data.id}-schema.png`);
    if (existsSync(mp4)) {
      voci.push({ name: `video/${data.id}.mp4`, data: await readFile(mp4) });
    }
    if (existsSync(png)) {
      voci.push({ name: `schemi/${data.id}.png`, data: await readFile(png) });
    }
    indice.push(`${data.title} (${duration.toFixed(1)}s)`);
    indice.push(`  ${data.principle}`);
    if (data.source) indice.push(`  Fonte: ${data.source}`);
    indice.push('');
  }
  if (!voci.length) return '';

  voci.push({ name: 'ELENCO.txt', data: Buffer.from(indice.join('\n'), 'utf8') });
  const zip = createZip(voci);
  await writeFile(path.join(DIST, 'media', ARCHIVIO), zip);
  return `${(zip.length / 1024 / 1024).toFixed(1)} MB`;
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
  scenes.push({ data, duration: scene.duration, raw });
}

// ordine didattico: prima i principi offensivi, poi i comportamenti difensivi
scenes.sort((a, b) => (a.data.order ?? 99) - (b.data.order ?? 99));

for (const [i, entry] of scenes.entries()) {
  await writeFile(path.join(DIST, 'dati', `${entry.data.id}.json`), entry.raw);
  const dir = path.join(DIST, 'esercizi', entry.data.id);
  await mkdir(dir, { recursive: true });
  // le tre successive in ordine didattico, per continuare a guardare
  const vicine = [1, 2, 3].map((k) => scenes[(i + k) % scenes.length]).filter((s) => s !== entry);
  await writeFile(path.join(dir, 'index.html'), scenePage(entry, sito, vicine));
}

await cp(path.join(ROOT, 'site', 'stile.css'), path.join(DIST, 'stile.css'));
await cp(path.join(ROOT, 'src', 'engine'), path.join(DIST, 'assets', 'engine'), { recursive: true });

const media = path.join(ROOT, 'public', 'media');
let pesoArchivio = '';
if (existsSync(media)) {
  await cp(media, path.join(DIST, 'media'), { recursive: true });
  pesoArchivio = await creaArchivio(scenes, media);
} else {
  console.warn('  ! nessun media esportato: esegui `npm run esporta` per avere video e anteprime');
}

await writeFile(path.join(DIST, 'index.html'), homePage(scenes, sito, pesoArchivio));

console.log(`\n  ✔ dist/ pronto — ${scenes.length} esercitazione/i\n`);
for (const s of scenes) console.log(`    esercizi/${s.data.id}/  (${s.duration.toFixed(1)}s)`);
if (sito.bozza) console.log('\n    i testi sono ancora una bozza (content/sito.json)');
console.log('');
