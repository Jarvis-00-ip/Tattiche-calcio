// Il lettore: canvas, comandi, e le regole di comportamento decise per il
// telefono (una sola animazione in esecuzione, stop quando esce dallo schermo,
// rispetto del movimento ridotto).

import { compileScene } from './scene.js';
import { createView, viewAspect } from './pitch.js';
import { drawFrame } from './draw.js';

const SPEEDS = [0.5, 1, 1.5];

/** Registro globale: garantisce che suoni una sola animazione per volta. */
const running = new Set();
if (typeof window !== 'undefined') window.__animazioni = window.__animazioni || [];

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function el(tag, className, attrs = {}) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v);
  }
  return node;
}

const fmt = (s) => `${s.toFixed(1)}s`;

export class SceneAnimation {
  /**
   * @param {HTMLElement} container elemento che ospita l'animazione
   * @param {object} data descrittore di scena
   * @param {object} [options] { autoplay, controls, caption, loop }
   */
  constructor(container, data, options = {}) {
    this.options = { autoplay: false, controls: true, loop: true, caption: null, ...options };
    this.scene = compileScene(data);
    this.container = container;
    this.time = 0;
    this.speed = 1;
    this.playing = false;
    this.rafId = null;
    this.lastTs = 0;
    /** Se valorizzato, la riproduzione si ferma qui: e' la fine della fase. */
    this.stopAt = null;
    /** Finche' e' falso la pagina mostra lo schema completo, non una fase. */
    this.started = false;

    this.root = el('figure', 'scena');
    this.stage = el('div', 'scena__campo');
    this.canvas = el('canvas', 'scena__canvas');
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute(
      'aria-label',
      `${data.title || 'Esercitazione'} — schema animato`,
    );
    this.stage.style.aspectRatio = String(viewAspect(this.scene.view));
    this.stage.appendChild(this.canvas);

    this.overlay = el('button', 'scena__avvia', { type: 'button', 'aria-label': 'Avvia l’animazione' });
    this.overlay.innerHTML = '<span aria-hidden="true">▶</span>';
    this.overlay.addEventListener('click', () => this.togglePlay());
    this.stage.appendChild(this.overlay);

    this.root.appendChild(this.stage);
    if (this.options.controls) this.root.appendChild(this._buildControls());
    if (this.options.fasi !== false && this.scene.phases.length > 1) {
      this.root.appendChild(this._buildPhases());
    }
    container.appendChild(this.root);

    this.ctx = this.canvas.getContext('2d');
    this._observeSize();
    this._observeVisibility();

    this.reduced = prefersReducedMotion();
    if (this.reduced) {
      // Chi ha attivo il movimento ridotto vede subito lo schema completo;
      // se vuole, l'animazione parte comunque dal pulsante.
      this.time = this.scene.duration;
      this.render();
    } else if (this.options.autoplay) {
      this.play();
    } else {
      this.time = this.scene.duration;
      this.render();
    }

    if (typeof window !== 'undefined') window.__animazioni.push(this);
  }

  _buildControls() {
    const bar = el('div', 'scena__comandi');

    this.playBtn = el('button', 'scena__btn scena__btn--play', {
      type: 'button',
      'aria-label': 'Riproduci',
    });
    this.playBtn.textContent = '▶';
    this.playBtn.addEventListener('click', () => this.togglePlay());

    this.scrub = el('input', 'scena__scrub', {
      type: 'range',
      min: '0',
      max: '1000',
      value: '0',
      'aria-label': 'Punto dell’animazione',
    });
    this.scrub.addEventListener('input', () => {
      this.pause();
      this.seek((Number(this.scrub.value) / 1000) * this.scene.duration);
    });

    this.timeLabel = el('span', 'scena__tempo', { text: fmt(0) });

    this.speedBtn = el('button', 'scena__btn', { type: 'button', 'aria-label': 'Velocita' });
    this.speedBtn.textContent = '1×';
    this.speedBtn.addEventListener('click', () => {
      const next = SPEEDS[(SPEEDS.indexOf(this.speed) + 1) % SPEEDS.length];
      this.setSpeed(next);
    });

    this.fsBtn = el('button', 'scena__btn', { type: 'button', 'aria-label': 'Schermo intero' });
    this.fsBtn.textContent = '⛶';
    this.fsBtn.addEventListener('click', () => this.toggleFullscreen());

    bar.append(this.playBtn, this.scrub, this.timeLabel, this.speedBtn, this.fsBtn);
    return bar;
  }

