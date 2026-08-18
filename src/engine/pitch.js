// Il campo. Misure vere in metri (regolamento FIGC/IFAB), cosi' le distanze
// che si vedono nell'animazione sono le distanze che si vedono in campo.
//
// Sistema di riferimento:
//   x = larghezza,  0 al centro, negativo a sinistra   (-34 .. +34)
//   y = profondita', 0 sulla linea di porta attaccata, cresce allontanandosi
//   si attacca quindi verso y decrescente.

export const PITCH = {
  length: 105,
  width: 68,
  halfLength: 52.5,
  penaltyAreaDepth: 16.5,
  penaltyAreaHalfWidth: 20.16,
  goalAreaDepth: 5.5,
  goalAreaHalfWidth: 9.16,
  goalHalfWidth: 3.66,
  goalDepth: 2,
  penaltySpot: 11,
  arcRadius: 9.15,
  centreCircleRadius: 9.15,
  cornerRadius: 1,
};

export const COLORS = {
  surround: '#e7f6dc',
  turf: '#ffffff',
  lines: '#0c7a2e',
  attacker: '#f03c17',
  defender: '#ffe11a',
  keeper: '#ffffff',
  ink: '#111111',
  cone: '#e0201b',
};

/** Inquadrature disponibili. Ogni scena ne sceglie una per nome. */
export const VIEWS = {
  // Meta' campo d'attacco: e' l'inquadratura dei manuali, con il cerchio di
  // centrocampo che entra in basso.
  'attacking-half': { x0: -37.5, x1: 37.5, y0: -5.5, y1: 57 },
  // Solo l'ultimo terzo, per le situazioni dentro e attorno all'area.
  'final-third': { x0: -26, x1: 26, y0: -4.5, y1: 36 },
};

/**
 * Trasformazione metri -> pixel. La scala e' unica sui due assi: gli schemi
 * non vanno mai schiacciati, altrimenti gli angoli di corsa mentono.
 */
export function createView(name, widthPx, heightPx) {
  const b = VIEWS[name] || VIEWS['attacking-half'];
  const w = b.x1 - b.x0;
  const h = b.y1 - b.y0;
  const scale = Math.min(widthPx / w, heightPx / h);
  const offsetX = (widthPx - w * scale) / 2;
  const offsetY = (heightPx - h * scale) / 2;
  return {
    name,
    bounds: b,
    scale,
    widthPx,
    heightPx,
    /** [x, y] in metri -> [px, py] sul canvas. */
    toPx: ([x, y]) => [offsetX + (x - b.x0) * scale, offsetY + (y - b.y0) * scale],
    /** lunghezza in metri -> lunghezza in pixel. */
    m: (metres) => metres * scale,
    /** rapporto larghezza/altezza dell'inquadratura, per il CSS. */
    aspect: w / h,
  };
}

export const viewAspect = (name) => {
  const b = VIEWS[name] || VIEWS['attacking-half'];
  return (b.x1 - b.x0) / (b.y1 - b.y0);
};

