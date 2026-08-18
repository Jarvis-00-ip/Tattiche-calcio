#!/usr/bin/env node
// Controllo geometrico delle scene.
//
// Serve a rispondere a una domanda sola: quello che si vede e' calcisticamente
// vero? Un passaggio che passa a mezzo metro dal difensore, un giocatore che
// corre a 14 m/s o un attaccante gia' oltre l'ultimo difensore quando parte il
// pallone sono errori che un allenatore vede subito e noi no.
//
//   node tools/verifica.mjs                 tutte le scene
//   node tools/verifica.mjs passante        una sola

import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { compileScene } from '../src/engine/scene.js';
import { PITCH } from '../src/engine/pitch.js';
import { dist, distToSegment, distToPath } from '../src/engine/geometry.js';

const SCENE_DIR = new URL('../content/scene/', import.meta.url);
const SAMPLE_STEP = 0.04; // s

const DEFAULTS = {
  minSpacing: 0.9, // m fra due giocatori
  maxPlayerSpeed: 8.5, // m/s, oltre e' sprint da centometrista
  maxBallSpeed: 26, // m/s, oltre e' un pallone irrealistico raso terra
  minClearance: 1.5, // m fra un passaggio e un difensore
  receptionTolerance: 0.6, // s di scarto ammesso fra pallone e ricevente
};

const problems = [];
const notes = [];

const fail = (scene, msg) => problems.push(`  ✘ ${scene}: ${msg}`);
const note = (scene, msg) => notes.push(`  · ${scene}: ${msg}`);

function checkBounds(scene, sceneId) {
  const halfW = PITCH.width / 2;
  for (let t = 0; t <= scene.duration; t += SAMPLE_STEP) {
    for (const a of scene.sampleAt(t).actors) {
      const [x, y] = a.pos;
      if (Math.abs(x) > halfW || y < -1 || y > PITCH.halfLength + 2) {
        fail(sceneId, `il giocatore ${a.id || a.label} esce dal campo a t=${t.toFixed(2)}s (${x.toFixed(1)}, ${y.toFixed(1)})`);
        return;
      }
    }
  }
}

function checkSpacing(scene, sceneId, limit) {
  let worst = { d: Infinity, t: 0, pair: '' };
  for (let t = 0; t <= scene.duration; t += SAMPLE_STEP) {
    const actors = scene.sampleAt(t).actors;
    for (let i = 0; i < actors.length; i++) {
      for (let j = i + 1; j < actors.length; j++) {
        const d = dist(actors[i].pos, actors[j].pos);
        if (d < worst.d) worst = { d, t, pair: `${actors[i].id}/${actors[j].id}` };
      }
    }
  }
  if (worst.d < limit) {
    fail(sceneId, `${worst.pair} si sovrappongono (${worst.d.toFixed(2)} m a t=${worst.t.toFixed(2)}s, minimo ${limit} m)`);
  } else {
    note(sceneId, `distanza minima fra giocatori ${worst.d.toFixed(2)} m (${worst.pair})`);
  }
}

function checkSpeeds(scene, sceneId, maxPlayer, maxBall) {
  const dt = SAMPLE_STEP;
  let maxSeen = { player: 0, id: '', t: 0 };
  let maxBallSeen = { v: 0, t: 0 };
  for (let t = dt; t <= scene.duration; t += dt) {
    const prev = scene.sampleAt(t - dt);
    const cur = scene.sampleAt(t);
    cur.actors.forEach((a, i) => {
      const v = dist(a.pos, prev.actors[i].pos) / dt;
      if (v > maxSeen.player) maxSeen = { player: v, id: a.id, t };
    });
    const vb = dist(cur.ball.pos, prev.ball.pos) / dt;
    if (vb > maxBallSeen.v) maxBallSeen = { v: vb, t };
  }
  if (maxSeen.player > maxPlayer) {
    fail(sceneId, `${maxSeen.id} arriva a ${maxSeen.player.toFixed(1)} m/s a t=${maxSeen.t.toFixed(2)}s (limite ${maxPlayer})`);
  } else {
    note(sceneId, `velocita' massima giocatore ${maxSeen.player.toFixed(1)} m/s (${maxSeen.id})`);
  }
  if (maxBallSeen.v > maxBall) {
    fail(sceneId, `il pallone viaggia a ${maxBallSeen.v.toFixed(1)} m/s a t=${maxBallSeen.t.toFixed(2)}s (limite ${maxBall})`);
  } else {
    note(sceneId, `velocita' massima pallone ${maxBallSeen.v.toFixed(1)} m/s`);
  }
}