  /**
   * Barra delle fasi. Un allenatore non spiega facendo partire il video: si
   * ferma su un movimento e dice cosa guardare. Qui si va avanti e indietro di
   * un movimento per volta, e il testo dice sempre a cosa serve.
   */
  _buildPhases() {
    const bar = el('div', 'scena__fasi');

    this.prevBtn = el('button', 'scena__btn', {
      type: 'button',
      'aria-label': 'Fase precedente',
    });
    this.prevBtn.textContent = '‹';
    this.prevBtn.addEventListener('click', () => this.goToPhase(this.phaseIndex() - 1));
    // dal fotogramma finale il primo tocco riparte dall'inizio, non dalla fine

    this.nextBtn = el('button', 'scena__btn', {
      type: 'button',
      'aria-label': 'Fase successiva',
    });
    this.nextBtn.textContent = '›';
    this.nextBtn.addEventListener('click', () =>
      this.goToPhase(this.started ? this.phaseIndex() + 1 : 0),
    );

    this.phaseText = el('p', 'scena__fase');
    this.phaseText.setAttribute('aria-live', 'polite');
    this.phaseCount = el('span', 'scena__fase__n');
    this.phaseLabel = el('span', 'scena__fase__testo');
    this.phaseText.append(this.phaseCount, this.phaseLabel);

    bar.append(this.prevBtn, this.phaseText, this.nextBtn);
    return bar;
  }

  /**
   * Primo tocco: da qui in poi comanda l'utente. Il pulsante grande sul campo
   * sparisce, altrimenti fra una fase e l'altra coprirebbe proprio lo schema
   * che si sta guardando.
   */
  _markStarted() {
    this.started = true;
    this.root.dataset.started = 'true';
  }

  /** Fase mostrata adesso: sul confine si tiene quella appena conclusa. */
  phaseIndex() {
    return this.scene.phaseAt(Math.max(0, this.time - 1e-3));
  }

  /** Riproduce una sola fase e si ferma alla fine. */
  goToPhase(i) {
    const fasi = this.scene.phases;
    this._markStarted();
    const n = Math.max(0, Math.min(i, fasi.length - 1));
    const fase = fasi[n];
    if (this.reduced) {
      // niente movimento: si salta al fotogramma di fine fase
      this.pause();
      this.seek(fase.until - 1e-3);
      return;
    }
    this.pause();
    this.time = fase.at;
    this.stopAt = fase.until;
    this.play({ mantieniFermata: true });
  }

  _updatePhase() {
    if (!this.phaseText) return;
    const fasi = this.scene.phases;
    if (!this.started) {
      // stato di partenza: sul campo c'e' lo schema completo, non una fase
      this.phaseCount.textContent = 'Schema completo';
      this.phaseLabel.textContent = `${fasi.length} fasi — guardale una per volta`;
      this.prevBtn.disabled = true;
      this.nextBtn.disabled = false;
      return;
    }
    const n = this.phaseIndex();
    this.phaseCount.textContent = `Fase ${n + 1} di ${fasi.length}`;
    this.phaseLabel.textContent = fasi[n].label;
    this.prevBtn.disabled = n === 0 && this.time <= fasi[0].at + 1e-3;
    this.nextBtn.disabled = n === fasi.length - 1;
  }

