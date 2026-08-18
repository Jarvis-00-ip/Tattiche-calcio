// Geometria di base. Nessuna dipendenza dal browser: questo modulo gira
// identico dentro la pagina e dentro gli script di verifica in Node.

export const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);

export const lerp = (a, b, t) => a + (b - a) * t;

/** Accelerazione/decelerazione dolce. */
export const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/** Il pallone parte forte e rallenta: passaggio raso terra. */
export const easeOut = (t) => 1 - Math.pow(1 - t, 1.6);

// Profilo di corsa: accelerazione, tratto lanciato, breve decelerazione.
// Un `easeInOut` classico ha un picco di velocita' doppio della media, e su una
// corsa di 12 m in 2" verrebbero 12 m/s, che nessun ragazzino fa. Con il
// profilo trapezoidale il picco resta il 29% sopra la media.
const RUN_ACCEL = 0.25;
const RUN_DECEL = 0.2;
const RUN_PEAK = 1 / (1 - RUN_ACCEL / 2 - RUN_DECEL / 2);

/** Spazio percorso (frazione) al tempo normalizzato t, con profilo di corsa. */
export function easeRun(t) {
  const x = clamp(t, 0, 1);
  const cruise = 1 - RUN_ACCEL - RUN_DECEL;
  if (x < RUN_ACCEL) return (RUN_PEAK * x * x) / (2 * RUN_ACCEL);
  if (x < RUN_ACCEL + cruise) return RUN_PEAK * (RUN_ACCEL / 2 + (x - RUN_ACCEL));
  const u = x - RUN_ACCEL - cruise;
  return RUN_PEAK * (RUN_ACCEL / 2 + cruise + u - (u * u) / (2 * RUN_DECEL));
}

export const easings = { linear: (t) => t, easeInOut, easeOut, easeRun };

export const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
export const scale = (a, k) => [a[0] * k, a[1] * k];
export const len = (a) => Math.hypot(a[0], a[1]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function normalize(a) {
  const l = len(a);
  return l < 1e-9 ? [0, 0] : [a[0] / l, a[1] / l];
}

/** Normale sinistra al vettore (serve per le linee ondulate e le frecce). */
export const normal = (a) => [-a[1], a[0]];

/** Punto su un segmento retto. */
export const linePoint = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

/** Punto su una Bezier quadratica: `via` e' il punto di controllo. */
export function quadPoint(a, via, b, t) {
  const u = 1 - t;
  return [
    u * u * a[0] + 2 * u * t * via[0] + t * t * b[0],
    u * u * a[1] + 2 * u * t * via[1] + t * t * b[1],
  ];
}

/**
 * Un percorso e' `{from, to, via?}`. Con `via` diventa curvo.
 * `rawPoint` usa il parametro nativo della curva, che non e' uniforme:
 * per questo sotto c'e' la riparametrizzazione per lunghezza d'arco.
 */
export function rawPoint(path, t) {
  return path.via ? quadPoint(path.from, path.via, path.to, t) : linePoint(path.from, path.to, t);
}

const ARC_SAMPLES = 48;

/** Tabella cumulativa delle lunghezze, calcolata una volta sola per percorso. */
function arcTable(path) {
  if (path._arc) return path._arc;
  if (!path.via) {
    const table = { lengths: null, total: dist(path.from, path.to) };
    Object.defineProperty(path, '_arc', { value: table, enumerable: false });
    return table;
  }
  const lengths = [0];
  let prev = path.from;
  let total = 0;
  for (let i = 1; i <= ARC_SAMPLES; i++) {
    const p = quadPoint(path.from, path.via, path.to, i / ARC_SAMPLES);
    total += dist(prev, p);
    lengths.push(total);
    prev = p;
  }
  const table = { lengths, total };
  Object.defineProperty(path, '_arc', { value: table, enumerable: false });
  return table;
}

export const pathLength = (path) => arcTable(path).total;

/**
 * Punto a frazione `s` della *lunghezza* del percorso: velocita' costante
 * anche sulle curve, altrimenti una sovrapposizione sembra rallentare a meta'.
 */
export function pathPoint(path, s) {
  const t = clamp(s, 0, 1);
  if (!path.via) return linePoint(path.from, path.to, t);
  const { lengths, total } = arcTable(path);
  if (total < 1e-9) return path.from.slice();
  const target = t * total;
  let i = 1;
  while (i < lengths.length && lengths[i] < target) i++;
  const l0 = lengths[i - 1];
  const l1 = lengths[i];
  const local = l1 - l0 < 1e-9 ? 0 : (target - l0) / (l1 - l0);
  return quadPoint(path.from, path.via, path.to, (i - 1 + local) / ARC_SAMPLES);
}

/** Direzione (versore) del percorso alla frazione `s`. */
export function pathDirection(path, s) {
  const a = pathPoint(path, clamp(s - 0.01, 0, 1));
  const b = pathPoint(path, clamp(s + 0.01, 0, 1));
  return normalize(sub(b, a));
}

/** Campiona il percorso in `n` punti (estremi inclusi). */
export function samplePath(path, n = 32) {
  const out = [];
  for (let i = 0; i <= n; i++) out.push(pathPoint(path, i / n));
  return out;
}

/**
 * Distanza punto-segmento. E' il controllo geometrico chiave: dice se un
 * passaggio passa davvero lontano dal difensore o se gli finisce addosso.
 */
export function distToSegment(p, a, b) {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const l2 = abx * abx + aby * aby;
  if (l2 < 1e-9) return dist(p, a);
  let t = ((p[0] - a[0]) * abx + (p[1] - a[1]) * aby) / l2;
  t = clamp(t, 0, 1);
  return dist(p, [a[0] + t * abx, a[1] + t * aby]);
}

/** Distanza minima fra un punto e un percorso, curve comprese. */
export function distToPath(p, path, samples = 48) {
  const pts = samplePath(path, samples);
  let min = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const d = distToSegment(p, pts[i - 1], pts[i]);
    if (d < min) min = d;
  }
  return min;
}
