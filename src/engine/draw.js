// Disegno di uno stato di scena su un canvas 2D.
// La tavolozza e' quella dei disegni tattici: campo verde, attaccanti rossi,
// difensori gialli, tracce nere. Niente colori nuovi.

import { COLORS, drawPitch, drawCone, drawSmallGoal, drawZone, drawMarking } from './pitch.js';
import { pathPoint, pathDirection, normal, scale, add } from './geometry.js';

const PLAYER_RADIUS = 1.45; // metri
const BALL_RADIUS = 0.75;

function traceStyle(trace) {
  if (trace.kind === 'pass' || trace.kind === 'shot') {
    return { color: COLORS.ink, dash: null, wavy: false, width: 0.26 };
  }
  if (trace.kind === 'carry') {
    return { color: COLORS.ink, dash: null, wavy: true, width: 0.24 };
  }
  // corsa senza palla: rossa per gli attaccanti, gialla per i difensori
  const color = trace.role === 'defender' ? COLORS.defender : COLORS.attacker;
  return { color, dash: [1.5, 1.0], wavy: false, width: 0.34 };
}

/** Punti del tratto disegnato, da 0 alla frazione `upTo` del percorso. */
function partialPoints(path, upTo, steps) {
  const pts = [];
  for (let i = 0; i <= steps; i++) pts.push(pathPoint(path, (upTo * i) / steps));
  return pts;
}

/** Linea ondulata: la conduzione palla, come nei manuali. */
function wavyPoints(path, upTo, view) {
  const lengthPx = view.m(1) * 1; // solo per coerenza di lettura
  const steps = Math.max(24, Math.round(upTo * 90));
  const pts = [];
  const amplitude = 0.5; // metri
  const waves = 2.4; // onde per metro di percorso, normalizzato sotto
  for (let i = 0; i <= steps; i++) {
    const s = (upTo * i) / steps;
    const base = pathPoint(path, s);
    const dir = pathDirection(path, s);
    const n = normal(dir);
    const phase = Math.sin(s * Math.PI * 2 * waves * 1.6);
    // le estremita' tornano sulla linea, cosi' il tratto parte e finisce pulito
    const damp = Math.sin(Math.min(1, s / Math.max(upTo, 1e-6)) * Math.PI) ** 0.4;
    pts.push(add(base, scale(n, amplitude * phase * damp)));
  }
  void lengthPx;
  return pts;
}

function strokePoints(ctx, view, pts, { color, width, dash }) {
  if (pts.length < 2) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.6, view.m(width));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (dash) ctx.setLineDash(dash.map((d) => Math.max(3, view.m(d))));
  ctx.beginPath();
  pts.forEach((p, i) => {
    const [px, py] = view.toPx(p);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.restore();
}

function drawArrowHead(ctx, view, at, dir, color, sizeM = 1.5) {
  const [px, py] = view.toPx(at);
  const angle = Math.atan2(dir[1], dir[0]);
  const s = Math.max(6, view.m(sizeM));
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-s, s * 0.42);
  ctx.lineTo(-s * 0.72, 0);
  ctx.lineTo(-s, -s * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTrace(ctx, view, trace) {
  const style = traceStyle(trace);
  const upTo = trace.progress;
  if (upTo <= 0.01) return;
  const pts = style.wavy
    ? wavyPoints(trace.path, upTo, view)
    : partialPoints(trace.path, upTo, trace.path.via ? 32 : 1);
  strokePoints(ctx, view, pts, style);
  const head = pathPoint(trace.path, upTo);
  const dir = pathDirection(trace.path, upTo);
  drawArrowHead(ctx, view, head, dir, style.color, style.wavy ? 1.3 : 1.5);
}

function drawPlayer(ctx, view, actor) {
  const [px, py] = view.toPx(actor.pos);
  const r = Math.max(7, view.m(PLAYER_RADIUS));
  const fill =
    actor.role === 'defender' ? COLORS.defender : actor.role === 'keeper' ? COLORS.keeper : COLORS.attacker;
  ctx.save();
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, view.m(0.2));
  ctx.strokeStyle = COLORS.ink;
  ctx.stroke();
  if (actor.label) {
    ctx.fillStyle = actor.role === 'attacker' ? '#ffffff' : COLORS.ink;
    ctx.font = `bold ${Math.round(r * 1.15)}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(actor.label), px, py + r * 0.06);
  }
  ctx.restore();
}

function drawBall(ctx, view, ball) {
  const [px, py] = view.toPx(ball.pos);
  const r = Math.max(3.5, view.m(BALL_RADIUS));
  ctx.save();
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = COLORS.ink;
  ctx.stroke();
  // pentagono centrale: basta un puntino per riconoscerlo a 40 px
  ctx.beginPath();
  ctx.arc(px, py, r * 0.45, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.ink;
  ctx.fill();
  ctx.restore();
}

function drawProp(ctx, view, prop, state) {
  if (prop.type === 'cone') drawCone(ctx, view, prop.at);
  else if (prop.type === 'gate' || prop.type === 'meta') drawSmallGoal(ctx, view, prop);
  else if (prop.type === 'zone') drawZone(ctx, view, prop);
  else if (prop.type === 'marcatura') {
    // segue la coppia marcatore/marcato mentre si muove
    const pts = (prop.around || [])
      .map((id) => state.actors.find((a) => a.id === id))
      .filter(Boolean)
      .map((a) => a.pos);
    drawMarking(ctx, view, pts);
  }
}

/** Riquadro con il titolo, come nelle figure dei manuali. Usato nel PNG finale. */
function drawCaption(ctx, view, caption) {
  if (!caption) return;
  const pad = view.m(0.9);
  const fontSize = Math.max(11, Math.round(view.m(1.9)));
  ctx.save();
  ctx.font = `600 ${fontSize}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
  const lines = Array.isArray(caption) ? caption : [caption];
  const widths = lines.map((l) => ctx.measureText(l).width);
  const boxW = Math.max(...widths) + pad * 2;
  const boxH = lines.length * fontSize * 1.35 + pad * 1.6;
  const x = view.widthPx - boxW - view.m(2.5);
  const y = view.heightPx - boxH - view.m(2.5);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 1.5;
  ctx.fillRect(x, y, boxW, boxH);
  ctx.strokeRect(x, y, boxW, boxH);
  ctx.fillStyle = COLORS.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, x + pad, y + pad * 0.8 + i * fontSize * 1.35));
  ctx.restore();
}

/**
 * Disegna un intero fotogramma.
 * `state` arriva da `scene.sampleAt(t)`, `view` da `createView(...)`.
 */
export function drawFrame(ctx, view, state, { props = [], caption = null } = {}) {
  ctx.clearRect(0, 0, view.widthPx, view.heightPx);
  drawPitch(ctx, view);
  for (const p of props) drawProp(ctx, view, p, state);
  for (const trace of state.traces) drawTrace(ctx, view, trace);
  for (const actor of state.actors) drawPlayer(ctx, view, actor);
  drawBall(ctx, view, state.ball);
  drawCaption(ctx, view, caption);
}