function strokePath(ctx, view, points, close = false) {
  ctx.beginPath();
  points.forEach((p, i) => {
    const [px, py] = view.toPx(p);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  if (close) ctx.closePath();
  ctx.stroke();
}

/** Disegna il campo: erba, righe, area, area piccola, arco, porta. */
export function drawPitch(ctx, view) {
  const { bounds } = view;
  const lw = Math.max(1.5, view.m(0.22));

  ctx.save();
  ctx.fillStyle = COLORS.surround;
  ctx.fillRect(0, 0, view.widthPx, view.heightPx);

  // Terreno di gioco (bianco, look da manuale)
  const [tx, ty] = view.toPx([-PITCH.width / 2, -PITCH.goalDepth - 0.6]);
  const [bx, by] = view.toPx([PITCH.width / 2, bounds.y1]);
  ctx.fillStyle = COLORS.turf;
  ctx.fillRect(tx, ty, bx - tx, by - ty);

  ctx.strokeStyle = COLORS.lines;
  ctx.lineWidth = lw;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';

  const halfW = PITCH.width / 2;

  // Perimetro visibile: linea di porta, due linee laterali
  strokePath(ctx, view, [
    [-halfW, bounds.y1],
    [-halfW, 0],
    [halfW, 0],
    [halfW, bounds.y1],
  ]);

  // Linea di meta' campo e cerchio di centrocampo (se entrano nell'inquadratura)
  if (bounds.y1 > PITCH.halfLength) {
    strokePath(ctx, view, [
      [-halfW, PITCH.halfLength],
      [halfW, PITCH.halfLength],
    ]);
    const [cx, cy] = view.toPx([0, PITCH.halfLength]);
    ctx.beginPath();
    ctx.arc(cx, cy, view.m(PITCH.centreCircleRadius), 0, Math.PI * 2);
    ctx.stroke();
  }

  // Area di rigore
  strokePath(ctx, view, [
    [-PITCH.penaltyAreaHalfWidth, 0],
    [-PITCH.penaltyAreaHalfWidth, PITCH.penaltyAreaDepth],
    [PITCH.penaltyAreaHalfWidth, PITCH.penaltyAreaDepth],
    [PITCH.penaltyAreaHalfWidth, 0],
  ]);

  // Area di porta
  strokePath(ctx, view, [
    [-PITCH.goalAreaHalfWidth, 0],
    [-PITCH.goalAreaHalfWidth, PITCH.goalAreaDepth],
    [PITCH.goalAreaHalfWidth, PITCH.goalAreaDepth],
    [PITCH.goalAreaHalfWidth, 0],
  ]);

  // Dischetto
  const [sx, sy] = view.toPx([0, PITCH.penaltySpot]);
  ctx.fillStyle = COLORS.lines;
  ctx.beginPath();
  ctx.arc(sx, sy, Math.max(1.5, view.m(0.35)), 0, Math.PI * 2);
  ctx.fill();

  // Arco: solo la parte fuori dall'area
  const cosA = PITCH.penaltyAreaDepth - PITCH.penaltySpot; // 5.5 m
  const a = Math.acos(cosA / PITCH.arcRadius);
  ctx.beginPath();
  ctx.arc(sx, sy, view.m(PITCH.arcRadius), -a + Math.PI / 2, a + Math.PI / 2);
  ctx.stroke();

  drawGoal(ctx, view);
  ctx.restore();
}

/** Porta vista dall'alto, con la rete tratteggiata come nei disegni di rivista. */
function drawGoal(ctx, view) {
  const gw = PITCH.goalHalfWidth;
  const [x0, y0] = view.toPx([-gw, -PITCH.goalDepth]);
  const [x1, y1] = view.toPx([gw, 0]);
  const w = x1 - x0;
  const h = y1 - y0;

  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x0, y0, w, h);

  // Maglie della rete
  ctx.beginPath();
  ctx.rect(x0, y0, w, h);
  ctx.clip();
  ctx.strokeStyle = '#7c7c7c';
  ctx.lineWidth = 1;
  const step = Math.max(4, view.m(0.55));
  for (let d = -h; d < w + h; d += step) {
    ctx.beginPath();
    ctx.moveTo(x0 + d, y0);
    ctx.lineTo(x0 + d + h, y0 + h);
    ctx.moveTo(x0 + d, y0 + h);
    ctx.lineTo(x0 + d + h, y0);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = Math.max(1.5, view.m(0.2));
  ctx.strokeRect(x0, y0, w, h);
  ctx.restore();
}

/** Cinesino. */
export function drawCone(ctx, view, [x, y]) {
  const [px, py] = view.toPx([x, y]);
  const s = Math.max(6, view.m(1.15));
  ctx.save();
  ctx.fillStyle = COLORS.cone;
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(px, py - s);
  ctx.lineTo(px + s * 0.62, py + s * 0.55);
  ctx.lineTo(px - s * 0.62, py + s * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Zona da difendere: rettangolo tratteggiato con velatura, come nelle figure
 * dell'articolo. Serve a dire «il pericolo e' qui», non a decorare.
 */
export function drawZone(ctx, view, { from, to, label }) {
  const [x0, y0] = view.toPx(from);
  const [x1, y1] = view.toPx(to);
  const x = Math.min(x0, x1);
  const y = Math.min(y0, y1);
  const w = Math.abs(x1 - x0);
  const h = Math.abs(y1 - y0);

  ctx.save();
  ctx.fillStyle = 'rgba(20, 20, 20, 0.07)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = COLORS.lines;
  ctx.lineWidth = Math.max(1.5, view.m(0.22));
  ctx.setLineDash([view.m(1.1), view.m(0.7)]);
  ctx.strokeRect(x, y, w, h);
  ctx.restore();

  if (!label) return;
  // Etichetta in un riquadro bianco, come nelle figure: sopra le righe del
  // campo il testo nudo diventa illeggibile.
  const fontSize = Math.max(9, Math.round(view.m(1.3)));
  ctx.save();
  ctx.font = `600 ${fontSize}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
  const pad = fontSize * 0.5;
  const boxW = ctx.measureText(label).width + pad * 2;
  const boxH = fontSize + pad * 1.4;
  const boxX = Math.min(Math.max(x + w / 2 - boxW / 2, 4), view.widthPx - boxW - 4);
  const boxY = Math.max(y - boxH - fontSize * 0.5, 4);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([]);
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeRect(boxX, boxY, boxW, boxH);
  ctx.fillStyle = COLORS.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, boxX + pad, boxY + boxH / 2);
  ctx.restore();
}

/**
 * Cerchio di marcatura: dice che quel difensore sta addosso a quell'attaccante.
 * Si disegna attorno alle posizioni correnti dei due giocatori, quindi segue
 * la coppia mentre si muove.
 */
export function drawMarking(ctx, view, points) {
  if (points.length < 2) return;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const rx = (Math.max(...xs) - Math.min(...xs)) / 2 + 2.4;
  const ry = (Math.max(...ys) - Math.min(...ys)) / 2 + 2.4;
  const [px, py] = view.toPx([cx, cy]);

  ctx.save();
  ctx.strokeStyle = COLORS.defender;
  ctx.lineWidth = Math.max(2, view.m(0.3));
  ctx.setLineDash([view.m(1.2), view.m(0.9)]);
  ctx.beginPath();
  ctx.ellipse(px, py, view.m(rx), view.m(ry), 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** Porticina / meta: due paletti e la linea da superare. */
export function drawSmallGoal(ctx, view, { from, to }) {
  ctx.save();
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = Math.max(2, view.m(0.3));
  ctx.setLineDash([view.m(0.8), view.m(0.6)]);
  strokePath(ctx, view, [from, to]);
  ctx.restore();
  drawCone(ctx, view, from);
  drawCone(ctx, view, to);
}