/** Il cuore del controllo: distanza punto-retta fra difensori e passaggio. */
function checkPasses(scene, sceneId, cfg) {
  const defenders = scene.actorIds.filter((id) => scene.actorRole(id) === 'defender');
  for (const step of scene.steps) {
    if (step.kind !== 'pass' && step.kind !== 'shot') continue;
    const label = step.id || `step ${step.index}`;
    const limit = step.minClearance ?? cfg.minClearance;

    // 1. il passaggio deve passare lontano da ogni difensore
    let closest = { d: Infinity, id: '' };
    for (const id of defenders) {
      const at = scene.actorPosition(id, step.at);
      const d = step.path.via
        ? distToPath(at, step.path)
        : distToSegment(at, step.path.from, step.path.to);
      if (d < closest.d) closest = { d, id };
    }
    if (step.contested) {
      // Alcune figure mostrano apposta un passaggio che la difesa arriva a
      // coprire: li' la vicinanza al difensore e' il punto, non l'errore.
      note(sceneId, `${label}: passaggio contrastato per scelta, a ${closest.d.toFixed(2)} m da ${closest.id}`);
    } else if (closest.d < limit) {
      fail(sceneId, `${label}: il passaggio passa a ${closest.d.toFixed(2)} m dal difensore ${closest.id} (minimo ${limit} m)`);
    } else if (defenders.length) {
      note(sceneId, `${label}: passa a ${closest.d.toFixed(2)} m dal difensore piu' vicino (${closest.id})`);
    }

    const deepest = defenders
      .map((id) => ({ id, y: scene.actorPosition(id, step.at)[1] }))
      .sort((a, b) => a.y - b.y)[0];

    // 2. se il passaggio e' dichiarato "dietro la linea", deve esserlo davvero
    if (step.behindLine && deepest) {
      const arrival = step.path.to[1];
      if (arrival >= deepest.y) {
        fail(sceneId, `${label}: il pallone arriva a ${arrival.toFixed(1)} m dalla porta, davanti all'ultimo difensore (${deepest.y.toFixed(1)} m). Non e' un passante.`);
      } else {
        note(sceneId, `${label}: arrivo ${(deepest.y - arrival).toFixed(1)} m dietro l'ultimo difensore`);
      }
    }

    // 3. il ricevente non deve essere gia' oltre l'ultimo difensore
    if (step.checkOffside && step.receiverId && deepest) {
      const receiver = scene.actorPosition(step.receiverId, step.at);
      if (receiver[1] < deepest.y) {
        fail(sceneId, `${label}: ${step.receiverId} e' gia' oltre l'ultimo difensore quando parte il pallone (fuorigioco)`);
      } else {
        note(sceneId, `${label}: ${step.receiverId} parte ${(receiver[1] - deepest.y).toFixed(1)} m dietro l'ultimo difensore`);
      }
    }

    // 4. pallone e ricevente devono incontrarsi
    if (step.receiverId) {
      const arrivalTime = step.at + step.dur;
      const target = step.path.to;
      const onTarget = 3.0; // m: raggio entro cui si considera "sul pallone"
      const startDist = dist(scene.actorPosition(step.receiverId, step.at), target);
      const arrivalDist = dist(scene.actorPosition(step.receiverId, arrivalTime), target);

      if (startDist <= onTarget) {
        // il compagno e' gia' sul punto (passaggio ai piedi): basta che ci resti
        if (arrivalDist > onTarget) {
          fail(sceneId, `${label}: ${step.receiverId} si e' allontanato dal punto d'arrivo (${arrivalDist.toFixed(1)} m)`);
        } else {
          note(sceneId, `${label}: ${step.receiverId} riceve sui piedi`);
        }
      } else {
        // il compagno attacca lo spazio: deve arrivarci a tempo
        let best = { d: Infinity, t: arrivalTime };
        for (let t = step.at; t <= scene.duration; t += SAMPLE_STEP) {
          const d = dist(scene.actorPosition(step.receiverId, t), target);
          if (d < best.d) best = { d, t };
        }
        const gap = best.t - arrivalTime;
        if (best.d > onTarget) {
          fail(sceneId, `${label}: ${step.receiverId} non arriva mai sul pallone (resta a ${best.d.toFixed(1)} m)`);
        } else if (Math.abs(gap) > cfg.receptionTolerance) {
          fail(sceneId, `${label}: ${step.receiverId} arriva ${gap > 0 ? 'dopo' : 'prima'} del pallone di ${Math.abs(gap).toFixed(2)}s (tolleranza ${cfg.receptionTolerance}s)`);
        } else {
          note(sceneId, `${label}: incontro pallone/${step.receiverId} con ${gap >= 0 ? '+' : ''}${gap.toFixed(2)}s`);
        }
      }
    }
  }
}

async function loadScenes(filter) {
  const files = (await readdir(SCENE_DIR)).filter((f) => f.endsWith('.json'));
  const wanted = filter ? files.filter((f) => path.basename(f, '.json') === filter) : files;
  if (!wanted.length) throw new Error(`nessuna scena trovata${filter ? ` per "${filter}"` : ''}`);
  return Promise.all(
    wanted.map(async (f) => JSON.parse(await readFile(new URL(f, SCENE_DIR), 'utf8'))),
  );
}

const filter = process.argv[2];
const descriptors = await loadScenes(filter);

for (const data of descriptors) {
  const sceneId = data.id;
  const scene = compileScene(data);
  const cfg = { ...DEFAULTS, ...(data.checks || {}) };
  checkBounds(scene, sceneId);
  checkSpacing(scene, sceneId, cfg.minSpacing);
  checkSpeeds(scene, sceneId, cfg.maxPlayerSpeed, cfg.maxBallSpeed);
  checkPasses(scene, sceneId, cfg);
  note(sceneId, `durata ${scene.duration.toFixed(1)}s`);
}

console.log(`\nVerifica geometrica — ${descriptors.length} scena/e\n`);
console.log(notes.join('\n'));
if (problems.length) {
  console.log(`\n${problems.length} problema/i:\n`);
  console.log(problems.join('\n'));
  console.log('');
  process.exit(1);
}
console.log('\n  ✔ tutto coerente\n');
