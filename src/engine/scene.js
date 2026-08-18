// Dal descrittore di scena (JSON) allo stato del campo a un istante `t`.
// Anche questo modulo e' puro: non tocca il DOM, cosi' gli script di verifica
// e di esportazione ragionano esattamente sugli stessi numeri della pagina.

import { clamp, easeRun, easeOut, easeInOut, pathPoint, pathDirection, add, scale, sub } from './geometry.js';

const MOVING_KINDS = new Set(['run', 'carry']);
const BALL_KINDS = new Set(['carry', 'pass', 'shot']);

const DEFAULT_HOLD = 1.4; // secondi di fermo-immagine finale sullo schema completo

/** Distanza del pallone dal piede di chi lo conduce. */
const BALL_LEAD = 2.3;

/** Secondi di raccordo fra il punto d'arrivo del passaggio e il piede. */
const SETTLE = 0.35;

/** Movimenti che partono entro questo scarto appartengono alla stessa fase. */
const PHASE_GAP = 0.45;

/** Ripiego quando uno step non ha un testo: meglio l'id che niente. */
const humanise = (id) =>
  id ? String(id).replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()) : '';

function fail(msg) {
  throw new Error(`Scena non valida: ${msg}`);
}

/**
 * Compila il descrittore.
 * Ritorna un oggetto con `duration`, `sampleAt(t)` e i dati statici della scena.
 */