  _observeSize() {
    const resize = () => {
      const rect = this.stage.getBoundingClientRect();
      if (!rect.width) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(rect.width * dpr);
      this.canvas.height = Math.round(rect.height * dpr);
      this.canvas.style.width = `${rect.width}px`;
      this.canvas.style.height = `${rect.height}px`;
      this.view = createView(this.scene.view, this.canvas.width, this.canvas.height);
      this.render();
    };
    this._resize = resize;
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(resize);
      this.resizeObserver.observe(this.stage);
    } else {
      window.addEventListener('resize', resize);
    }
    resize();
  }

  _observeVisibility() {
    if (typeof IntersectionObserver === 'undefined') return;
    this.visObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting && this.playing) this.pause();
        }
      },
      { threshold: 0.25 },
    );
    this.visObserver.observe(this.root);
  }

  setSpeed(speed) {
    this.speed = speed;
    if (this.speedBtn) this.speedBtn.textContent = `${speed}×`;
  }

  togglePlay() {
    if (this.playing) this.pause();
    else this.play(); // il pulsante grande fa sempre l'azione intera
  }

  play({ mantieniFermata = false } = {}) {
    // una sola animazione per volta: le altre si fermano
    for (const other of running) if (other !== this) other.pause();
    this._markStarted();
    if (!mantieniFermata) this.stopAt = null;
    if (this.time >= this.scene.duration - 1e-3) this.time = 0;
    this.playing = true;
    running.add(this);
    this.lastTs = 0;
    this.root.dataset.playing = 'true';
    if (this.playBtn) {
      this.playBtn.textContent = '❚❚';
      this.playBtn.setAttribute('aria-label', 'Pausa');
    }
    const tick = (ts) => {
      if (!this.playing) return;
      if (!this.lastTs) this.lastTs = ts;
      const dt = Math.min((ts - this.lastTs) / 1000, 0.1) * this.speed;
      this.lastTs = ts;
      this.time += dt;
      if (this.stopAt !== null && this.time >= this.stopAt) {
        this.time = this.stopAt;
        this.render();
        this.pause();
        return;
      }
      if (this.time >= this.scene.duration) {
        this.time = this.scene.duration;
        this.render();
        this.pause();
        return;
      }
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  pause() {
    this.playing = false;
    running.delete(this);
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    delete this.root.dataset.playing;
    if (this.playBtn) {
      this.playBtn.textContent = '▶';
      this.playBtn.setAttribute('aria-label', 'Riproduci');
    }
  }

  restart() {
    this.seek(0);
    this.play();
  }

  seek(t) {
    this._markStarted();
    this.time = Math.max(0, Math.min(t, this.scene.duration));
    this.render();
  }

  /** Disegna un istante preciso senza toccare la riproduzione (usato in export). */
  renderAt(t) {
    this.time = t;
    this.render();
  }

  render() {
    if (!this.view) return;
    const state = this.scene.sampleAt(this.time);
    drawFrame(this.ctx, this.view, state, {
      props: this.scene.props,
      caption: this.options.caption,
    });
    if (this.scrub) this.scrub.value = String(Math.round((this.time / this.scene.duration) * 1000));
    if (this.timeLabel) this.timeLabel.textContent = fmt(this.time);
    this._updatePhase();
  }

  async toggleFullscreen() {
    const target = this.root;
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else if (target.requestFullscreen) {
      await target.requestFullscreen();
      if (screen.orientation && screen.orientation.lock) {
        // il campo e' orizzontale: se il telefono lo consente, si gira
        screen.orientation.lock('landscape').catch(() => {});
      }
    }
    setTimeout(() => this._resize(), 60);
  }

  destroy() {
    this.pause();
    this.resizeObserver?.disconnect();
    this.visObserver?.disconnect();
    this.root.remove();
  }
}

/** Scorciatoia: monta un'animazione dentro un contenitore. */
export function mount(container, data, options) {
  return new SceneAnimation(container, data, options);
}