export function compileScene(data) {
  if (!data || !Array.isArray(data.actors)) fail('manca la lista `actors`');

  const actors = new Map();
  for (const a of data.actors) {
    if (!a.id) fail('un attore non ha `id`');
    if (!Array.isArray(a.at) || a.at.length !== 2) fail(`attore ${a.id}: "at" deve essere [x, y]`);
    actors.set(a.id, {
      id: a.id,
      role: a.role || 'attacker',
      label: a.label ?? a.id,
      start: a.at.slice(),
      steps: [],
    });
  }

  const steps = (data.steps || []).map((s, i) => ({ index: i, ...s }));
  for (const s of steps) {
    if (typeof s.at !== 'number' || typeof s.dur !== 'number' || s.dur <= 0) {
      fail(`step ${s.index} (${s.kind}): servono "at" e "dur" in secondi`);
    }
  }

  // --- 1. Percorsi dei giocatori -------------------------------------------
  // `from` di ogni movimento e' la fine del movimento precedente dello stesso
  // giocatore: nel descrittore si scrive solo dove si va, non da dove.
  for (const s of steps) {
    if (!MOVING_KINDS.has(s.kind)) continue;
    const actor = actors.get(s.actor);
    if (!actor) fail(`step ${s.index}: attore sconosciuto "${s.actor}"`);
    if (!Array.isArray(s.to)) fail(`step ${s.index}: un movimento deve avere "to" = [x, y]`);
    actor.steps.push(s);
  }
  for (const actor of actors.values()) {
    actor.steps.sort((a, b) => a.at - b.at);
    let cursor = actor.start;
    for (const s of actor.steps) {
      s.path = { from: s.from ? s.from.slice() : cursor.slice(), to: s.to.slice() };
      if (s.via) s.path.via = s.via.slice();
      cursor = s.path.to;
    }
    actor.end = cursor;
  }

  /** Posizione di un giocatore all'istante t. */
  function actorPosition(id, t) {
    const actor = actors.get(id);
    if (!actor) fail(`attore sconosciuto "${id}"`);
    let pos = actor.start;
    for (const s of actor.steps) {
      if (t <= s.at) break;
      const p = clamp((t - s.at) / s.dur, 0, 1);
      pos = pathPoint(s.path, easeRun(p));
    }
    return pos;
  }

  /**
   * Verso in cui e' rivolto un giocatore: serve a mettere il pallone davanti al
   * piede giusto. E' quello dell'ultimo movimento iniziato — se restasse
   * indietro, fra un movimento e l'altro il pallone salterebbe da una parte
   * all'altra del giocatore.
   */
  function actorHeading(id, t) {
    const actor = actors.get(id);
    let heading = [0, -1];
    for (const s of actor.steps) {
      if (t < s.at) break;
      heading = pathDirection(s.path, clamp((t - s.at) / s.dur, 0, 1));
    }
    return heading;
  }

  // --- 2. Percorsi del pallone ---------------------------------------------
  const initialBall = data.ball || {};
  if (!initialBall.with && !initialBall.at) fail('`ball` deve avere `with` (id) oppure `at` ([x, y])');

  const ballSteps = steps.filter((s) => BALL_KINDS.has(s.kind)).sort((a, b) => a.at - b.at);
  for (const s of ballSteps) {
    // Da dove si trova il pallone un attimo prima: serve a raccordare ogni
    // cambio di regime (volo -> piede, piede -> volo) senza scatti.
    s.settleFrom = ballState(s.at - 1e-4).pos;
    if (s.kind === 'carry') continue; // il pallone segue il conduttore
    const originId = s.from;
    if (typeof originId !== 'string' || !actors.has(originId)) {
      fail(`step ${s.index}: un passaggio deve partire da un attore ("from")`);
    }
    // Il pallone parte da dov'e', non dal centro del giocatore: altrimenti a
    // ogni passaggio farebbe un saltino di mezzo metro.
    const origin = s.settleFrom;
    if (Math.hypot(...sub(origin, actorPosition(originId, s.at))) > 2.5) {
      fail(`step ${s.index}: ${originId} calcia un pallone che non ha`);
    }
    // Il bersaglio puo' essere un punto dello spazio o un compagno: nel secondo
    // caso si congela la sua posizione all'istante d'arrivo, cosi' la traccia
    // disegnata resta stabile.
    let target;
    if (Array.isArray(s.to)) target = s.to.slice();
    else if (typeof s.to === 'string') target = actorPosition(s.to, s.at + s.dur);
    else fail(`step ${s.index}: "to" deve essere [x, y] o l'id di un compagno`);
    s.path = { from: origin, to: target };
    if (s.via) s.path.via = s.via.slice();
    s.receiverId = s.receiver || (typeof s.to === 'string' ? s.to : null);
  }

  function ballState(t) {
    let active = null;
    for (const s of ballSteps) {
      if (s.at <= t) active = s;
      else break;
    }
    if (!active) {
      if (initialBall.with) return carried(initialBall.with, t);
      return { pos: initialBall.at.slice(), carriedBy: null };
    }
    if (active.kind === 'carry') return settle(active, carried(active.actor, t).pos, active.at, active.actor, t);
    const p = clamp((t - active.at) / active.dur, 0, 1);
    if (p < 1) return { pos: pathPoint(active.path, easeOut(p)), carriedBy: null, inFlight: true };
    if (!active.receiverId) return { pos: active.path.to.slice(), carriedBy: null };
    // Controllo: il pallone e' fermo dove e' arrivato e in poche decine di
    // centesimi passa sotto il piede di chi lo riceve. Senza questo raccordo
    // farebbe un salto secco nel fotogramma dell'aggancio.
    return settle(
      { settleFrom: active.path.to },
      carried(active.receiverId, t).pos,
      active.at + active.dur,
      active.receiverId,
      t,
    );
  }

  /** Raccordo lineare fra `step.settleFrom` e la posizione al piede. */
  function settle(step, foot, from, carrier, t) {
    const anchor = step.settleFrom;
    const q = clamp((t - from) / SETTLE, 0, 1);
    if (!anchor || q >= 1) return { pos: foot, carriedBy: carrier };
    const e = easeInOut(q);
    return {
      pos: [anchor[0] + (foot[0] - anchor[0]) * e, anchor[1] + (foot[1] - anchor[1]) * e],
      carriedBy: carrier,
    };
  }

  function carried(id, t) {
    const pos = actorPosition(id, t);
    const dir = actorHeading(id, t);
    return { pos: add(pos, scale(dir, BALL_LEAD)), carriedBy: id };
  }

  const lastEnd = steps.reduce((m, s) => Math.max(m, s.at + s.dur), 0);
  const hold = typeof data.hold === 'number' ? data.hold : DEFAULT_HOLD;
  const duration = lastEnd + hold;

  // --- 3. Fasi -------------------------------------------------------------
  // Un allenatore non spiega facendo partire il video: si ferma su un momento
  // e dice cosa guardare. Le fasi sono quei momenti, ricavati dai tempi degli
  // step: movimenti che partono quasi insieme (la conduzione e l'uscita del
  // difensore) sono un momento solo, non due.
  const phases = [];
  for (const s of [...steps].sort((a, b) => a.at - b.at)) {
    const corrente = phases[phases.length - 1];
    if (corrente && s.at - corrente.at <= PHASE_GAP) corrente.steps.push(s);
    else phases.push({ at: s.at, steps: [s] });
  }
  phases.forEach((p, i) => {
    p.index = i;
    p.until = i + 1 < phases.length ? phases[i + 1].at : duration;
    p.label = p.steps
      .map((s) => s.label || humanise(s.id))
      .filter(Boolean)
      .join(' · ');
  });

  /** Indice della fase in corso all'istante t. */
  function phaseAt(t) {
    let i = 0;
    for (let k = 0; k < phases.length; k++) if (t >= phases[k].at) i = k;
    return i;
  }

  /** Stato completo del campo all'istante t. */
  function sampleAt(time) {
    const t = clamp(time, 0, duration);
    const actorStates = [];
    for (const a of actors.values()) {
      actorStates.push({ id: a.id, role: a.role, label: a.label, pos: actorPosition(a.id, t) });
    }
    const traces = [];
    for (const s of steps) {
      if (!s.path || t <= s.at) continue;
      const role = s.actor ? actors.get(s.actor).role : actors.get(s.from)?.role;
      traces.push({
        kind: s.kind,
        role,
        path: s.path,
        progress: clamp((t - s.at) / s.dur, 0, 1),
        label: s.label || null,
      });
    }
    return { t, duration, actors: actorStates, ball: ballState(t), traces };
  }

  return {
    id: data.id,
    data,
    view: data.view || 'attacking-half',
    props: data.props || [],
    duration,
    steps,
    actorIds: [...actors.keys()],
    actorRole: (id) => actors.get(id)?.role,
    actorPosition,
    ballState,
    sampleAt,
    phases,
    phaseAt,
    /** Il fotogramma finale: lo schema completo, quello che va in anteprima. */
    finalState: () => sampleAt(duration),
  };
}

export { MOVING_KINDS, BALL_KINDS };
