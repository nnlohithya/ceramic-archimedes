(() => {
  "use strict";

  // =========================================================================
  // 1. CONSTANTS & CONFIGURATION
  // =========================================================================
  const WORLD_WIDTH = 1280;
  const WORLD_HEIGHT = 720;
  const FIXED_DT = 1 / 120;
  const MAX_FRAME_DT = 0.05;

  const PHYSICS = {
    gravity: 1420,
    moveAccel: 2600,
    airAccel: 1700,
    maxSpeedX: 330,
    groundFriction: 2200,
    airDrag: 380,
    jumpVelocity: -575,
    jumpCutMultiplier: 0.52,
    coyoteDuration: 0.12,
    jumpBufferDuration: 0.13,
    swimAccelX: 1450,
    swimThrustY: 1650,
    diveAccelY: 1350,
    buoyancyMultiplier: 2350, // Upward Archimedes force scaled by submersion ratio
    fluidDragX: 4.8,
    fluidDragY: 5.4,
    maxFluidSpeedY: 460,
    beadSpeed: 760,
    beadGravity: 980,
    beadCooldown: 0.24,
    pulseCooldown: 0.55,
  };

  // =========================================================================
  // 2. DOM REFERENCES
  // =========================================================================
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const canvasMount = document.getElementById("canvas-mount");

  const ui = {
    chamberLabel: document.getElementById("chamber-label"),
    hudDelivery: document.getElementById("hud-delivery"),
    hudTime: document.getElementById("hud-time"),
    hudPump: document.getElementById("hud-pump"),
    hudThermal: document.getElementById("hud-thermal"),
    hudSeals: document.getElementById("hud-seals"),
    hudScore: document.getElementById("hud-score"),
    btnMenuHome: document.getElementById("btn-menu-home"),
    btnChamber: document.getElementById("btn-chamber"),
    btnDebug: document.getElementById("btn-debug"),
    btnAudio: document.getElementById("btn-audio"),
    btnBgm: document.getElementById("btn-bgm"),
    btnReset: document.getElementById("btn-reset"),
    btnPause: document.getElementById("btn-pause"),
    btnPlay: document.getElementById("btn-play"),
    btnOpenLevels: document.getElementById("btn-open-levels"),
    btnOpenInstructions: document.getElementById("btn-open-instructions"),
    btnMenuSound: document.getElementById("btn-menu-sound"),
    labelMenuSound: document.getElementById("label-menu-sound"),
    btnMenuBgm: document.getElementById("btn-menu-bgm"),
    labelMenuBgm: document.getElementById("label-menu-bgm"),
    iconSoundOn: document.getElementById("icon-sound-on"),
    iconSoundOff: document.getElementById("icon-sound-off"),
    btnMenuRestart: document.getElementById("btn-menu-restart"),
    menuSelectedPill: document.getElementById("menu-selected-pill"),
    btnTitleDebug: document.getElementById("btn-title-debug"),
    btnLevelsBack: document.getElementById("btn-levels-back"),
    btnLevelsPlay: document.getElementById("btn-levels-play"),
    btnInstructionsBack: document.getElementById("btn-instructions-back"),
    btnInstructionsPlay: document.getElementById("btn-instructions-play"),
    btnResume: document.getElementById("btn-resume"),
    btnPauseLevels: document.getElementById("btn-pause-levels"),
    btnPauseInstructions: document.getElementById("btn-pause-instructions"),
    btnPauseSound: document.getElementById("btn-pause-sound"),
    btnPauseReset: document.getElementById("btn-pause-reset"),
    btnPauseMenu: document.getElementById("btn-pause-menu"),
    btnNext: document.getElementById("btn-next"),
    btnReplay: document.getElementById("btn-replay"),
    btnCompleteMenu: document.getElementById("btn-complete-menu"),
    overlayTitle: document.getElementById("overlay-title"),
    overlayPause: document.getElementById("overlay-pause"),
    overlayComplete: document.getElementById("overlay-complete"),
    overlayFailed: document.getElementById("overlay-failed"),
    failedSummary: document.getElementById("failed-summary"),
    failStatDelivered: document.getElementById("fail-stat-delivered"),
    failStatThermal: document.getElementById("fail-stat-thermal"),
    failStatTime: document.getElementById("fail-stat-time"),
    btnFailRetry: document.getElementById("btn-fail-retry"),
    btnFailMenu: document.getElementById("btn-fail-menu"),
    completeSummary: document.getElementById("complete-summary"),
    statTime: document.getElementById("stat-time"),
    statSeals: document.getElementById("stat-seals"),
    statScore: document.getElementById("stat-score"),
    statusState: document.getElementById("status-state"),
    statusCoords: document.getElementById("status-coords"),
    statusFps: document.getElementById("status-fps"),
  };

  // =========================================================================
  // 3. PROCEDURAL WEB AUDIO (No external assets)
  // =========================================================================
  class KilnAudio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.bgmEnabled = true;
      this.bgmOsc = null;
      this.bgmGain = null;
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => { });
      }
      if (this.bgmEnabled && !this.bgmOsc) {
        this.startBGM();
      }
    }

    startBGM() {
      if (!this.bgmEnabled || !this.ctx || this.bgmOsc) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(110, this.ctx.currentTime);
      gain.gain.setValueAtTime(0.018, this.ctx.currentTime);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      this.bgmOsc = osc;
      this.bgmGain = gain;
    }

    stopBGM() {
      if (this.bgmOsc) {
        try {
          this.bgmOsc.stop();
          this.bgmOsc.disconnect();
        } catch (_) { }
        this.bgmOsc = null;
        this.bgmGain = null;
      }
    }

    toggleBGM() {
      this.bgmEnabled = !this.bgmEnabled;
      if (this.bgmEnabled) {
        this.unlock();
        this.startBGM();
      } else {
        this.stopBGM();
      }
      return this.bgmEnabled;
    }

    toggle() {
      this.enabled = !this.enabled;
      return this.enabled;
    }

    playTone({ freq = 440, endFreq = null, duration = 0.16, type = "sine", gain = 0.08, delay = 0 }) {
      if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(gain, now + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(env);
      env.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    jump() {
      this.playTone({ freq: 190, endFreq: 370, duration: 0.12, type: "triangle", gain: 0.07 });
    }

    land(intensity = 0.5) {
      const vol = clamp(intensity, 0.15, 1) * 0.075;
      this.playTone({ freq: 130, endFreq: 68, duration: 0.09, type: "sine", gain: vol });
    }

    splash(intensity = 0.6) {
      if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      const dur = 0.18 + clamp(intensity, 0, 1) * 0.18;
      const bufferSize = Math.floor(this.ctx.sampleRate * dur);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.36));
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(520 + intensity * 620, now);
      filter.frequency.exponentialRampToValueAtTime(240, now + dur);
      filter.Q.value = 1.4;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.06 + intensity * 0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      noise.start(now);

      this.playTone({ freq: 310 + intensity * 90, endFreq: 540, duration: 0.11, type: "sine", gain: 0.045 * intensity });
    }

    beadThrow() {
      this.playTone({ freq: 420, endFreq: 210, duration: 0.09, type: "sine", gain: 0.055 });
      this.playTone({ freq: 680, endFreq: 910, duration: 0.07, type: "triangle", gain: 0.025 });
    }

    sealCollect(count) {
      const base = 523.25 * Math.pow(1.12246, Math.min(count, 6));
      this.playTone({ freq: base, duration: 0.28, type: "sine", gain: 0.08 });
      this.playTone({ freq: base * 1.5, duration: 0.32, type: "triangle", gain: 0.045, delay: 0.05 });
    }

    kilnPulse() {
      this.playTone({ freq: 180, endFreq: 96, duration: 0.24, type: "triangle", gain: 0.08 });
      this.playTone({ freq: 360, endFreq: 520, duration: 0.22, type: "sine", gain: 0.05 });
    }

    complete() {
      const notes = [392.0, 493.88, 587.33, 783.99];
      notes.forEach((f, idx) => {
        this.playTone({ freq: f, duration: 0.45, type: "sine", gain: 0.075, delay: idx * 0.08 });
      });
    }

    bump() {
      this.playTone({ freq: 145, endFreq: 75, duration: 0.14, type: "sawtooth", gain: 0.04 });
    }

    uiClick() {
      this.playTone({ freq: 520, endFreq: 680, duration: 0.055, type: "triangle", gain: 0.045 });
    }

    startChime() {
      this.playTone({ freq: 392.0, duration: 0.24, type: "sine", gain: 0.065 });
      this.playTone({ freq: 587.33, duration: 0.30, type: "triangle", gain: 0.045, delay: 0.06 });
    }

    gearTick(speedRatio = 1) {
      this.playTone({ freq: 220 + speedRatio * 90, endFreq: 140, duration: 0.035, type: "triangle", gain: 0.025 });
    }
  }

  const audio = new KilnAudio();

  // =========================================================================
  // 4. MATH UTILITIES
  // =========================================================================
  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function seededRandom(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function roundRectPath(c, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.lineTo(x + w - rad, y);
    c.quadraticCurveTo(x + w, y, x + w, y + rad);
    c.lineTo(x + w, y + h - rad);
    c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    c.lineTo(x + rad, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - rad);
    c.lineTo(x, y + rad);
    c.quadraticCurveTo(x, y, x + rad, y);
    c.closePath();
  }

  // =========================================================================
  // 5. INPUT MANAGER (Keyboard + Mouse)
  // =========================================================================
  class InputManager {
    constructor(targetCanvas) {
      this.canvas = targetCanvas;
      this.keys = new Set();
      this.justPressed = new Set();
      this.justReleased = new Set();

      this.mouse = {
        worldX: WORLD_WIDTH * 0.56,
        worldY: WORLD_HEIGHT * 0.5,
        inside: false,
        leftDown: false,
        leftPressed: false,
        rightDown: false,
        rightPressed: false,
        wheelDelta: 0,
      };

      this._bindEvents();
    }

    _toWorld(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      this.mouse.worldX = clamp(((clientX - rect.left) / rect.width) * WORLD_WIDTH, 0, WORLD_WIDTH);
      this.mouse.worldY = clamp(((clientY - rect.top) / rect.height) * WORLD_HEIGHT, 0, WORLD_HEIGHT);
    }

    _bindEvents() {
      const preventKeys = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab", "F3"]);

      window.addEventListener("keydown", (e) => {
        audio.unlock();
        if (preventKeys.has(e.code)) {
          e.preventDefault();
        }
        if (!this.keys.has(e.code)) {
          this.justPressed.add(e.code);
        }
        this.keys.add(e.code);
      });

      window.addEventListener("keyup", (e) => {
        this.keys.delete(e.code);
        this.justReleased.add(e.code);
      });

      window.addEventListener("blur", () => {
        this.keys.clear();
        this.mouse.leftDown = false;
        this.mouse.rightDown = false;
      });

      this.canvas.addEventListener("pointermove", (e) => {
        this.mouse.inside = true;
        this._toWorld(e.clientX, e.clientY);
      });

      this.canvas.addEventListener("pointerenter", (e) => {
        this.mouse.inside = true;
        this._toWorld(e.clientX, e.clientY);
      });

      this.canvas.addEventListener("pointerleave", () => {
        this.mouse.inside = false;
        this.mouse.leftDown = false;
        this.mouse.rightDown = false;
      });

      this.canvas.addEventListener("pointerdown", (e) => {
        audio.unlock();
        this.canvas.focus({ preventScroll: true });
        this.mouse.inside = true;
        this._toWorld(e.clientX, e.clientY);
        if (e.button === 0) {
          this.mouse.leftDown = true;
          this.mouse.leftPressed = true;
        } else if (e.button === 2) {
          this.mouse.rightDown = true;
          this.mouse.rightPressed = true;
        }
      });

      window.addEventListener("pointerup", (e) => {
        if (e.button === 0) this.mouse.leftDown = false;
        if (e.button === 2) this.mouse.rightDown = false;
      });

      this.canvas.addEventListener("contextmenu", (e) => {
        e.preventDefault();
      });

      this.canvas.addEventListener(
        "wheel",
        (e) => {
          if (state.mode !== "playing") return;
          e.preventDefault();
          this._toWorld(e.clientX, e.clientY);
          this.mouse.wheelDelta += clamp(e.deltaY, -120, 120);
        },
        { passive: false }
      );
    }

    isDown(...codes) {
      return codes.some((c) => this.keys.has(c));
    }

    wasPressed(...codes) {
      return codes.some((c) => this.justPressed.has(c));
    }

    wasReleased(...codes) {
      return codes.some((c) => this.justReleased.has(c));
    }

    endFrame() {
      this.justPressed.clear();
      this.justReleased.clear();
      this.mouse.leftPressed = false;
      this.mouse.rightPressed = false;
      this.mouse.wheelDelta = 0;
    }
  }

  // =========================================================================
  // 6. LEVEL DEFINITIONS (Two Pottery Kiln Chambers)
  // =========================================================================
  function createLevelDefinitions() {
    return [
      {
        id: 1,
        roman: "I",
        name: "The First Kiln",
        subtitle: "Chamber I · The First Kiln",
        baseTemp: 998,
        coneLabel: "CONE 06",
        timeLimit: 120,
        thermalCracksEnabled: false,
        spotlightEnabled: false,
        spawn: { x: 96, y: 468 },
        glazePalette: {
          surfaceBright: "#9cf2f7",
          surfaceMid: "#3eb1be",
          bodyTop: "rgba(56, 168, 180, 0.80)",
          bodyMid: "rgba(27, 108, 122, 0.88)",
          bodyDeep: "rgba(13, 52, 62, 0.96)",
          droplet: "#7ce9f2",
          glow: "rgba(70, 182, 194, 0.32)",
        },
        vat: {
          x: 190,
          y: 520,
          w: 460,
          h: 158,
          baseSurfaceY: 536,
          maxRise: 42,
          density: 1.0,
          numCols: 38,
        },
        upperCistern: {
          x: 936,
          y: 206,
          w: 176,
          h: 90,
          fill: 0,
          deliveredParcels: 0,
          requiredParcels: 12,
        },
        screwPumps: [
          {
            id: "pump1",
            label: "SCREW-PUMP I",
            x1: 584,
            y1: 548,
            x2: 734,
            y2: 416,
            active: false,
            spin: 0,
            rate: 0.38,
            needsTransfer: false,
          },
          {
            id: "pump2",
            label: "SCREW-PUMP II",
            x1: 778,
            y1: 416,
            x2: 944,
            y2: 248,
            active: false,
            spin: 0,
            rate: 0.38,
            needsTransfer: true,
          },
        ],
        goal: {
          x: 1138,
          y: 178,
          w: 94,
          h: 118,
        },
        updrafts: [],
        hazards: [],
        platforms: [
          // Chamber floor & clay walls
          { x: 0, y: 678, w: 1280, h: 42, type: "clay_wall" },
          { x: 0, y: 0, w: 36, h: 678, type: "clay_wall" },
          { x: 1244, y: 0, w: 36, h: 678, type: "clay_wall" },
          // Left clay-wall entry deck
          { x: 36, y: 540, w: 154, h: 138, type: "clay_wall" },
          // Right clay-wall support column under upper cistern & exit
          { x: 650, y: 540, w: 594, h: 138, type: "clay_wall" },
          // Vat coping rims
          { x: 174, y: 518, w: 28, h: 20, type: "rim" },
          { x: 636, y: 518, w: 28, h: 20, type: "rim" },
          // Beginner-friendly ascending stone platforms
          { x: 74, y: 446, w: 146, h: 24, type: "stone" },
          { x: 268, y: 382, w: 164, h: 24, type: "stone" },
          { x: 486, y: 446, w: 166, h: 24, type: "stone" },
          // Mid transfer-basin stone ledge (connects Screw-Pump I -> II)
          { x: 694, y: 416, w: 140, h: 24, type: "stone" },
          // Upper stone platform supporting Upper Cistern & Exit Arch
          { x: 896, y: 296, w: 348, h: 26, type: "stone" },
        ],
        bobbers: [
          { x: 290, y: 536, w: 62, h: 42, density: 0.48, kind: "jar" },
          { x: 442, y: 534, w: 86, h: 36, density: 0.42, kind: "raft" },
        ],
        seals: [
          { id: "s1", x: 146, y: 396, r: 16, collected: false },
          { id: "s2", x: 350, y: 332, r: 16, collected: false },
          { id: "s3", x: 568, y: 396, r: 16, collected: false },
          { id: "s4", x: 764, y: 364, r: 16, collected: false },
        ],
        spyHoles: [
          { x: 230, y: 205, r: 34 },
          { x: 640, y: 150, r: 42 },
          { x: 1030, y: 145, r: 32 },
        ],
        shelfProps: [
          { x: 52, y: 332, items: ["amphora", "bowl", "vase"] },
          { x: 690, y: 236, items: ["saggar", "teapot", "vase"] },
        ],
        lanterns: [
          { x: 360, y: 0, ropeLen: 148 },
          { x: 860, y: 0, ropeLen: 132 },
        ],
        seed: 101,
      },
      {
        id: 2,
        roman: "II",
        name: "The Cracked Chamber",
        subtitle: "Chamber II · The Cracked Chamber",
        baseTemp: 1042,
        coneLabel: "CONE 04",
        timeLimit: 150,
        thermalCracksEnabled: true,
        spotlightEnabled: true,
        spotlight: {
          x: 640,
          y: 66,
          angle: Math.PI * 0.5,
          speed: 0.52,
          spread: 0.42,
          range: 1050,
        },
        spawn: { x: 88, y: 468 },
        glazePalette: {
          surfaceBright: "#a9d4ff",
          surfaceMid: "#3e83d4",
          bodyTop: "rgba(48, 118, 206, 0.82)",
          bodyMid: "rgba(25, 68, 146, 0.90)",
          bodyDeep: "rgba(12, 30, 74, 0.97)",
          droplet: "#8ec5ff",
          glow: "rgba(86, 152, 236, 0.32)",
        },
        vat: {
          x: 190,
          y: 540,
          w: 480,
          h: 138,
          baseSurfaceY: 556,
          maxRise: 44,
          density: 1.05,
          numCols: 40,
        },
        upperCistern: {
          x: 960,
          y: 196,
          w: 176,
          h: 90,
          fill: 0,
          deliveredParcels: 0,
          requiredParcels: 15,
        },
        screwPumps: [
          {
            id: "pump1",
            label: "SCREW-PUMP I",
            x1: 604,
            y1: 564,
            x2: 758,
            y2: 418,
            active: false,
            spin: 0,
            rate: 0.36,
            needsTransfer: false,
          },
          {
            id: "pump2",
            label: "SCREW-PUMP II",
            x1: 804,
            y1: 418,
            x2: 966,
            y2: 236,
            active: false,
            spin: 0,
            rate: 0.36,
            needsTransfer: true,
          },
        ],
        thermalCracks: [
          {
            pattern: "linear",
            speed: 0.48,
            warnDuration: 1.6,
            activeDuration: 3.0,
            dormantDuration: 2.2,
            pts: [
              { x: 52, y: 120 },
              { x: 94, y: 162 },
              { x: 78, y: 214 },
              { x: 122, y: 256 },
            ],
          },
          {
            pattern: "pingpong",
            speed: 0.72,
            warnDuration: 1.6,
            activeDuration: 3.2,
            dormantDuration: 2.0,
            pts: [
              { x: 310, y: 74 },
              { x: 348, y: 118 },
              { x: 332, y: 164 },
              { x: 374, y: 204 },
            ],
          },
          {
            pattern: "pulse_sweep",
            speed: 0.92,
            warnDuration: 1.8,
            activeDuration: 2.8,
            dormantDuration: 2.4,
            pts: [
              { x: 780, y: 552 },
              { x: 828, y: 588 },
              { x: 814, y: 632 },
              { x: 866, y: 668 },
            ],
          },
          {
            pattern: "pingpong",
            speed: 0.58,
            warnDuration: 1.6,
            activeDuration: 3.0,
            dormantDuration: 2.2,
            pts: [
              { x: 1080, y: 492 },
              { x: 1126, y: 536 },
              { x: 1108, y: 588 },
              { x: 1158, y: 634 },
            ],
          },
        ],
        goal: {
          x: 1146,
          y: 168,
          w: 94,
          h: 118,
        },
        updrafts: [
          { x: 380, y: 220, w: 84, h: 240, strength: 1520 },
        ],
        hazards: [
          { x: 696, y: 660, w: 120, h: 18, type: "ember_grate" },
          { x: 940, y: 660, w: 140, h: 18, type: "ember_grate" },
        ],
        platforms: [
          { x: 0, y: 678, w: 1280, h: 42, type: "clay_wall" },
          { x: 0, y: 0, w: 36, h: 678, type: "clay_wall" },
          { x: 1244, y: 0, w: 36, h: 678, type: "clay_wall" },
          { x: 36, y: 540, w: 154, h: 138, type: "clay_wall" },
          { x: 670, y: 540, w: 574, h: 138, type: "clay_wall" },
          { x: 174, y: 538, w: 28, h: 20, type: "rim" },
          { x: 656, y: 538, w: 28, h: 20, type: "rim" },
          // Multi-elevation platforms
          { x: 74, y: 446, w: 138, h: 22, type: "stone" },
          { x: 254, y: 368, w: 146, h: 18, type: "shelf", oneWay: true },
          { x: 486, y: 432, w: 152, h: 22, type: "stone" },
          { x: 492, y: 274, w: 156, h: 18, type: "brass", oneWay: true },
          { x: 716, y: 418, w: 136, h: 24, type: "stone" },
          { x: 916, y: 286, w: 328, h: 26, type: "stone" },
        ],
        bobbers: [
          { x: 284, y: 556, w: 62, h: 42, density: 0.46, kind: "jar" },
          { x: 448, y: 554, w: 88, h: 36, density: 0.40, kind: "raft" },
        ],
        seals: [
          { id: "c1", x: 142, y: 396, r: 16, collected: false },
          { id: "c2", x: 326, y: 318, r: 16, collected: false },
          { id: "c3", x: 570, y: 224, r: 16, collected: false },
          { id: "c4", x: 784, y: 366, r: 16, collected: false },
        ],
        spyHoles: [
          { x: 205, y: 175, r: 34 },
          { x: 636, y: 122, r: 46 },
          { x: 1045, y: 150, r: 34 },
        ],
        shelfProps: [
          { x: 48, y: 332, items: ["vase", "teapot", "bowl"] },
          { x: 710, y: 224, items: ["amphora", "saggar", "vase"] },
        ],
        lanterns: [
          { x: 268, y: 0, ropeLen: 122 },
          { x: 964, y: 0, ropeLen: 126 },
        ],
        seed: 202,
      },
      {
        id: 3,
        roman: "III",
        name: "The Final Cistern",
        subtitle: "Chamber III · The Final Cistern",
        baseTemp: 1095,
        coneLabel: "CONE 02",
        timeLimit: 180,
        thermalCracksEnabled: true,
        spotlightEnabled: true,
        spotlight: {
          x: 640,
          y: 66,
          angle: Math.PI * 0.5,
          speed: 0.52,
          spread: 0.42,
          range: 1050,
        },
        spawn: { x: 84, y: 468 },
        glazePalette: {
          surfaceBright: "#9efbe0",
          surfaceMid: "#34c49e",
          bodyTop: "rgba(44, 178, 146, 0.82)",
          bodyMid: "rgba(18, 108, 92, 0.90)",
          bodyDeep: "rgba(9, 48, 44, 0.97)",
          droplet: "#82f5d4",
          glow: "rgba(64, 212, 172, 0.34)",
        },
        vat: {
          x: 186,
          y: 540,
          w: 480,
          h: 138,
          baseSurfaceY: 556,
          maxRise: 46,
          density: 1.08,
          numCols: 42,
        },
        upperCistern: {
          x: 964,
          y: 174,
          w: 180,
          h: 92,
          fill: 0,
          deliveredParcels: 0,
          requiredParcels: 18,
        },
        screwPumps: [
          {
            id: "pump1",
            label: "SCREW-PUMP I",
            x1: 540,
            y1: 564,
            x2: 660,
            y2: 432,
            active: false,
            spin: 0,
            rate: 0.36,
            needsTransfer: false,
          },
          {
            id: "pump2",
            label: "SCREW-PUMP II",
            x1: 696,
            y1: 432,
            x2: 816,
            y2: 320,
            active: false,
            spin: 0,
            rate: 0.36,
            needsTransfer: true,
          },
          {
            id: "pump3",
            label: "SCREW-PUMP III",
            x1: 852,
            y1: 320,
            x2: 968,
            y2: 214,
            active: false,
            spin: 0,
            rate: 0.36,
            needsTransfer: true,
          },
        ],
        thermalCracks: [
          {
            pattern: "pingpong",
            speed: 0.68,
            warnDuration: 1.6,
            activeDuration: 3.0,
            dormantDuration: 2.2,
            pts: [
              { x: 56, y: 120 },
              { x: 102, y: 164 },
              { x: 86, y: 218 },
              { x: 134, y: 262 },
            ],
          },
          {
            pattern: "pulse_sweep",
            speed: 0.85,
            warnDuration: 1.7,
            activeDuration: 2.8,
            dormantDuration: 2.3,
            pts: [
              { x: 774, y: 548 },
              { x: 822, y: 586 },
              { x: 806, y: 632 },
              { x: 858, y: 668 },
            ],
          },
          {
            pattern: "linear",
            speed: 0.56,
            warnDuration: 1.6,
            activeDuration: 3.1,
            dormantDuration: 2.1,
            pts: [
              { x: 1086, y: 472 },
              { x: 1134, y: 520 },
              { x: 1114, y: 576 },
              { x: 1166, y: 626 },
            ],
          },
          {
            pattern: "pingpong",
            speed: 0.78,
            warnDuration: 1.7,
            activeDuration: 2.9,
            dormantDuration: 2.2,
            pts: [
              { x: 750, y: 230 },
              { x: 808, y: 266 },
              { x: 788, y: 318 },
              { x: 846, y: 356 },
            ],
          },
        ],
        goal: {
          x: 1152,
          y: 146,
          w: 92,
          h: 118,
        },
        updrafts: [
          { x: 374, y: 204, w: 86, h: 256, strength: 1560 },
        ],
        hazards: [
          { x: 696, y: 660, w: 120, h: 18, type: "ember_grate" },
          { x: 944, y: 660, w: 140, h: 18, type: "ember_grate" },
        ],
        platforms: [
          { x: 0, y: 678, w: 1280, h: 42, type: "clay_wall" },
          { x: 0, y: 0, w: 36, h: 678, type: "clay_wall" },
          { x: 1244, y: 0, w: 36, h: 678, type: "clay_wall" },
          { x: 36, y: 540, w: 150, h: 138, type: "clay_wall" },
          { x: 666, y: 540, w: 578, h: 138, type: "clay_wall" },
          { x: 170, y: 538, w: 28, h: 20, type: "rim" },
          { x: 652, y: 538, w: 28, h: 20, type: "rim" },
          { x: 72, y: 446, w: 136, h: 22, type: "stone" },
          { x: 248, y: 362, w: 148, h: 18, type: "shelf", oneWay: true },
          { x: 484, y: 426, w: 152, h: 22, type: "stone" },
          { x: 488, y: 256, w: 156, h: 18, type: "brass", oneWay: true },
          { x: 712, y: 404, w: 136, h: 24, type: "stone" },
          { x: 920, y: 264, w: 324, h: 26, type: "stone" },
        ],
        bobbers: [
          { x: 280, y: 556, w: 62, h: 42, density: 0.45, kind: "jar" },
          { x: 444, y: 554, w: 88, h: 36, density: 0.39, kind: "raft" },
        ],
        seals: [
          { id: "f1", x: 140, y: 396, r: 16, collected: false },
          { id: "f2", x: 322, y: 312, r: 16, collected: false },
          { id: "f3", x: 566, y: 206, r: 16, collected: false },
          { id: "f4", x: 780, y: 352, r: 16, collected: false },
        ],
        spyHoles: [
          { x: 195, y: 165, r: 36 },
          { x: 495, y: 120, r: 34 },
          { x: 640, y: 112, r: 46 },
          { x: 1055, y: 135, r: 36 },
        ],
        shelfProps: [
          { x: 48, y: 332, items: ["amphora", "teapot", "vase"] },
          { x: 706, y: 204, items: ["saggar", "amphora", "bowl"] },
        ],
        lanterns: [
          { x: 240, y: 0, ropeLen: 118 },
          { x: 560, y: 0, ropeLen: 102 },
          { x: 960, y: 0, ropeLen: 120 },
        ],
        seed: 303,
      },
    ];
  }

  // =========================================================================
  // 7. COLLISION SYSTEM
  // =========================================================================
  const Collisions = {
    aabbOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
      return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
    },

    circleAabbOverlap(cx, cy, r, rect) {
      const closestX = clamp(cx, rect.x, rect.x + rect.w);
      const closestY = clamp(cy, rect.y, rect.y + rect.h);
      const dx = cx - closestX;
      const dy = cy - closestY;
      return dx * dx + dy * dy <= r * r;
    },

    circleCircle(ax, ay, ar, bx, by, br) {
      const dx = ax - bx;
      const dy = ay - by;
      const sum = ar + br;
      return dx * dx + dy * dy <= sum * sum;
    },

    pointToSegmentDist(px, py, ax, ay, bx, by) {
      const dx = bx - ax;
      const dy = by - ay;
      const lenSq = dx * dx + dy * dy || 1;
      const proj = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
      return Math.hypot(px - (ax + proj * dx), py - (ay + proj * dy));
    },

    resolveHorizontal(entity, platforms, contacts) {
      for (let i = 0; i < platforms.length; i++) {
        const p = platforms[i];
        if (p.oneWay) continue;
        if (!this.aabbOverlap(entity.x, entity.y, entity.w, entity.h, p.x, p.y, p.w, p.h)) continue;
        if (entity.vx > 0) {
          entity.x = p.x - entity.w;
          contacts.push({ x: p.x, y: entity.y + entity.h * 0.5, nx: -1, ny: 0, type: p.type });
        } else if (entity.vx < 0) {
          entity.x = p.x + p.w;
          contacts.push({ x: p.x + p.w, y: entity.y + entity.h * 0.5, nx: 1, ny: 0, type: p.type });
        }
        entity.vx = 0;
      }
    },

    resolveVertical(entity, prevBottom, platforms, dropThrough, contacts) {
      let grounded = false;
      for (let i = 0; i < platforms.length; i++) {
        const p = platforms[i];
        if (!this.aabbOverlap(entity.x, entity.y, entity.w, entity.h, p.x, p.y, p.w, p.h)) continue;

        if (p.oneWay) {
          const crossingTop = prevBottom <= p.y + 8 && entity.vy >= 0;
          if (!dropThrough && crossingTop) {
            entity.y = p.y - entity.h;
            entity.vy = 0;
            grounded = true;
            contacts.push({ x: entity.x + entity.w * 0.5, y: p.y, nx: 0, ny: -1, type: p.type });
          }
          continue;
        }

        if (entity.vy > 0) {
          entity.y = p.y - entity.h;
          entity.vy = 0;
          grounded = true;
          contacts.push({ x: entity.x + entity.w * 0.5, y: p.y, nx: 0, ny: -1, type: p.type });
        } else if (entity.vy < 0) {
          entity.y = p.y + p.h;
          entity.vy = 0;
          contacts.push({ x: entity.x + entity.w * 0.5, y: p.y + p.h, nx: 0, ny: 1, type: p.type });
        }
      }
      return grounded;
    },

    computeSubmersion(entity, vat, surfaceY) {
      if (entity.x + entity.w <= vat.x || entity.x >= vat.x + vat.w) {
        return { ratio: 0, overlapY: 0 };
      }
      const bottom = entity.y + entity.h;
      const vatBottom = vat.y + vat.h;
      if (bottom <= surfaceY || entity.y >= vatBottom) {
        return { ratio: 0, overlapY: 0 };
      }
      const top = Math.max(entity.y, surfaceY);
      const bot = Math.min(bottom, vatBottom);
      const overlapY = Math.max(0, bot - top);
      const ratio = clamp(overlapY / entity.h, 0, 1);
      return { ratio, overlapY };
    },
  };

  // =========================================================================
  // 8. FLUID WAVE & DISPLACEMENT SIMULATION (Archimedes' Principle)
  // =========================================================================
  class GlazeVat {
    constructor(def) {
      this.x = def.x;
      this.y = def.y;
      this.w = def.w;
      this.h = def.h;
      this.baseSurfaceY = def.baseSurfaceY;
      this.maxRise = def.maxRise;
      this.density = def.density;
      this.numCols = def.numCols;

      this.displacedPixels = 0;
      this.displacementRatio = 0;
      this.targetDisplaced = 0;

      this.cols = Array.from({ length: this.numCols }, () => ({
        h: 0,
        v: 0,
      }));
      this.shimmerPhase = 0;
    }

    get currentRestSurfaceY() {
      return this.baseSurfaceY - this.displacedPixels;
    }

    sampleSurfaceY(worldX) {
      const t = clamp((worldX - this.x) / this.w, 0, 1);
      const f = t * (this.numCols - 1);
      const i0 = Math.floor(f);
      const i1 = Math.min(this.numCols - 1, i0 + 1);
      const frac = f - i0;
      const wave = lerp(this.cols[i0].h, this.cols[i1].h, frac);
      return this.currentRestSurfaceY + wave;
    }

    splashAt(worldX, velocity, radius = 2) {
      if (worldX < this.x || worldX > this.x + this.w) return;
      const idx = Math.round(clamp((worldX - this.x) / this.w, 0, 1) * (this.numCols - 1));
      for (let i = -radius; i <= radius; i++) {
        const ci = idx + i;
        if (ci < 0 || ci >= this.numCols) continue;
        const falloff = 1 - Math.abs(i) / (radius + 1);
        this.cols[ci].v += velocity * falloff;
      }
    }

    setDisplacedArea(submergedArea) {
      const maxRefArea = this.w * this.maxRise * 0.65;
      const rawRise = submergedArea / Math.max(240, this.w * 0.56);
      this.targetDisplaced = clamp(rawRise, 0, this.maxRise);
      this.displacementRatio = clamp(submergedArea / maxRefArea, 0, 1);
    }

    step(dt) {
      this.shimmerPhase += dt * 1.9;
      this.displacedPixels = lerp(this.displacedPixels, this.targetDisplaced, 1 - Math.exp(-dt * 8));

      const tension = 115;
      const damping = 5.2;
      const spread = 24;

      // Ambient subtle kiln convection ripple
      const mid = Math.floor(this.numCols * 0.5);
      this.cols[mid].v += Math.sin(this.shimmerPhase * 1.7) * 6 * dt;

      for (let i = 0; i < this.numCols; i++) {
        const col = this.cols[i];
        const acc = -tension * col.h - damping * col.v;
        col.v += acc * dt;
        col.h += col.v * dt;
        col.h = clamp(col.h, -32, 32);
      }

      // Propagate neighbor wave height
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 0; i < this.numCols; i++) {
          if (i > 0) {
            const d = spread * (this.cols[i].h - this.cols[i - 1].h) * dt;
            this.cols[i - 1].v += d;
          }
          if (i < this.numCols - 1) {
            const d = spread * (this.cols[i].h - this.cols[i + 1].h) * dt;
            this.cols[i + 1].v += d;
          }
        }
      }
    }
  }

  // =========================================================================
  // 9. OFFSCREEN KILN BACKDROP CACHE (Crisp, Fast, Tactile Masonry)
  // =========================================================================
  function buildKilnBackdropCanvas(level) {
    const off = document.createElement("canvas");
    off.width = WORLD_WIDTH;
    off.height = WORLD_HEIGHT;
    const g = off.getContext("2d");
    const rand = seededRandom(level.seed);

    // Base deep kiln dome gradient
    const bg = g.createRadialGradient(WORLD_WIDTH * 0.5, 220, 90, WORLD_WIDTH * 0.5, 360, 820);
    bg.addColorStop(0, level.id === 1 ? "#4b2618" : "#3a2119");
    bg.addColorStop(0.55, "#281610");
    bg.addColorStop(1, "#120a07");
    g.fillStyle = bg;
    g.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Brick masonry courses
    const brickH = 26;
    const brickW = 62;
    for (let row = 0; row < Math.ceil(WORLD_HEIGHT / brickH); row++) {
      const y = row * brickH;
      const offset = (row % 2) * (brickW * 0.5);
      for (let x = -brickW; x < WORLD_WIDTH + brickW; x += brickW) {
        const bx = x + offset;
        const distCenter = Math.hypot((bx + brickW * 0.5) - WORLD_WIDTH * 0.5, y - 240);
        const warmFactor = clamp(1 - distCenter / 780, 0, 1);
        const shade = (rand() - 0.5) * 18;
        const r = Math.round(48 + warmFactor * 52 + shade);
        const gr = Math.round(25 + warmFactor * 24 + shade * 0.5);
        const b = Math.round(18 + warmFactor * 12 + shade * 0.35);

        g.fillStyle = `rgb(${r},${gr},${b})`;
        g.fillRect(bx + 2, y + 2, brickW - 4, brickH - 4);

        // Top subtle highlight lip
        g.fillStyle = `rgba(255, 198, 138, ${0.03 + warmFactor * 0.045})`;
        g.fillRect(bx + 2, y + 2, brickW - 4, 2);

        // Bottom mortar shadow
        g.fillStyle = "rgba(8, 4, 3, 0.38)";
        g.fillRect(bx + 2, y + brickH - 4, brickW - 4, 2);
      }
    }

    // Grand recessed vaulted kiln arch behind the chamber
    g.save();
    const archCx = WORLD_WIDTH * 0.5;
    const archCy = 490;
    const archRx = 530;
    const archRy = 420;
    g.beginPath();
    g.ellipse(archCx, archCy, archRx, archRy, 0, Math.PI, 0, false);
    g.lineTo(archCx + archRx, WORLD_HEIGHT);
    g.lineTo(archCx - archRx, WORLD_HEIGHT);
    g.closePath();

    const innerGrad = g.createRadialGradient(archCx, 250, 40, archCx, 380, 560);
    innerGrad.addColorStop(0, level.id === 1 ? "rgba(130, 62, 32, 0.35)" : "rgba(74, 82, 118, 0.28)");
    innerGrad.addColorStop(0.55, "rgba(38, 21, 14, 0.58)");
    innerGrad.addColorStop(1, "rgba(16, 9, 6, 0.72)");
    g.fillStyle = innerGrad;
    g.fill();

    // Arch voussoir keystone ring
    g.strokeStyle = "rgba(182, 102, 58, 0.42)";
    g.lineWidth = 24;
    g.beginPath();
    g.ellipse(archCx, archCy, archRx, archRy, 0, Math.PI, 0, false);
    g.stroke();

    // Subtle mortar lines along arch stones
    g.strokeStyle = "rgba(14, 8, 5, 0.6)";
    g.lineWidth = 2;
    const numStones = 26;
    for (let i = 0; i <= numStones; i++) {
      const a = Math.PI + (i / numStones) * Math.PI;
      const x1 = archCx + Math.cos(a) * (archRx - 13);
      const y1 = archCy + Math.sin(a) * (archRy - 13);
      const x2 = archCx + Math.cos(a) * (archRx + 13);
      const y2 = archCy + Math.sin(a) * (archRy + 13);
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.stroke();
    }
    g.restore();

    // Secondary background masonry pillars for architectural depth
    const pillarXs = [92, WORLD_WIDTH - 136];
    for (const px of pillarXs) {
      const pGrad = g.createLinearGradient(px, 0, px + 44, 0);
      pGrad.addColorStop(0, "rgba(18, 10, 7, 0.65)");
      pGrad.addColorStop(0.4, "rgba(96, 52, 32, 0.45)");
      pGrad.addColorStop(1, "rgba(18, 10, 7, 0.7)");
      g.fillStyle = pGrad;
      g.fillRect(px, 0, 44, WORLD_HEIGHT);
    }

    // Subtle timber drying shelves & ceramic pottery silhouettes in background
    for (const shelf of level.shelfProps) {
      drawBackgroundPotteryShelf(g, shelf.x, shelf.y, shelf.items);
    }

    // Soft smoky upper kiln soot patina
    const soot = g.createLinearGradient(0, 0, 0, 180);
    soot.addColorStop(0, "rgba(10, 6, 4, 0.72)");
    soot.addColorStop(1, "rgba(10, 6, 4, 0)");
    g.fillStyle = soot;
    g.fillRect(0, 0, WORLD_WIDTH, 180);

    // Subtle ceramic clay speckle grain overlay
    g.fillStyle = "rgba(255, 224, 185, 0.025)";
    for (let i = 0; i < 650; i++) {
      g.fillRect(rand() * WORLD_WIDTH, rand() * WORLD_HEIGHT, 2, 2);
    }

    return off;
  }

  function drawBackgroundPotteryShelf(g, x, y, items) {
    const w = items.length * 46 + 24;
    // Wooden plank
    g.fillStyle = "#4d2c1b";
    g.fillRect(x, y, w, 9);
    g.fillStyle = "rgba(232, 184, 128, 0.16)";
    g.fillRect(x, y, w, 2);
    // Iron brackets
    g.fillStyle = "#261a14";
    g.fillRect(x + 12, y + 9, 6, 20);
    g.fillRect(x + w - 18, y + 9, 6, 20);

    items.forEach((kind, idx) => {
      const cx = x + 32 + idx * 44;
      g.save();
      g.translate(cx, y);
      g.fillStyle = idx % 2 === 0 ? "#7a442d" : "#5e3628";
      g.strokeStyle = "rgba(240, 198, 146, 0.2)";
      g.lineWidth = 1.2;

      if (kind === "amphora") {
        g.beginPath();
        g.moveTo(-8, 0);
        g.quadraticCurveTo(-15, -18, -11, -34);
        g.lineTo(-5, -42);
        g.lineTo(-7, -48);
        g.lineTo(7, -48);
        g.lineTo(5, -42);
        g.lineTo(11, -34);
        g.quadraticCurveTo(15, -18, 8, 0);
        g.closePath();
        g.fill();
        g.stroke();
      } else if (kind === "vase") {
        g.beginPath();
        g.moveTo(-7, 0);
        g.quadraticCurveTo(-14, -14, -6, -28);
        g.lineTo(-4, -44);
        g.lineTo(4, -44);
        g.lineTo(6, -28);
        g.quadraticCurveTo(14, -14, 7, 0);
        g.closePath();
        g.fill();
        g.stroke();
      } else if (kind === "teapot") {
        g.beginPath();
        g.ellipse(0, -14, 13, 12, 0, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.fillRect(-5, -28, 10, 4);
        g.beginPath();
        g.moveTo(11, -15);
        g.quadraticCurveTo(21, -20, 19, -28);
        g.stroke();
      } else if (kind === "saggar") {
        g.fillRect(-13, -18, 26, 18);
        g.strokeRect(-13, -18, 26, 18);
        g.fillRect(-11, -34, 22, 16);
        g.strokeRect(-11, -34, 22, 16);
      } else {
        // bowl
        g.beginPath();
        g.moveTo(-14, -16);
        g.quadraticCurveTo(-12, 0, -6, 0);
        g.lineTo(6, 0);
        g.quadraticCurveTo(12, 0, 14, -16);
        g.closePath();
        g.fill();
        g.stroke();
      }
      g.restore();
    });
  }

  // =========================================================================
  // 10. GAME STATE & CORE ENGINE
  // =========================================================================
  const levels = createLevelDefinitions();
  const input = new InputManager(canvas);

  const STORAGE_KEY = "kiln_glaze_archimedes_progress_v1";

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) { }
    return { bestScores: {}, cleared: {} };
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
    } catch (_) { }
  }

  const state = {
    mode: "title", // 'title' | 'playing' | 'paused' | 'level_complete'
    menuView: "home", // 'home' | 'levels' | 'instructions'
    levelIndex: 0,
    level: null,
    vat: null,
    backdrop: null,
    debugGrid: false,
    score: 0,
    elapsedTime: 0,
    globalTime: 0,
    fps: 60,
    fpsFrames: 0,
    fpsTimer: 0,
    accumulator: 0,
    lastFrameTime: 0,
    screenShake: 0,
    menuDripTimer: 0.6,
    contacts: [],
    beads: [],
    particles: [],
    floatingTexts: [],
    bobbers: [],
    embers: [],
    vatBubbles: [],
    ambientDrops: [],
    waterParcels: [],
    parcelSpawnTimer: 0,
    player: null,
    progress: loadProgress(),
  };

  function createPlayerState(spawn) {
    return {
      x: spawn.x,
      y: spawn.y,
      w: 36,
      h: 48,
      vx: 0,
      vy: 0,
      facing: 1,
      tilt: 0,
      squashX: 1,
      squashY: 1,
      grounded: false,
      wasGrounded: false,
      submerged: false,
      wasSubmerged: false,
      submersionRatio: 0,
      glazeCoat: 0,
      dripTimer: 0,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      dropThroughTimer: 0,
      beadCooldown: 0,
      pulseCooldown: 0,
      aimAngle: -0.25,
      actionState: "idle", // 'idle' | 'run' | 'jump' | 'fall' | 'swim'
      integrity: 3,
      pulseRing: 0,
      pulseX: spawn.x,
      pulseY: spawn.y,
    };
  }

  function initAmbientEmbers() {
    state.embers = Array.from({ length: 28 }, (_, i) => {
      const r = seededRandom(400 + i * 31);
      return {
        x: r() * WORLD_WIDTH,
        y: r() * WORLD_HEIGHT,
        size: 1.5 + r() * 2.5,
        speedY: 10 + r() * 24,
        drift: 8 + r() * 16,
        phase: r() * Math.PI * 2,
        alpha: 0.25 + r() * 0.5,
        kind: i % 4 === 0 ? "glaze" : "ember",
      };
    });
  }

  function initVatBubbles() {
    if (!state.vat) return;
    const vat = state.vat;
    state.vatBubbles = Array.from({ length: 22 }, (_, i) => {
      const r = seededRandom(700 + i * 19 + state.levelIndex * 53);
      return {
        x: vat.x + 18 + r() * (vat.w - 36),
        y: vat.baseSurfaceY + 12 + r() * (vat.h - 28),
        r: 2 + r() * 4.5,
        speedY: 18 + r() * 34,
        wobble: 4 + r() * 8,
        phase: r() * Math.PI * 2,
        alpha: 0.22 + r() * 0.42,
      };
    });
  }

  function loadLevel(index, keepMode = true) {
    state.levelIndex = ((index % levels.length) + levels.length) % levels.length;
    const def = levels[state.levelIndex];

    // Deep-clone mutable level data
    state.level = {
      ...def,
      seals: def.seals.map((s) => ({ ...s, collected: false })),
      bobbers: def.bobbers.map((b) => ({ ...b })),
      screwPumps: def.screwPumps
        ? def.screwPumps.map((sp) => ({
          ...sp,
          angularVel: 0,
          speedTier: 2,
          lastTickStep: 0,
          dragging: false,
          dragPrevAngle: 0,
          hovered: false,
          nearPlayer: false,
        }))
        : [],
      thermalCrackStates:
        def.thermalCracksEnabled && def.thermalCracks
          ? def.thermalCracks.map((cfg, idx) => ({
            pts: cfg.pts,
            pattern: cfg.pattern || "linear",
            speed: cfg.speed || 0.65,
            warnDuration: cfg.warnDuration || 1.6,
            activeDuration: cfg.activeDuration || 3.0,
            dormantDuration: cfg.dormantDuration || 2.2,
            phase: idx % 2 === 0 ? "warning" : "dormant",
            timer: idx % 2 === 0 ? (cfg.warnDuration || 1.6) : 1.0 + idx * 0.55,
            progress: 0,
            dir: 1,
          }))
          : [],
      upperCistern: def.upperCistern
        ? { ...def.upperCistern, fill: 0, deliveredParcels: 0 }
        : null,
      spotlight: def.spotlight ? { ...def.spotlight } : null,
      evaporatedParcels: 0,
      transferFill: 0,
    };

    state.vat = new GlazeVat(def.vat);
    state.backdrop = buildKilnBackdropCanvas(state.level);
    state.player = createPlayerState(def.spawn);
    state.bobbers = state.level.bobbers.map((b) => ({
      ...b,
      vy: 0,
      vx: 0,
      tilt: 0,
      submerged: 0,
    }));

    state.beads = [];
    state.particles = [];
    state.floatingTexts = [];
    state.ambientDrops = [];
    state.waterParcels = [];
    state.parcelSpawnTimer = 0;
    state.contacts = [];
    state.elapsedTime = 0;
    state.remainingTime = def.timeLimit || 120;
    state.thermalDanger = 0;
    state.score = 0;
    state.screenShake = 0;
    initVatBubbles();

    if (!keepMode) {
      state.mode = "playing";
    }
    syncUI();
  }

  function setMenuView(viewName) {
    state.menuView = viewName;
    ui.overlayTitle.setAttribute("data-menu-view", viewName);
    const views = ui.overlayTitle.querySelectorAll(".menu-view");
    views.forEach((el) => {
      const isMatch = el.getAttribute("data-view") === viewName;
      el.classList.toggle("active", isMatch);
      el.setAttribute("aria-hidden", String(!isMatch));
    });
    refreshLevelCards();
  }

  function refreshLevelCards() {
    const cards = ui.overlayTitle.querySelectorAll(".level-card");
    cards.forEach((card) => {
      const idx = Number(card.getAttribute("data-level-index"));
      card.classList.toggle("selected", idx === state.levelIndex);
      const badgeEl = document.getElementById(`badge-level-${idx}`);
      const bestEl = document.getElementById(`best-level-${idx}`);
      const cleared = Boolean(state.progress.cleared[idx]);
      const unlocked = idx === 0 || Boolean(state.progress.unlocked && state.progress.unlocked[idx]);
      const best = state.progress.bestScores[idx];
      card.disabled = !unlocked;
      card.style.opacity = unlocked ? "1" : "0.52";
      if (badgeEl) {
        badgeEl.textContent = !unlocked ? "LOCKED" : cleared ? "CLEARED" : idx === state.levelIndex ? "ACTIVE" : "READY";
        badgeEl.classList.toggle("cleared", cleared);
      }
      if (bestEl) {
        bestEl.textContent = typeof best === "number" ? `BEST ${best}` : "BEST —";
      }
    });
    if (ui.menuSelectedPill && state.level) {
      ui.menuSelectedPill.textContent = `Active: ${state.level.subtitle}`;
    }
  }

  function setMode(newMode) {
    state.mode = newMode;
    document.body.classList.toggle("in-menu", newMode === "title");
    ui.overlayTitle.classList.toggle("visible", newMode === "title");
    ui.overlayPause.classList.toggle("visible", newMode === "paused");
    ui.overlayComplete.classList.toggle("visible", newMode === "level_complete");
    if (ui.overlayFailed) {
      ui.overlayFailed.classList.toggle("visible", newMode === "level_failed");
    }
    ui.btnPause.setAttribute("aria-pressed", String(newMode === "paused"));
    ui.btnPause.textContent = newMode === "paused" ? "Resume" : "Pause";
    ui.statusState.textContent = `STATE: ${newMode.toUpperCase()}`;

    if (newMode === "title") {
      refreshLevelCards();
    }

    if (newMode === "level_complete") {
      const collected = state.level.seals.filter((s) => s.collected).length;
      state.progress.cleared[state.levelIndex] = true;
      if (state.levelIndex + 1 < levels.length) {
        state.progress.unlocked = state.progress.unlocked || { 0: true };
        state.progress.unlocked[state.levelIndex + 1] = true;
      }
      const prevBest = state.progress.bestScores[state.levelIndex] || 0;
      if (state.score > prevBest) {
        state.progress.bestScores[state.levelIndex] = state.score;
      }
      saveProgress();
      refreshLevelCards();

      ui.statTime.textContent = `${state.elapsedTime.toFixed(1)}s`;
      ui.statSeals.textContent = `${collected} / ${state.level.seals.length}`;
      ui.statScore.textContent = String(state.score);
      ui.completeSummary.textContent =
        collected === state.level.seals.length
          ? `${state.level.name} fired cleanly with every glaze seal set.`
          : `${state.level.name} cleared. Try gathering all seals for a full kiln bonus.`;
      ui.btnNext.textContent = state.levelIndex < levels.length - 1 ? "Next Level" : "Replay Level 1";
    }

    if (newMode === "level_failed" && ui.overlayFailed) {
      const c = state.level.upperCistern;
      const delivered = c ? c.deliveredParcels : 0;
      const required = c ? c.requiredParcels : 15;
      ui.failStatDelivered.textContent = `${delivered} / ${required}`;
      ui.failStatThermal.textContent = `${Math.round(state.thermalDanger || 0)}%`;
      ui.failStatTime.textContent = `${Math.max(0, Math.ceil(state.remainingTime || 0))}s`;
      ui.failedSummary.textContent =
        state.thermalDanger >= 100
          ? "Thermal danger limit (100%) reached! Keep parcels and pumps clear of active cracks."
          : "Firing timer expired before the upper cistern was filled.";
    }
  }

  function syncUI() {
    if (!state.level) return;
    const collected = state.level.seals.filter((s) => s.collected).length;
    const c = state.level.upperCistern;
    const delivered = c ? c.deliveredParcels : 0;
    const required = c ? c.requiredParcels : 12;

    ui.chamberLabel.textContent = state.level.subtitle;
    ui.btnChamber.textContent = `Chamber ${state.level.roman}`;
    ui.hudDelivery.textContent = `${delivered}/${required}`;
    ui.hudTime.textContent = `${Math.max(0, Math.ceil(state.remainingTime || 0))}s`;
    ui.hudSeals.textContent = `${collected} / ${state.level.seals.length}`;
    ui.hudScore.textContent = String(state.score);

    // Pump rotation direction
    const p1 = state.level.screwPumps && state.level.screwPumps[0];
    if (p1 && p1.angularVel > 0.35) {
      ui.hudPump.textContent = `↻ CW ${p1.speedTier}x`;
      ui.hudPump.style.color = "#9ef4fa";
    } else if (p1 && p1.angularVel < -0.35) {
      ui.hudPump.textContent = `↺ CCW ${p1.speedTier}x`;
      ui.hudPump.style.color = "#ffb46e";
    } else {
      ui.hudPump.textContent = "IDLE";
      ui.hudPump.style.color = "";
    }

    // Thermal danger warning status
    let thermalText = "SAFE";
    let thermalColor = "#a8f0c8";
    if (state.level.thermalCracksEnabled && state.level.thermalCrackStates) {
      const hasActive = state.level.thermalCrackStates.some((tc) => tc.phase === "active");
      const hasWarn = state.level.thermalCrackStates.some((tc) => tc.phase === "warning");
      if (hasActive) {
        thermalText = "DANGER!";
        thermalColor = "#ff7a4d";
      } else if (hasWarn) {
        thermalText = "WARNING";
        thermalColor = "#ffd275";
      }
    }
    ui.hudThermal.textContent = thermalText;
    ui.hudThermal.style.color = thermalColor;

    ui.btnDebug.setAttribute("aria-pressed", String(state.debugGrid));

    const soundOn = audio.enabled;
    ui.btnAudio.setAttribute("aria-pressed", String(soundOn));
    ui.btnAudio.textContent = soundOn ? "SFX" : "Mute";
    if (ui.btnBgm) {
      ui.btnBgm.setAttribute("aria-pressed", String(audio.bgmEnabled));
      ui.btnBgm.textContent = audio.bgmEnabled ? "BGM" : "BGM Off";
    }
    if (ui.btnMenuBgm && ui.labelMenuBgm) {
      ui.btnMenuBgm.setAttribute("aria-pressed", String(audio.bgmEnabled));
      ui.labelMenuBgm.textContent = audio.bgmEnabled ? "Music: On" : "Music: Off";
    }
    if (ui.btnMenuSound) {
      ui.btnMenuSound.setAttribute("aria-pressed", String(soundOn));
      ui.labelMenuSound.textContent = soundOn ? "Sound: On" : "Sound: Off";
      ui.iconSoundOn.classList.toggle("hidden", !soundOn);
      ui.iconSoundOff.classList.toggle("hidden", soundOn);
    }
    if (ui.btnPauseSound) {
      ui.btnPauseSound.setAttribute("aria-pressed", String(soundOn));
      ui.btnPauseSound.textContent = soundOn ? "Sound: On" : "Sound: Off";
    }
    ui.statusState.textContent = `STATE: ${state.mode.toUpperCase()}`;
    refreshLevelCards();
  }

  // =========================================================================
  // 11. PARTICLES, BEADS & FLOATING TEXT
  // =========================================================================
  function spawnParticles(x, y, count, options = {}) {
    const {
      color = "#7ce9f2",
      speedMin = 60,
      speedMax = 210,
      angleCenter = -Math.PI * 0.5,
      angleSpread = Math.PI * 0.9,
      gravity = 560,
      sizeMin = 2.5,
      sizeMax = 5.5,
      lifeMin = 0.25,
      lifeMax = 0.65,
    } = options;

    for (let i = 0; i < count; i++) {
      const a = angleCenter + (Math.random() - 0.5) * angleSpread;
      const spd = lerp(speedMin, speedMax, Math.random());
      state.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: lerp(sizeMin, sizeMax, Math.random()),
        color,
        gravity,
        life: lerp(lifeMin, lifeMax, Math.random()),
        maxLife: lifeMax,
      });
    }
  }

  function spawnFloatingText(x, y, text, color = "#f8e2b5") {
    state.floatingTexts.push({
      x,
      y,
      vy: -46,
      text,
      color,
      life: 1.0,
      maxLife: 1.0,
    });
  }

  function fireGlazeBead() {
    const p = state.player;
    if (p.beadCooldown > 0) return;
    p.beadCooldown = PHYSICS.beadCooldown;

    const originX = p.x + p.w * 0.5;
    const originY = p.y + p.h * 0.36;
    const dx = input.mouse.worldX - originX;
    const dy = input.mouse.worldY - originY;
    const angle = Math.atan2(dy, dx);
    p.aimAngle = angle;
    p.facing = dx >= 0 ? 1 : -1;

    // Slight upward compensation feel for crisp arcs
    const speed = PHYSICS.beadSpeed;
    state.beads.push({
      x: originX + Math.cos(angle) * 20,
      y: originY + Math.sin(angle) * 18,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: 7,
      life: 2.2,
      trail: [],
    });

    p.squashX = 0.88;
    p.squashY = 1.12;
    spawnParticles(originX + Math.cos(angle) * 22, originY + Math.sin(angle) * 18, 5, {
      color: state.level.glazePalette.droplet,
      speedMin: 40,
      speedMax: 120,
      angleCenter: angle,
      angleSpread: 0.7,
      gravity: 160,
      sizeMin: 2,
      sizeMax: 3.5,
      lifeMin: 0.16,
      lifeMax: 0.32,
    });
    audio.beadThrow();
  }

  function triggerPointerRipple() {
    const mx = input.mouse.worldX;
    const my = input.mouse.worldY;
    const vat = state.vat;

    if (mx >= vat.x && mx <= vat.x + vat.w && my >= vat.y - 60 && my <= vat.y + vat.h) {
      const sy = vat.sampleSurfaceY(mx);
      vat.splashAt(mx, 210, 3);
      spawnParticles(mx, sy, 12, {
        color: state.level.glazePalette.droplet,
        speedMin: 80,
        speedMax: 240,
        angleSpread: Math.PI * 0.65,
        gravity: 640,
      });
      audio.splash(0.55);

      // Gently nudge nearby floating bobbers
      for (const b of state.bobbers) {
        const bcx = b.x + b.w * 0.5;
        const dist = Math.abs(bcx - mx);
        if (dist < 130) {
          b.vy -= (1 - dist / 130) * 180;
          b.vx += Math.sign(bcx - mx || 1) * (1 - dist / 130) * 70;
        }
      }
      spawnFloatingText(mx, sy - 18, "RIPPLE", state.level.glazePalette.surfaceBright);
    } else {
      spawnParticles(mx, my, 9, {
        color: "#ffbe76",
        speedMin: 35,
        speedMax: 115,
        angleSpread: Math.PI * 2,
        gravity: -40,
        sizeMin: 2,
        sizeMax: 4,
      });
      audio.kilnPulse();
    }
  }

  function triggerKilnPulse() {
    const p = state.player;
    if (p.pulseCooldown > 0) return;
    p.pulseCooldown = PHYSICS.pulseCooldown;
    const cx = p.x + p.w * 0.5;
    const cy = p.y + p.h * 0.5;
    p.pulseRing = 1.0;
    p.pulseX = cx;
    p.pulseY = cy;

    audio.kilnPulse();
    state.screenShake = Math.max(state.screenShake, 3);

    if (p.submerged) {
      state.vat.splashAt(cx, 260, 4);
      spawnParticles(cx, state.vat.sampleSurfaceY(cx), 14, {
        color: state.level.glazePalette.droplet,
        speedMin: 90,
        speedMax: 280,
      });
    } else {
      spawnParticles(cx, cy, 12, {
        color: "#ffc074",
        speedMin: 70,
        speedMax: 190,
        angleSpread: Math.PI * 2,
        gravity: 20,
      });
    }

    // Collect seals within pulse radius
    for (const s of state.level.seals) {
      if (s.collected) continue;
      if (Collisions.circleCircle(cx, cy, 108, s.x, s.y, s.r)) {
        collectSeal(s);
      }
    }

    // Activate nearby Archimedes screw-pumps
    if (state.level.screwPumps) {
      for (const sp of state.level.screwPumps) {
        const mx = (sp.x1 + sp.x2) * 0.5;
        const my = (sp.y1 + sp.y2) * 0.5;
        if (Collisions.circleCircle(cx, cy, 128, sp.x1, sp.y1, 26) || Collisions.circleCircle(cx, cy, 128, mx, my, 26)) {
          activateScrewPump(sp);
        }
      }
    }
  }

  function activateScrewPump(sp) {
    if (!sp.active) {
      sp.active = true;
      state.score += 100;
      audio.sealCollect(2);
      spawnFloatingText((sp.x1 + sp.x2) * 0.5, (sp.y1 + sp.y2) * 0.5 - 24, `${sp.label} ON!`, "#9ef4fa");
      syncUI();
    }
  }

  function collectSeal(seal) {
    if (seal.collected) return;
    seal.collected = true;
    const count = state.level.seals.filter((s) => s.collected).length;
    state.score += 150;
    audio.sealCollect(count);
    spawnParticles(seal.x, seal.y, 16, {
      color: state.level.glazePalette.surfaceBright,
      speedMin: 70,
      speedMax: 240,
      angleSpread: Math.PI * 2,
      gravity: 160,
    });
    spawnFloatingText(seal.x, seal.y - 16, "+150 SEAL", "#9ef4fa");
    syncUI();
  }

  // =========================================================================
  // 12. FIXED-STEP SIMULATION
  // =========================================================================
  function stepSimulation(dt) {
    state.globalTime += dt;

    // Handle global shortcut keys even outside 'playing'
    if (input.wasPressed("F3", "Tab")) {
      state.debugGrid = !state.debugGrid;
      syncUI();
    }
    if (input.wasPressed("KeyM")) {
      audio.toggle();
      syncUI();
    }
    if (input.wasPressed("KeyB")) {
      audio.toggleBGM();
      syncUI();
    }
    if (input.wasPressed("Digit1")) {
      loadLevel(0, false);
      setMode("playing");
    } else if (input.wasPressed("Digit2")) {
      loadLevel(1, false);
      setMode("playing");
    } else if (input.wasPressed("Digit3")) {
      loadLevel(2, false);
      setMode("playing");
    }
    if (input.wasPressed("KeyP", "Escape")) {
      if (state.mode === "title" && state.menuView !== "home") {
        audio.uiClick();
        setMenuView("home");
      } else if (state.mode === "playing") {
        setMode("paused");
      } else if (state.mode === "paused") {
        setMode("playing");
      }
    }
    if (input.wasPressed("KeyR") && state.mode !== "title") {
      loadLevel(state.levelIndex, false);
      setMode("playing");
    }

    // Keep ambient kiln world & animated glaze water alive during menu/pause
    updateAmbientEmbers(dt);
    updateVatBubbles(dt);
    state.vat.step(dt);

    if (state.level.spotlightEnabled && state.level.spotlight) {
      const fillProg = state.level.upperCistern ? state.level.upperCistern.fill : 0;
      const dynamicSpeed = 0.48 + fillProg * 0.32 + Math.sin(state.globalTime * 0.65) * 0.16;
      state.level.spotlight.speed = dynamicSpeed;
      state.level.spotlight.angle += dynamicSpeed * dt;
    }

    if (state.mode === "title") {
      updateMenuAtmosphere(dt);
      updateParticlesAndText(dt);
      return;
    }

    if (state.mode !== "playing") {
      updateParticlesAndText(dt);
      return;
    }

    state.elapsedTime += dt;
    state.remainingTime = Math.max(0, state.remainingTime - dt);
    if (state.remainingTime <= 0) {
      audio.bump();
      setMode("level_failed");
      syncUI();
      return;
    }
    state.contacts = [];
    state.screenShake = Math.max(0, state.screenShake - dt * 18);

    const p = state.player;
    const lvl = state.level;
    const vat = state.vat;

    // Update player timers
    p.beadCooldown = Math.max(0, p.beadCooldown - dt);
    p.pulseCooldown = Math.max(0, p.pulseCooldown - dt);
    p.dropThroughTimer = Math.max(0, p.dropThroughTimer - dt);
    p.pulseRing = Math.max(0, p.pulseRing - dt * 2.2);

    // Mouse aiming
    const pcx = p.x + p.w * 0.5;
    const pcy = p.y + p.h * 0.36;
    p.aimAngle = Math.atan2(input.mouse.worldY - pcy, input.mouse.worldX - pcx);

    if (input.mouse.leftPressed) {
      let grabbedPump = false;
      if (lvl.screwPumps) {
        for (const sp of lvl.screwPumps) {
          if (Collisions.circleCircle(input.mouse.worldX, input.mouse.worldY, 6, sp.x1, sp.y1, 28)) {
            sp.dragging = true;
            sp.dragPrevAngle = Math.atan2(input.mouse.worldY - sp.y1, input.mouse.worldX - sp.x1);
            grabbedPump = true;
            break;
          }
        }
      }
      if (!grabbedPump) {
        fireGlazeBead();
      }
    }
    if (input.mouse.rightPressed) {
      const hoveringPump = lvl.screwPumps && lvl.screwPumps.some((sp) => sp.hovered);
      if (!hoveringPump) {
        triggerPointerRipple();
      }
    }
    if (input.wasPressed("KeyE")) {
      triggerKilnPulse();
    }

    // Horizontal keyboard movement
    const moveLeft = input.isDown("KeyA", "ArrowLeft");
    const moveRight = input.isDown("KeyD", "ArrowRight");
    const moveDir = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);
    const holdingDown = input.isDown("KeyS", "ArrowDown");
    const holdingUp = input.isDown("KeyW", "ArrowUp", "Space");

    if (input.wasPressed("Space", "KeyW", "ArrowUp")) {
      p.jumpBufferTimer = PHYSICS.jumpBufferDuration;
    } else {
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    }

    if (holdingDown && p.grounded) {
      p.dropThroughTimer = 0.22;
    }

    // Compute Archimedes submersion for player
    const localSurfaceY = vat.sampleSurfaceY(pcx);
    const sub = Collisions.computeSubmersion(p, vat, localSurfaceY);
    p.wasSubmerged = p.submerged;
    p.submersionRatio = sub.ratio;
    p.submerged = sub.ratio > 0.08;

    // Detect splash entry / exit
    if (p.submerged && !p.wasSubmerged) {
      const impact = clamp(Math.abs(p.vy) / 520, 0.25, 1.0);
      vat.splashAt(pcx, p.vy * 0.62, 3);
      spawnParticles(pcx, localSurfaceY, Math.round(8 + impact * 10), {
        color: lvl.glazePalette.droplet,
        speedMin: 80,
        speedMax: 180 + impact * 180,
        angleSpread: Math.PI * 0.72,
      });
      audio.splash(impact);
      p.squashX = 1.24;
      p.squashY = 0.78;
    } else if (!p.submerged && p.wasSubmerged && p.vy < -180) {
      vat.splashAt(pcx, -110, 2);
      spawnParticles(pcx, localSurfaceY, 6, {
        color: lvl.glazePalette.droplet,
        speedMin: 60,
        speedMax: 160,
      });
      audio.splash(0.32);
    }

    // Glaze coating rises in vat and slowly drips off outside
    if (p.submerged) {
      p.glazeCoat = Math.min(1, p.glazeCoat + dt * 1.4);
    } else if (p.glazeCoat > 0.02) {
      p.glazeCoat = Math.max(0, p.glazeCoat - dt * 0.06);
      p.dripTimer -= dt;
      if (p.dripTimer <= 0) {
        p.dripTimer = 0.22;
        spawnParticles(p.x + p.w * (0.25 + Math.random() * 0.5), p.y + p.h - 4, 1, {
          color: lvl.glazePalette.droplet,
          speedMin: 10,
          speedMax: 30,
          angleCenter: Math.PI * 0.5,
          angleSpread: 0.2,
          gravity: 540,
          sizeMin: 2,
          sizeMax: 3.5,
          lifeMin: 0.25,
          lifeMax: 0.45,
        });
      }
    }

    // Horizontal acceleration & drag
    const accel = p.submerged ? PHYSICS.swimAccelX : p.grounded ? PHYSICS.moveAccel : PHYSICS.airAccel;
    if (moveDir !== 0) {
      p.vx += moveDir * accel * dt;
      p.facing = moveDir;
    } else if (p.grounded) {
      const decel = PHYSICS.groundFriction * dt;
      if (Math.abs(p.vx) <= decel) p.vx = 0;
      else p.vx -= Math.sign(p.vx) * decel;
    } else if (!p.submerged) {
      const decel = PHYSICS.airDrag * dt;
      if (Math.abs(p.vx) <= decel) p.vx = 0;
      else p.vx -= Math.sign(p.vx) * decel;
    }

    p.vx = clamp(p.vx, -PHYSICS.maxSpeedX, PHYSICS.maxSpeedX);

    // Vertical forces: Gravity + Archimedes Buoyancy + Kiln Updrafts
    p.vy += PHYSICS.gravity * dt;

    if (p.submerged) {
      // Archimedes principle: buoyant force proportional to displaced fluid volume & glaze density
      const buoyForce = PHYSICS.buoyancyMultiplier * vat.density * p.submersionRatio;
      p.vy -= buoyForce * dt;

      if (holdingUp) {
        p.vy -= PHYSICS.swimThrustY * dt;
      } else if (holdingDown) {
        p.vy += PHYSICS.diveAccelY * dt;
      }

      // Viscous slip-glaze drag
      p.vx *= Math.exp(-PHYSICS.fluidDragX * dt);
      p.vy *= Math.exp(-PHYSICS.fluidDragY * dt);
      p.vy = clamp(p.vy, -PHYSICS.maxFluidSpeedY, PHYSICS.maxFluidSpeedY);

      // Gentle ripple wake while swimming
      if (Math.abs(p.vx) > 40) {
        vat.splashAt(pcx, Math.sin(state.globalTime * 16) * 18, 1);
      }
    } else {
      // Updraft kiln vents (Chamber II)
      for (const updraft of lvl.updrafts) {
        if (Collisions.aabbOverlap(p.x, p.y, p.w, p.h, updraft.x, updraft.y, updraft.w, updraft.h)) {
          p.vy -= updraft.strength * dt;
          p.vy = Math.max(p.vy, -360);
        }
      }
    }

    // Coyote time & buffered jumping
    if (p.grounded || p.submerged) {
      p.coyoteTimer = PHYSICS.coyoteDuration;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0 && (!p.submerged || p.submersionRatio < 0.6)) {
      p.vy = p.submerged ? PHYSICS.jumpVelocity * 0.86 : PHYSICS.jumpVelocity;
      p.grounded = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      p.squashX = 0.78;
      p.squashY = 1.24;
      audio.jump();
      spawnParticles(p.x + p.w * 0.5, p.y + p.h, 6, {
        color: "#e6c39a",
        speedMin: 40,
        speedMax: 110,
        angleCenter: -Math.PI * 0.5,
        angleSpread: 1.5,
        gravity: 220,
        sizeMin: 2,
        sizeMax: 4,
        lifeMin: 0.18,
        lifeMax: 0.34,
      });
    }

    // Variable jump height on release
    if (input.wasReleased("Space", "KeyW", "ArrowUp") && p.vy < -180 && !p.submerged) {
      p.vy *= PHYSICS.jumpCutMultiplier;
    }

    // Integrate & resolve collisions (Axis-separated AABB)
    const prevBottom = p.y + p.h;
    const prevVy = p.vy;

    p.x += p.vx * dt;
    // World side walls
    if (p.x < 10) {
      p.x = 10;
      p.vx = 0;
    } else if (p.x + p.w > WORLD_WIDTH - 10) {
      p.x = WORLD_WIDTH - 10 - p.w;
      p.vx = 0;
    }
    Collisions.resolveHorizontal(p, lvl.platforms, state.contacts);

    // Bobber tops act as gentle floating rafts you can stand on!
    p.y += p.vy * dt;
    if (p.y < 14) {
      p.y = 14;
      p.vy = Math.max(0, p.vy);
    }

    p.wasGrounded = p.grounded;
    p.grounded = Collisions.resolveVertical(p, prevBottom, lvl.platforms, p.dropThroughTimer > 0, state.contacts);

    // One-way buoyant landing on floating terracotta bobbers
    for (const b of state.bobbers) {
      const crossingRaft = prevBottom <= b.y + 12 && p.vy >= 0;
      if (p.dropThroughTimer <= 0 && crossingRaft && Collisions.aabbOverlap(p.x, p.y, p.w, p.h, b.x, b.y, b.w, b.h)) {
        p.y = b.y - p.h;
        p.vy = b.vy * 0.4;
        b.vy += Math.max(95, prevVy * 0.25); // Player weight presses raft down (Archimedes!)
        p.grounded = true;
        state.contacts.push({ x: p.x + p.w * 0.5, y: b.y, nx: 0, ny: -1, type: "bobber" });
      }
    }

    // Landing juice
    if (p.grounded && !p.wasGrounded && prevVy > 150) {
      const intensity = clamp(prevVy / 680, 0.2, 1);
      p.squashX = 1 + intensity * 0.28;
      p.squashY = 1 - intensity * 0.24;
      audio.land(intensity);
      spawnParticles(p.x + p.w * 0.5, p.y + p.h, 5, {
        color: "#cfa880",
        speedMin: 30,
        speedMax: 95,
        angleCenter: -Math.PI * 0.5,
        angleSpread: 1.9,
        gravity: 240,
        sizeMin: 2,
        sizeMax: 3.5,
        lifeMin: 0.14,
        lifeMax: 0.28,
      });
    }

    // Ember grate soft bounce (non-lethal in Phase 1)
    for (const hz of lvl.hazards) {
      if (Collisions.aabbOverlap(p.x, p.y, p.w, p.h, hz.x, hz.y, hz.w, hz.h)) {
        p.vy = -440;
        p.grounded = false;
        state.screenShake = Math.max(state.screenShake, 4.5);
        audio.bump();
        spawnParticles(p.x + p.w * 0.5, hz.y, 12, {
          color: "#ff9042",
          speedMin: 70,
          speedMax: 210,
        });
        spawnFloatingText(p.x + p.w * 0.5, p.y - 10, "WARM!", "#ffb066");
      }
    }

    // Phase 10 & 12: Thermal crack system (predictable warning -> pattern movement -> dormant)
    if (lvl.thermalCracksEnabled && lvl.thermalCrackStates) {
      const pcxCrack = p.x + p.w * 0.5;
      const pcyCrack = p.y + p.h * 0.5;
      for (const tc of lvl.thermalCrackStates) {
        tc.timer -= dt;
        if (tc.phase === "dormant" && tc.timer <= 0) {
          tc.phase = "warning";
          tc.timer = tc.warnDuration;
          tc.progress = 0;
          tc.dir = 1;
        } else if (tc.phase === "warning" && tc.timer <= 0) {
          tc.phase = "active";
          tc.timer = tc.activeDuration;
          tc.progress = 0;
          tc.dir = 1;
        } else if (tc.phase === "active") {
          const fillBoost = lvl.id === 3 && lvl.upperCistern ? 1 + lvl.upperCistern.fill * 0.45 : 1;
          const effSpeed = tc.speed * fillBoost;
          if (tc.pattern === "pingpong") {
            tc.progress += dt * effSpeed * tc.dir;
            if (tc.progress >= 1) {
              tc.progress = 1;
              tc.dir = -1;
            } else if (tc.progress <= 0.15) {
              tc.progress = 0.15;
              tc.dir = 1;
            }
          } else {
            tc.progress = Math.min(1, tc.progress + dt * effSpeed);
          }
          // Check player collision against active crack segments
          const maxSeg = Math.max(1, Math.floor(tc.progress * (tc.pts.length - 1)));
          let hit = false;
          for (let i = 0; i < maxSeg; i++) {
            const a = tc.pts[i];
            const b = tc.pts[i + 1];
            if (Collisions.pointToSegmentDist(pcxCrack, pcyCrack, a.x, a.y, b.x, b.y) < 22) {
              hit = true;
              break;
            }
          }
          if (hit && p.vy >= -120) {
            p.vy = -420;
            p.grounded = false;
            state.thermalDanger = Math.min(100, (state.thermalDanger || 0) + 25);
            state.screenShake = Math.max(state.screenShake, 4.5);
            audio.bump();
            spawnParticles(pcxCrack, pcyCrack, 10, { color: "#ff7a33", speedMin: 60, speedMax: 190 });
            spawnFloatingText(pcxCrack, p.y - 12, "THERMAL +25%", "#ff9c54");
            if (state.thermalDanger >= 100) {
              setMode("level_failed");
              syncUI();
              return;
            }
          }
          if (tc.timer <= 0) {
            tc.phase = "dormant";
            tc.timer = tc.dormantDuration;
            tc.progress = 0;
          }
        }
      }
    }

    // Recover squash & tilt
    p.squashX = lerp(p.squashX, 1, 1 - Math.exp(-dt * 12));
    p.squashY = lerp(p.squashY, 1, 1 - Math.exp(-dt * 12));
    p.tilt = lerp(p.tilt, clamp(p.vx / PHYSICS.maxSpeedX, -1, 1) * 0.16, 1 - Math.exp(-dt * 10));

    // Player semantic state label
    if (p.submerged) p.actionState = "swim";
    else if (!p.grounded) p.actionState = p.vy < 0 ? "jump" : "fall";
    else if (Math.abs(p.vx) > 20) p.actionState = "run";
    else p.actionState = "idle";

    // Step floating terracotta bobbers & sum total displaced fluid area
    let totalDisplacedArea = sub.ratio * p.w * p.h * 1.45;
    for (const b of state.bobbers) {
      const bcx = b.x + b.w * 0.5;
      const sy = vat.sampleSurfaceY(bcx);
      const bSub = Collisions.computeSubmersion(b, vat, sy);
      b.submerged = bSub.ratio;

      // Archimedes buoyancy vs vessel density
      b.vy += PHYSICS.gravity * dt;
      if (bSub.ratio > 0) {
        const upAcc = (PHYSICS.gravity * (vat.density / b.density)) * bSub.ratio * 0.65;
        b.vy -= upAcc * dt;
        b.vy *= Math.exp(-5.5 * dt);
        totalDisplacedArea += bSub.ratio * b.w * b.h * 0.9;
      }

      b.x += b.vx * dt;
      b.vx *= Math.exp(-3.4 * dt);
      b.x = clamp(b.x, vat.x + 12, vat.x + vat.w - b.w - 12);
      b.y += b.vy * dt;
      b.y = Math.min(b.y, vat.y + vat.h - b.h - 4);

      const leftSy = vat.sampleSurfaceY(b.x + 6);
      const rightSy = vat.sampleSurfaceY(b.x + b.w - 6);
      const slopeAngle = Math.atan2(rightSy - leftSy, b.w - 12);
      b.tilt = lerp(b.tilt, clamp(slopeAngle, -0.25, 0.25), 1 - Math.exp(-dt * 10));
    }

    vat.setDisplacedArea(totalDisplacedArea);

    // Step thrown glaze beads
    for (let i = state.beads.length - 1; i >= 0; i--) {
      const b = state.beads[i];
      b.life -= dt;
      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 8) b.trail.shift();

      b.vy += PHYSICS.beadGravity * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      let remove = b.life <= 0 || b.x < 0 || b.x > WORLD_WIDTH || b.y > WORLD_HEIGHT;

      // Bead vs platforms
      if (!remove) {
        for (const plat of lvl.platforms) {
          if (Collisions.circleAabbOverlap(b.x, b.y, b.r, plat)) {
            if (!plat.oneWay || b.vy > 0) {
              spawnParticles(b.x, b.y, 7, {
                color: lvl.glazePalette.droplet,
                speedMin: 40,
                speedMax: 150,
                angleSpread: Math.PI * 1.4,
              });
              remove = true;
              break;
            }
          }
        }
      }

      // Bead vs vat surface
      if (!remove && b.x >= vat.x && b.x <= vat.x + vat.w) {
        const sy = vat.sampleSurfaceY(b.x);
        if (b.y >= sy) {
          vat.splashAt(b.x, clamp(b.vy * 0.45, 70, 220), 2);
          spawnParticles(b.x, sy, 8, {
            color: lvl.glazePalette.droplet,
            speedMin: 60,
            speedMax: 180,
          });
          audio.splash(0.28);
          remove = true;
        }
      }

      // Bead vs bobbers
      if (!remove) {
        for (const bob of state.bobbers) {
          if (Collisions.circleAabbOverlap(b.x, b.y, b.r, bob)) {
            bob.vy += 90;
            bob.vx += b.vx * 0.14;
            spawnParticles(b.x, b.y, 6, { color: "#f0c896", speedMin: 50, speedMax: 140 });
            remove = true;
            break;
          }
        }
      }

      // Bead vs glaze seals (remote chime activation!)
      if (!remove) {
        for (const s of lvl.seals) {
          if (!s.collected && Collisions.circleCircle(b.x, b.y, b.r + 3, s.x, s.y, s.r)) {
            collectSeal(s);
            remove = true;
            break;
          }
        }
      }

      // Bead vs Archimedes screw-pumps
      if (!remove && lvl.screwPumps) {
        for (const sp of lvl.screwPumps) {
          const mx = (sp.x1 + sp.x2) * 0.5;
          const my = (sp.y1 + sp.y2) * 0.5;
          if (Collisions.circleCircle(b.x, b.y, b.r + 14, sp.x1, sp.y1, 22) || Collisions.circleCircle(b.x, b.y, b.r + 14, mx, my, 22)) {
            activateScrewPump(sp);
            spawnParticles(b.x, b.y, 8, { color: lvl.glazePalette.droplet, speedMin: 50, speedMax: 160 });
            remove = true;
            break;
          }
        }
      }

      if (remove) {
        state.beads.splice(i, 1);
      }
    }

    // Player vs seals
    for (const s of lvl.seals) {
      if (!s.collected && Collisions.circleAabbOverlap(s.x, s.y, s.r + 4, p)) {
        collectSeal(s);
      }
    }

    // Phase 13: Multi-speed (1x/2x/3x), CW/CCW, mechanical feedback & synchronized nodes
    if (lvl.screwPumps && lvl.screwPumps.length > 0) {
      const kbCW = input.isDown("KeyE");
      const kbCCW = input.isDown("KeyQ");
      const cycleSpeed = input.wasPressed("KeyF");
      const turbo = input.isDown("ShiftLeft", "ShiftRight");
      const speedTable = [0, 5.5, 9.5, 14.0];

      for (const sp of lvl.screwPumps) {
        const mx = (sp.x1 + sp.x2) * 0.5;
        const my = (sp.y1 + sp.y2) * 0.5;
        sp.nearPlayer =
          Math.hypot(pcx - sp.x1, pcy - sp.y1) < 140 ||
          Math.hypot(pcx - mx, pcy - my) < 140;
        sp.hovered =
          input.mouse.inside &&
          (Math.hypot(input.mouse.worldX - sp.x1, input.mouse.worldY - sp.y1) < 34 ||
            Math.hypot(input.mouse.worldX - mx, input.mouse.worldY - my) < 44);

        if (cycleSpeed && (sp.nearPlayer || sp.hovered)) {
          sp.speedTier = (sp.speedTier % 3) + 1;
          audio.uiClick();
          spawnFloatingText(sp.x1, sp.y1 - 28, `GEAR ${sp.speedTier}x`, "#f2cf94");
        }

        if (!input.mouse.leftDown) {
          sp.dragging = false;
        }

        const effectiveTier = turbo ? 3 : sp.speedTier;
        const targetMag = speedTable[effectiveTier];
        let targetVel = 0;
        let driven = false;
        sp.directDriven = false;

        // 1. Mouse drag on crank wheel (1:1 angular delta)
        if (sp.dragging && input.mouse.leftDown) {
          const curAng = Math.atan2(input.mouse.worldY - sp.y1, input.mouse.worldX - sp.x1);
          let delta = curAng - sp.dragPrevAngle;
          if (delta > Math.PI) delta -= Math.PI * 2;
          if (delta < -Math.PI) delta += Math.PI * 2;
          sp.dragPrevAngle = curAng;
          sp.angularVel = clamp(delta / dt, -15, 15);
          driven = true;
          sp.directDriven = true;
        } else if (sp.hovered && input.mouse.rightDown) {
          targetVel = -targetMag;
          driven = true;
          sp.directDriven = true;
        }

        // 2. Mouse wheel scroll over pump (or while standing near pump)
        if ((sp.hovered || sp.nearPlayer) && input.mouse.wheelDelta !== 0) {
          sp.angularVel = clamp(
            sp.angularVel - Math.sign(input.mouse.wheelDelta) * (3.2 + effectiveTier * 1.4),
            -15,
            15
          );
          driven = true;
          sp.directDriven = true;
        }

        // 3. Keyboard Q (CCW) / E (CW) when player is near
        if (sp.nearPlayer && (kbCW || kbCCW)) {
          targetVel = (kbCW ? 1 : 0) * targetMag - (kbCCW ? 1 : 0) * targetMag;
          driven = true;
          sp.directDriven = true;
        }

        if (driven && !sp.dragging && targetVel !== 0) {
          sp.angularVel = lerp(sp.angularVel, targetVel, 1 - Math.exp(-12 * dt));
        } else if (!driven) {
          sp.angularVel *= Math.exp(-5.2 * dt);
          if (Math.abs(sp.angularVel) < 0.04) sp.angularVel = 0;
        }

        sp.spin += sp.angularVel * dt;
        sp.active = Math.abs(sp.angularVel) > 0.35;

        // Mechanical gear-tick feedback synced to quarter-turns
        const tickStep = Math.floor(sp.spin / (Math.PI * 0.5));
        if (tickStep !== sp.lastTickStep && sp.active) {
          sp.lastTickStep = tickStep;
          audio.gearTick(Math.abs(sp.angularVel) / 14);
        }
      }

      const p1 = lvl.screwPumps[0];
      const lastPump = lvl.screwPumps[lvl.screwPumps.length - 1];

      // Mechanical shaft coupling across all connected nodes (independent override preserved)
      for (let i = 1; i < lvl.screwPumps.length; i++) {
        const prev = lvl.screwPumps[i - 1];
        const curr = lvl.screwPumps[i];
        if (!curr.directDriven && Math.abs(prev.angularVel) > 0.1) {
          curr.speedTier = prev.speedTier;
          curr.angularVel = lerp(curr.angularVel, prev.angularVel * 0.9, 1 - Math.exp(-12 * dt));
          curr.spin += curr.angularVel * dt;
          curr.active = Math.abs(curr.angularVel) > 0.35;
        }
      }

      if (p1 && Math.abs(p1.angularVel) > 0.35) {
        const flow = (p1.angularVel / 9.5) * p1.rate * dt;
        lvl.transferFill = clamp(lvl.transferFill + flow, 0, 1);
      }
      if (lastPump && Math.abs(lastPump.angularVel) > 0.35 && lvl.upperCistern) {
        const flow = (lastPump.angularVel / 9.5) * lastPump.rate * dt;
        if (flow < 0) {
          lvl.upperCistern.fill = clamp(lvl.upperCistern.fill + flow * 0.4, 0, 1);
          lvl.upperCistern.deliveredParcels = Math.floor(
            lvl.upperCistern.fill * lvl.upperCistern.requiredParcels
          );
        }
      }

      // Phase 6 & 21: Animated water parcels through N-node screw assembly -> upper cistern
      const surgeWindow = lvl.id === 3 && (state.elapsedTime % 14) < 6;
      const surgeMult = surgeWindow ? 1.25 : 1.0;
      if (p1 && p1.angularVel > 0.35) {
        state.parcelSpawnTimer -= dt * (p1.angularVel / 9.5) * surgeMult;
        if (state.parcelSpawnTimer <= 0 && state.waterParcels.length < 20) {
          state.parcelSpawnTimer = 0.32;
          state.waterParcels.push({
            nodeIdx: 0,
            inTrough: false,
            t: 0,
            x: p1.x1,
            y: p1.y1,
            r: 6.5,
            trail: [],
          });
          vat.splashAt(p1.x1, 55, 1);
        }
      }

      for (let i = state.waterParcels.length - 1; i >= 0; i--) {
        const wp = state.waterParcels[i];
        if (wp.nodeIdx === undefined) wp.nodeIdx = 0;
        wp.trail.push({ x: wp.x, y: wp.y });
        if (wp.trail.length > 6) wp.trail.shift();

        const currPump = lvl.screwPumps[wp.nodeIdx];
        const nextPump = lvl.screwPumps[wp.nodeIdx + 1];

        if (!wp.inTrough && currPump) {
          wp.t += (currPump.angularVel / 9.5) * 0.78 * dt;
          if (wp.t < 0) {
            if (wp.nodeIdx === 0) {
              vat.splashAt(currPump.x1, 70, 2);
              state.waterParcels.splice(i, 1);
              continue;
            } else {
              wp.nodeIdx--;
              wp.inTrough = true;
              wp.t = 0.98;
            }
          } else if (wp.t >= 1) {
            if (nextPump) {
              wp.inTrough = true;
              wp.t = 0;
            } else {
              // Collision with Upper Cistern!
              if (lvl.upperCistern) {
                const c = lvl.upperCistern;
                c.deliveredParcels = Math.min(c.requiredParcels, c.deliveredParcels + 1);
                c.fill = clamp(c.deliveredParcels / c.requiredParcels, 0, 1);
                state.score += 40;
                audio.sealCollect(Math.min(6, c.deliveredParcels));
                const surfY = c.y + c.h - 4 - (c.h - 8) * c.fill;
                spawnParticles(wp.x, surfY, 8, {
                  color: lvl.glazePalette.droplet,
                  speedMin: 40,
                  speedMax: 140,
                  angleSpread: Math.PI * 0.85,
                });
                spawnFloatingText(wp.x, surfY - 12, `${c.deliveredParcels}/${c.requiredParcels}`, "#9ef4fa");
                syncUI();

                if (c.deliveredParcels >= c.requiredParcels) {
                  state.score += 300;
                  audio.complete();
                  spawnParticles(c.x + c.w * 0.5, c.y + c.h * 0.5, 28, {
                    color: "#ffd68a",
                    speedMin: 80,
                    speedMax: 290,
                    angleSpread: Math.PI * 2,
                    gravity: 110,
                  });
                  setMode("level_complete");
                  syncUI();
                }
              }
              state.waterParcels.splice(i, 1);
              continue;
            }
          }
          const wobble = Math.sin(wp.t * 14 + currPump.spin) * 4;
          wp.x = lerp(currPump.x1, currPump.x2, clamp(wp.t, 0, 1));
          wp.y = lerp(currPump.y1, currPump.y2, clamp(wp.t, 0, 1)) + wobble;
        } else if (wp.inTrough && currPump && nextPump) {
          const vel = Math.abs(currPump.angularVel) > 0.35 ? currPump.angularVel : nextPump.angularVel;
          wp.t += (vel / 9.5) * 1.45 * dt;
          if (wp.t < 0) {
            wp.inTrough = false;
            wp.t = 0.98;
          } else if (wp.t >= 1) {
            wp.nodeIdx++;
            wp.inTrough = false;
            wp.t = 0;
          }
          wp.x = lerp(currPump.x2, nextPump.x1, clamp(wp.t, 0, 1));
          wp.y = lerp(currPump.y2, nextPump.y1, clamp(wp.t, 0, 1));
        }

        // Collision detection: parcel vs player vessel
        if (Collisions.circleAabbOverlap(wp.x, wp.y, wp.r, p)) {
          p.glazeCoat = Math.min(1, p.glazeCoat + 0.04);
        }

        // Phase 11: Vulnerable water parcel vs active thermal crack danger zone
        if (lvl.thermalCracksEnabled && lvl.thermalCrackStates) {
          let evaporated = false;
          for (const tc of lvl.thermalCrackStates) {
            if (tc.phase !== "active") continue;
            const maxSeg = Math.max(1, Math.floor(tc.progress * (tc.pts.length - 1)));
            for (let s = 0; s < maxSeg; s++) {
              const d = Collisions.pointToSegmentDist(
                wp.x,
                wp.y,
                tc.pts[s].x,
                tc.pts[s].y,
                tc.pts[s + 1].x,
                tc.pts[s + 1].y
              );
              if (d < wp.r + 14) {
                evaporated = true;
                break;
              }
            }
            if (evaporated) break;
          }
          if (evaporated) {
            lvl.evaporatedParcels = (lvl.evaporatedParcels || 0) + 1;
            state.score = Math.max(0, state.score - 15);
            audio.bump();
            spawnParticles(wp.x, wp.y, 10, { color: "#ffd8a8", speedMin: 40, speedMax: 130, gravity: -60 });
            spawnFloatingText(wp.x, wp.y - 10, "EVAPORATED -15", "#ff9c54");
            syncUI();
            state.waterParcels.splice(i, 1);
            continue;
          }
        }
      }

      // Phase 11: Active pump mechanism vs thermal crack danger zone
      if (lvl.thermalCracksEnabled && lvl.thermalCrackStates) {
        for (const sp of lvl.screwPumps) {
          if (!sp.active) continue;
          const mx = (sp.x1 + sp.x2) * 0.5;
          const my = (sp.y1 + sp.y2) * 0.5;
          let hitPump = false;
          for (const tc of lvl.thermalCrackStates) {
            if (tc.phase !== "active") continue;
            const maxSeg = Math.max(1, Math.floor(tc.progress * (tc.pts.length - 1)));
            for (let s = 0; s < maxSeg; s++) {
              const d1 = Collisions.pointToSegmentDist(sp.x1, sp.y1, tc.pts[s].x, tc.pts[s].y, tc.pts[s + 1].x, tc.pts[s + 1].y);
              const d2 = Collisions.pointToSegmentDist(mx, my, tc.pts[s].x, tc.pts[s].y, tc.pts[s + 1].x, tc.pts[s + 1].y);
              if (d1 < 26 || d2 < 26) {
                hitPump = true;
                break;
              }
            }
            if (hitPump) break;
          }
          if (hitPump) {
            sp.angularVel *= 0.2;
            state.thermalDanger = Math.min(100, (state.thermalDanger || 0) + 18 * dt * 6);
            audio.bump();
            spawnParticles(mx, my, 8, { color: "#ff8844", speedMin: 50, speedMax: 150 });
            spawnFloatingText(mx, my - 36, "PUMP OVERHEAT!", "#ff8844");
            if (state.thermalDanger >= 100) {
              setMode("level_failed");
              syncUI();
              return;
            }
          }
        }
      }
    }

    // Player vs goal kiln arch
    const collectedCount = lvl.seals.filter((s) => s.collected).length;
    const allSealsCollected = collectedCount === lvl.seals.length;
    const cisternReady = !lvl.upperCistern || lvl.upperCistern.fill >= 0.99;
    if (allSealsCollected && cisternReady && Collisions.aabbOverlap(p.x, p.y, p.w, p.h, lvl.goal.x, lvl.goal.y, lvl.goal.w, lvl.goal.h)) {
      state.score += 300;
      audio.complete();
      spawnParticles(lvl.goal.x + lvl.goal.w * 0.5, lvl.goal.y + lvl.goal.h * 0.5, 28, {
        color: "#ffd68a",
        speedMin: 80,
        speedMax: 290,
        angleSpread: Math.PI * 2,
        gravity: 110,
      });
      setMode("level_complete");
      syncUI();
    }

    updateParticlesAndText(dt);
  }

  function updateAmbientEmbers(dt) {
    for (const e of state.embers) {
      e.y -= e.speedY * dt;
      e.phase += dt * 1.4;
      e.x += Math.sin(e.phase) * e.drift * dt;
      if (e.y < -12) {
        e.y = WORLD_HEIGHT + 12;
        e.x = Math.random() * WORLD_WIDTH;
      }
    }
  }

  function updateVatBubbles(dt) {
    const vat = state.vat;
    if (!vat) return;
    const restY = vat.currentRestSurfaceY;
    for (const b of state.vatBubbles) {
      b.y -= b.speedY * dt;
      b.phase += dt * 2.2;
      b.x += Math.sin(b.phase) * b.wobble * dt;
      if (b.y < restY + 6) {
        b.y = vat.y + vat.h - 10 - Math.random() * 18;
        b.x = vat.x + 18 + Math.random() * (vat.w - 36);
      }
    }
  }

  function updateMenuAtmosphere(dt) {
    const vat = state.vat;
    if (!vat) return;

    // Periodic ceiling glaze droplets dripping into the shimmering vat
    state.menuDripTimer -= dt;
    if (state.menuDripTimer <= 0) {
      state.menuDripTimer = 0.75 + Math.random() * 1.15;
      state.ambientDrops.push({
        x: vat.x + 48 + Math.random() * (vat.w - 96),
        y: 62,
        vy: 60,
        r: 4 + Math.random() * 2.5,
      });
    }

    for (let i = state.ambientDrops.length - 1; i >= 0; i--) {
      const d = state.ambientDrops[i];
      d.vy += 680 * dt;
      d.y += d.vy * dt;
      const sy = vat.sampleSurfaceY(d.x);
      if (d.y >= sy) {
        vat.splashAt(d.x, 125 + Math.random() * 90, 2);
        spawnParticles(d.x, sy, 6, {
          color: state.level.glazePalette.droplet,
          speedMin: 45,
          speedMax: 135,
          angleSpread: Math.PI * 0.7,
          gravity: 500,
          sizeMin: 1.8,
          sizeMax: 3.6,
          lifeMin: 0.22,
          lifeMax: 0.48,
        });
        state.ambientDrops.splice(i, 1);
      }
    }

    // Gently bob the floating terracotta vessels on the live menu waves
    let displaced = 0;
    for (const b of state.bobbers) {
      const bcx = b.x + b.w * 0.5;
      const sy = vat.sampleSurfaceY(bcx);
      const targetY = sy - b.h * (1 - b.density * 0.92);
      b.y = lerp(b.y, targetY, 1 - Math.exp(-dt * 5.2));
      const leftSy = vat.sampleSurfaceY(b.x + 6);
      const rightSy = vat.sampleSurfaceY(b.x + b.w - 6);
      b.tilt = lerp(b.tilt, clamp(Math.atan2(rightSy - leftSy, b.w - 12), -0.22, 0.22), 1 - Math.exp(-dt * 6));
      displaced += b.w * b.h * b.density * 0.85;
    }
    vat.setDisplacedArea(displaced);
  }

  function updateParticlesAndText(dt) {
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
    for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
      const ft = state.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      if (ft.life <= 0) {
        state.floatingTexts.splice(i, 1);
      }
    }
  }

  // =========================================================================
  // 13. RENDERING PIPELINE
  // =========================================================================
  function render() {
    ctx.save();

    // Subtle camera micro-shake on ember bounce or kiln pulse
    if (state.screenShake > 0.1) {
      const sx = (Math.random() - 0.5) * state.screenShake * 2;
      const sy = (Math.random() - 0.5) * state.screenShake * 2;
      ctx.translate(sx, sy);
    }

    // Layer 1: Cached brick-arch kiln backdrop
    ctx.drawImage(state.backdrop, 0, 0);

    // Layer 2: Breathing kiln spy-holes, thermal cracks & hanging lanterns
    drawSpyHoles();
    if (state.level.thermalCracksEnabled) {
      drawThermalCracks();
    }
    drawKilnPyrometerDial();
    drawHangingLanterns();

    // Layer 3: Updraft heat/steam vents (Chamber II)
    drawUpdraftVents();

    // Layer 4: Background rim & vat interior backing
    drawGlazeVatBack();

    // Layer 5: Platforms, shelves, screw-pumps, water parcels, upper cistern, ember grates & exit kiln arch
    drawExitKilnArch();
    drawPlatforms();
    drawScrewPumps();
    drawWaterParcels();
    drawUpperCistern();
    drawHazards();

    // Layer 6: Glaze seals (collectibles)
    drawSeals();

    // Layer 7: Floating terracotta bobbers & Player bisque vessel
    drawBobbers();
    drawAimPreview();
    drawPlayerVessel();

    // Layer 8: Translucent liquid glaze surface & Archimedes displacement gauge
    drawGlazeVatFront();
    drawDisplacementGauge();

    // Layer 9: Glaze beads, particles, ambient embers & floating text
    drawBeads();
    drawParticles();
    drawAmbientEmbers();
    drawFloatingTexts();

    // Layer 10: Warm vignette framing, rotating spotlight cone & Level 1/2/3 HUDs
    drawKilnVignette();
    if (state.level.spotlightEnabled && state.level.spotlight) {
      drawSpotlightMask();
    }
    if (state.mode === "playing" && !state.debugGrid) {
      if (state.level.id === 1) drawLevel1Tutorial();
      else if (state.level.id >= 2) drawLevel2ObjectiveHUD();
    }

    // Layer 11: Optional Phase 1 Debug / Collider Inspector
    if (state.debugGrid) {
      drawDebugOverlay();
    }

    // Custom brass reticle when mouse is inside playing canvas
    if (state.mode === "playing" && input.mouse.inside) {
      drawMouseReticle();
    }

    ctx.restore();
  }

  function drawSpyHoles() {
    const t = state.globalTime;
    const parallaxX = ((input.mouse.worldX / WORLD_WIDTH) - 0.5) * 8;
    const parallaxY = ((input.mouse.worldY / WORLD_HEIGHT) - 0.5) * 5;

    for (let i = 0; i < state.level.spyHoles.length; i++) {
      const sh = state.level.spyHoles[i];
      const pulse = 0.85 + Math.sin(t * 2.1 + i * 1.9) * 0.15;
      const hx = sh.x + parallaxX * 0.4;
      const hy = sh.y + parallaxY * 0.4;

      // Ambient warm halo
      const halo = ctx.createRadialGradient(hx, hy, sh.r * 0.2, hx, hy, sh.r * 2.8);
      halo.addColorStop(0, `rgba(255, 160, 72, ${0.28 * pulse})`);
      halo.addColorStop(0.5, `rgba(220, 86, 30, ${0.10 * pulse})`);
      halo.addColorStop(1, "rgba(220, 86, 30, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(hx, hy, sh.r * 2.8, 0, Math.PI * 2);
      ctx.fill();

      // Masonry ring
      ctx.fillStyle = "#3b1c12";
      ctx.beginPath();
      ctx.arc(sh.x, sh.y, sh.r + 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(218, 160, 92, 0.3)";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Molten kiln core glow
      const core = ctx.createRadialGradient(hx, hy, 4, sh.x, sh.y, sh.r);
      core.addColorStop(0, "#fff2bd");
      core.addColorStop(0.42, "#ff9e43");
      core.addColorStop(0.82, "#a8381b");
      core.addColorStop(1, "#3d160c");
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(sh.x, sh.y, sh.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawThermalCracks() {
    const states = state.level.thermalCrackStates;
    if (!states || states.length === 0) return;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (const tc of states) {
      const pts = tc.pts;
      if (pts.length < 2 || tc.phase === "dormant") continue;

      if (tc.phase === "warning") {
        // Pulsing dashed warning line + expanding origin ring before crack erupts
        const blink = 0.45 + Math.abs(Math.sin(state.globalTime * 11)) * 0.55;
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = `rgba(255, 196, 84, ${0.75 * blink})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
        ctx.setLineDash([]);

        const ringR = 8 + ((1.4 - tc.timer) / 1.4) * 18;
        ctx.strokeStyle = `rgba(255, 120, 48, ${blink})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pts[0].x, pts[0].y, ringR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.font = "bold 10px Consolas, monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = `rgba(255, 210, 120, ${blink})`;
        ctx.fillText("⚠ DANGER", pts[0].x, pts[0].y - 16);
      } else if (tc.phase === "active") {
        // Moving glowing crack line along predefined path
        const totalSegs = pts.length - 1;
        const exact = tc.progress * totalSegs;
        const fullSegs = Math.floor(exact);
        const frac = exact - fullSegs;

        const drawPath = () => {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i <= fullSegs; i++) {
            ctx.lineTo(pts[i].x, pts[i].y);
          }
          if (fullSegs < totalSegs) {
            const a = pts[fullSegs];
            const b = pts[fullSegs + 1];
            ctx.lineTo(lerp(a.x, b.x, frac), lerp(a.y, b.y, frac));
          }
        };

        // Clear danger-zone aura
        ctx.strokeStyle = "rgba(255, 72, 24, 0.22)";
        ctx.lineWidth = 22;
        drawPath();
        ctx.stroke();

        ctx.strokeStyle = "rgba(255, 84, 24, 0.55)";
        ctx.lineWidth = 9;
        drawPath();
        ctx.stroke();

        ctx.strokeStyle = "#ffd88a";
        ctx.lineWidth = 2.8;
        drawPath();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawKilnPyrometerDial() {
    const cx = 640;
    const cy = 62;
    const r = 34;

    ctx.save();
    ctx.translate(cx, cy);

    // Brass casing
    const rim = ctx.createLinearGradient(-r, -r, r, r);
    rim.addColorStop(0, "#f3cf92");
    rim.addColorStop(0.5, "#b37c3b");
    rim.addColorStop(1, "#5c3b19");
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
    ctx.fill();

    // Ivory dial face
    ctx.fillStyle = "#261812";
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Heat zone arc
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#46b6c2";
    ctx.beginPath();
    ctx.arc(0, 0, r - 8, Math.PI * 0.85, Math.PI * 1.45);
    ctx.stroke();
    ctx.strokeStyle = "#ff893a";
    ctx.beginPath();
    ctx.arc(0, 0, r - 8, Math.PI * 1.45, Math.PI * 2.15);
    ctx.stroke();

    // Needle oscillating gently around firing temp
    const angle = Math.PI * 1.72 + Math.sin(state.globalTime * 1.8) * 0.06;
    ctx.strokeStyle = "#f9e3bc";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(angle) * (r - 10), Math.sin(angle) * (r - 10));
    ctx.stroke();

    ctx.fillStyle = "#d9a15b";
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();

    // Tiny cone plate
    ctx.fillStyle = "#ead2b0";
    ctx.font = "bold 9px Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillText(state.level.coneLabel, 0, 21);

    ctx.restore();
  }

  function drawHangingLanterns() {
    const t = state.globalTime;
    for (let i = 0; i < state.level.lanterns.length; i++) {
      const l = state.level.lanterns[i];
      const sway = Math.sin(t * 1.15 + i * 2.1) * 0.055;
      ctx.save();
      ctx.translate(l.x, l.y);
      ctx.rotate(sway);

      // Iron chain
      ctx.strokeStyle = "#4d382d";
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, l.ropeLen);
      ctx.stroke();
      ctx.setLineDash([]);

      // Lantern glow
      const ly = l.ropeLen + 14;
      const g = ctx.createRadialGradient(0, ly, 4, 0, ly, 76);
      g.addColorStop(0, "rgba(255, 200, 120, 0.34)");
      g.addColorStop(1, "rgba(255, 140, 50, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, ly, 76, 0, Math.PI * 2);
      ctx.fill();

      // Terracotta cap & body
      ctx.fillStyle = "#3a2216";
      ctx.beginPath();
      ctx.moveTo(-16, l.ropeLen + 6);
      ctx.lineTo(0, l.ropeLen - 4);
      ctx.lineTo(16, l.ropeLen + 6);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#ffcb7c";
      roundRectPath(ctx, -9, l.ropeLen + 6, 18, 20, 4);
      ctx.fill();

      ctx.strokeStyle = "#593522";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.restore();
    }
  }

  function drawUpdraftVents() {
    for (const u of state.level.updrafts) {
      const grad = ctx.createLinearGradient(u.x, u.y + u.h, u.x, u.y);
      grad.addColorStop(0, "rgba(180, 224, 255, 0.16)");
      grad.addColorStop(0.7, "rgba(255, 198, 134, 0.08)");
      grad.addColorStop(1, "rgba(255, 198, 134, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(u.x, u.y, u.w, u.h);

      // Rising ribbons
      ctx.strokeStyle = "rgba(202, 232, 255, 0.35)";
      ctx.lineWidth = 2;
      for (let k = 0; k < 4; k++) {
        const phase = (state.globalTime * 0.9 + k * 0.25) % 1;
        const ry = u.y + u.h - phase * u.h;
        const rx = u.x + 14 + (k * (u.w - 28)) / 3 + Math.sin(state.globalTime * 5 + k) * 6;
        ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.65;
        ctx.beginPath();
        ctx.moveTo(rx, ry + 18);
        ctx.lineTo(rx, ry - 18);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawGlazeVatBack() {
    const vat = state.vat;
    // Deep recessed basin lining
    const back = ctx.createLinearGradient(0, vat.y, 0, vat.y + vat.h);
    back.addColorStop(0, "#19110d");
    back.addColorStop(1, "#0b0706");
    ctx.fillStyle = back;
    ctx.fillRect(vat.x, vat.y, vat.w, vat.h);

    // Subtle interior ceramic tile lines
    ctx.strokeStyle = "rgba(180, 146, 112, 0.09)";
    ctx.lineWidth = 1;
    for (let x = vat.x + 48; x < vat.x + vat.w; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, vat.y);
      ctx.lineTo(x, vat.y + vat.h);
      ctx.stroke();
    }
    for (let y = vat.y + 38; y < vat.y + vat.h; y += 38) {
      ctx.beginPath();
      ctx.moveTo(vat.x, y);
      ctx.lineTo(vat.x + vat.w, y);
      ctx.stroke();
    }
  }

  function drawPlatforms() {
    for (const p of state.level.platforms) {
      if (p.type === "stone") {
        // Chiseled limestone/granite platform
        const g = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
        g.addColorStop(0, "#9b9388");
        g.addColorStop(0.45, "#6e685f");
        g.addColorStop(1, "#44403b");
        ctx.fillStyle = g;
        roundRectPath(ctx, p.x, p.y, p.w, p.h, 4);
        ctx.fill();

        // Stone block seams
        ctx.strokeStyle = "rgba(22, 18, 16, 0.45)";
        ctx.lineWidth = 1.4;
        for (let sx = p.x + 42; sx < p.x + p.w - 14; sx += 44) {
          ctx.beginPath();
          ctx.moveTo(sx, p.y + 2);
          ctx.lineTo(sx, p.y + p.h - 2);
          ctx.stroke();
        }
        // Crisp sunlit top bevel
        ctx.fillStyle = "rgba(246, 238, 222, 0.42)";
        ctx.fillRect(p.x + 3, p.y + 1, p.w - 6, 3);
        ctx.strokeStyle = "rgba(224, 212, 194, 0.35)";
        ctx.lineWidth = 1;
        ctx.strokeRect(p.x + 0.5, p.y + 0.5, p.w - 1, p.h - 1);
      } else if (p.type === "clay_wall" || p.type === "brick" || p.type === "brick_pillar") {
        const g = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
        if (p.type === "clay_wall") {
          g.addColorStop(0, "#9e5334");
          g.addColorStop(0.5, "#743822");
          g.addColorStop(1, "#3e1d12");
        } else {
          g.addColorStop(0, p.type === "brick" ? "#8c462b" : "#5e2d1c");
          g.addColorStop(0.55, "#592b1b");
          g.addColorStop(1, "#2f170f");
        }
        ctx.fillStyle = g;
        ctx.fillRect(p.x, p.y, p.w, p.h);

        // Mortar grid
        ctx.strokeStyle = "rgba(18, 10, 7, 0.45)";
        ctx.lineWidth = 1.5;
        const stepY = 22;
        const stepX = 48;
        for (let row = 0, y = p.y; y < p.y + p.h; row++, y += stepY) {
          ctx.beginPath();
          ctx.moveTo(p.x, y);
          ctx.lineTo(p.x + p.w, y);
          ctx.stroke();
          const off = (row % 2) * (stepX * 0.5);
          for (let x = p.x + off; x < p.x + p.w; x += stepX) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x, Math.min(p.y + p.h, y + stepY));
            ctx.stroke();
          }
        }

        // Warm top edge highlight
        if (p.type === "brick") {
          ctx.fillStyle = "rgba(246, 200, 148, 0.36)";
          ctx.fillRect(p.x, p.y, p.w, 3);
        }
        ctx.strokeStyle = "rgba(218, 152, 92, 0.25)";
        ctx.lineWidth = 1.2;
        ctx.strokeRect(p.x + 0.5, p.y + 0.5, p.w - 1, p.h - 1);
      } else if (p.type === "rim") {
        const g = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
        g.addColorStop(0, "#d8a16b");
        g.addColorStop(1, "#7a4927");
        ctx.fillStyle = g;
        roundRectPath(ctx, p.x, p.y, p.w, p.h, 5);
        ctx.fill();
        ctx.strokeStyle = "#f2cfa0";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else if (p.type === "shelf") {
        // Kiln wooden drying shelf with iron end-brackets
        const g = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
        g.addColorStop(0, "#b06e3f");
        g.addColorStop(0.5, "#744223");
        g.addColorStop(1, "#442414");
        ctx.fillStyle = g;
        roundRectPath(ctx, p.x, p.y, p.w, p.h, 4);
        ctx.fill();

        // Top grain highlight
        ctx.fillStyle = "rgba(255, 226, 184, 0.38)";
        ctx.fillRect(p.x + 4, p.y + 1, p.w - 8, 2.5);

        // Decorative iron brackets
        ctx.fillStyle = "#2b1d17";
        ctx.fillRect(p.x + 16, p.y + p.h, 8, 10);
        ctx.fillRect(p.x + p.w - 24, p.y + p.h, 8, 10);
        // Bolts
        ctx.fillStyle = "#d9a15b";
        ctx.beginPath();
        ctx.arc(p.x + 20, p.y + 9, 2.2, 0, Math.PI * 2);
        ctx.arc(p.x + p.w - 20, p.y + 9, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === "brass") {
        const g = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
        g.addColorStop(0, "#f2cf94");
        g.addColorStop(0.45, "#c58d46");
        g.addColorStop(1, "#6b4720");
        ctx.fillStyle = g;
        roundRectPath(ctx, p.x, p.y, p.w, p.h, 4);
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 244, 214, 0.65)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        // Rivets
        ctx.fillStyle = "#4d3115";
        for (let rx = p.x + 14; rx < p.x + p.w - 10; rx += 32) {
          ctx.beginPath();
          ctx.arc(rx, p.y + p.h * 0.5, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  function drawScrewPumps() {
    const pumps = state.level.screwPumps;
    if (!pumps || pumps.length === 0) return;
    const pal = state.level.glazePalette;
    const p = state.player;
    const pcx = p.x + p.w * 0.5;
    const pcy = p.y + p.h * 0.5;

    // Mechanical drive shafts + water transfer troughs connecting all adjacent nodes
    for (let idx = 0; idx < pumps.length - 1; idx++) {
      const a = pumps[idx];
      const b = pumps[idx + 1];
      ctx.save();
      // Water transfer trough
      ctx.strokeStyle = state.level.transferFill > 0.12 ? pal.surfaceBright : "#7a532d";
      ctx.lineWidth = 8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(a.x2, a.y2);
      ctx.lineTo(b.x1, b.y1);
      ctx.stroke();

      // Mechanical drive shaft coupling Node i -> Node i+1
      const syOff = -14;
      ctx.strokeStyle = "#d9a15b";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(a.x2, a.y2 + syOff);
      ctx.lineTo(b.x1, b.y1 + syOff);
      ctx.stroke();

      // Rotating bevel-gear couplers at shaft ends
      for (const gx of [a.x2, b.x1]) {
        const gy = (gx === a.x2 ? a.y2 : b.y1) + syOff;
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(a.spin * 0.8);
        ctx.fillStyle = "#b87e3c";
        ctx.beginPath();
        ctx.arc(0, 0, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#f4d299";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-6, 0);
        ctx.lineTo(6, 0);
        ctx.moveTo(0, -6);
        ctx.lineTo(0, 6);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    for (const sp of pumps) {
      const dx = sp.x2 - sp.x1;
      const dy = sp.y2 - sp.y1;
      const len = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);

      ctx.save();
      ctx.translate(sp.x1, sp.y1);
      ctx.rotate(ang);

      // Outer terracotta/brass screw casing
      ctx.fillStyle = "rgba(42, 24, 15, 0.9)";
      roundRectPath(ctx, 0, -13, len, 26, 8);
      ctx.fill();
      ctx.strokeStyle = sp.active ? pal.surfaceBright : "#d9a15b";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Animated helical Archimedes screw coils (modulo wraps cleanly for CW & CCW)
      ctx.save();
      ctx.beginPath();
      ctx.rect(4, -10, len - 8, 20);
      ctx.clip();
      const coilSpacing = 22;
      const phase = (((sp.spin * 6) % coilSpacing) + coilSpacing) % coilSpacing;
      ctx.strokeStyle =
        sp.angularVel > 0.35 ? pal.surfaceBright : sp.angularVel < -0.35 ? "#ffb46e" : "#c98b4b";
      ctx.lineWidth = 3.2;
      for (let x = -coilSpacing + phase; x < len + coilSpacing; x += coilSpacing) {
        ctx.beginPath();
        ctx.moveTo(x, -10);
        ctx.lineTo(x + 12, 10);
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();

      // Intake crank wheel at (x1, y1) with hover/drag ring
      ctx.save();
      ctx.translate(sp.x1, sp.y1);
      if (sp.hovered || sp.nearPlayer || sp.dragging) {
        ctx.strokeStyle = sp.dragging ? "#9ef4fa" : "rgba(244, 210, 153, 0.65)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 21, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.rotate(sp.spin * 0.65);
      ctx.fillStyle = sp.angularVel > 0.35 ? pal.surfaceMid : sp.angularVel < -0.35 ? "#b85c2e" : "#8a5a2b";
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#f4d299";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(10, 0);
      ctx.moveTo(0, -10);
      ctx.lineTo(0, 10);
      ctx.stroke();
      ctx.restore();

      // Clear visual feedback: direction + keyboard/mouse prompt
      const mx = (sp.x1 + sp.x2) * 0.5;
      const my = (sp.y1 + sp.y2) * 0.5;
      ctx.save();
      ctx.font = "bold 10px Consolas, monospace";
      ctx.textAlign = "center";
      if (sp.angularVel > 0.35) {
        ctx.fillStyle = "#9ef4fa";
        ctx.fillText(`${sp.label} · ${sp.speedTier}x ↻ CW`, mx, my - 24);
      } else if (sp.angularVel < -0.35) {
        ctx.fillStyle = "#ffb46e";
        ctx.fillText(`${sp.label} · ${sp.speedTier}x ↺ CCW`, mx, my - 24);
      } else if (sp.nearPlayer || sp.hovered) {
        ctx.fillStyle = "#ffe4a8";
        ctx.fillText(`${sp.label} (${sp.speedTier}x) · [Q/E] [F] Gear · Drag/Scroll`, mx, my - 24);
      } else {
        ctx.fillStyle = "#d9b386";
        ctx.fillText(`${sp.label} (${sp.speedTier}x)`, mx, my - 24);
      }
      ctx.restore();
    }
  }

  function drawWaterParcels() {
    if (!state.waterParcels || state.waterParcels.length === 0) return;
    const pal = state.level.glazePalette;
    ctx.save();
    for (const wp of state.waterParcels) {
      for (let i = 0; i < wp.trail.length; i++) {
        const pt = wp.trail[i];
        ctx.globalAlpha = (i / wp.trail.length) * 0.4;
        ctx.fillStyle = pal.droplet;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, wp.r * (0.45 + 0.45 * (i / wp.trail.length)), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 0.95;
      const g = ctx.createRadialGradient(wp.x - 2, wp.y - 2, 1, wp.x, wp.y, wp.r);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.45, pal.surfaceBright);
      g.addColorStop(1, pal.surfaceMid);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, wp.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawUpperCistern() {
    const c = state.level.upperCistern;
    if (!c) return;
    const pal = state.level.glazePalette;

    ctx.save();
    // Stone cistern basin
    ctx.fillStyle = "rgba(24, 16, 12, 0.9)";
    roundRectPath(ctx, c.x, c.y, c.w, c.h, 6);
    ctx.fill();

    // Rising water fill inside cistern
    if (c.fill > 0.01) {
      const fillH = (c.h - 8) * c.fill;
      const fy = c.y + c.h - 4 - fillH;
      const wg = ctx.createLinearGradient(0, fy, 0, c.y + c.h);
      wg.addColorStop(0, pal.bodyTop);
      wg.addColorStop(1, pal.bodyDeep);
      ctx.fillStyle = wg;
      ctx.fillRect(c.x + 4, fy, c.w - 8, fillH);
      ctx.fillStyle = pal.surfaceBright;
      ctx.fillRect(c.x + 4, fy, c.w - 8, 3);
    }

    ctx.strokeStyle = c.fill >= 0.99 ? pal.surfaceBright : "#9e9488";
    ctx.lineWidth = 3;
    roundRectPath(ctx, c.x, c.y, c.w, c.h, 6);
    ctx.stroke();

    // Water progress bar + parcel counter above Upper Cistern
    const barW = c.w;
    const barH = 12;
    const barX = c.x;
    const barY = c.y - 24;
    ctx.fillStyle = "rgba(18, 11, 8, 0.9)";
    roundRectPath(ctx, barX, barY, barW, barH, 4);
    ctx.fill();
    if (c.fill > 0.01) {
      const bg = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      bg.addColorStop(0, pal.surfaceMid);
      bg.addColorStop(1, pal.surfaceBright);
      ctx.fillStyle = bg;
      roundRectPath(ctx, barX + 2, barY + 2, (barW - 4) * c.fill, barH - 4, 2);
      ctx.fill();
    }
    ctx.strokeStyle = "#d9a15b";
    ctx.lineWidth = 1.2;
    roundRectPath(ctx, barX, barY, barW, barH, 4);
    ctx.stroke();

    ctx.font = "bold 10px Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = c.fill >= 0.99 ? "#9ef4fa" : "#f2cf94";
    ctx.fillText(
      `PARCELS: ${c.deliveredParcels} / ${c.requiredParcels} (${Math.round(c.fill * 100)}%)`,
      c.x + c.w * 0.5,
      barY - 6
    );

    // Lower water source indicator plaque
    const vat = state.vat;
    ctx.fillStyle = "rgba(242, 207, 148, 0.85)";
    ctx.fillText("LOWER WATER SOURCE", vat.x + vat.w * 0.5, vat.y + vat.h - 10);
    ctx.restore();
  }

  function drawHazards() {
    for (const hz of state.level.hazards) {
      const pulse = 0.72 + Math.sin(state.globalTime * 6 + hz.x) * 0.28;
      // Glow underneath
      const glow = ctx.createRadialGradient(
        hz.x + hz.w * 0.5,
        hz.y + 4,
        10,
        hz.x + hz.w * 0.5,
        hz.y + 4,
        hz.w * 0.72
      );
      glow.addColorStop(0, `rgba(255, 130, 48, ${0.48 * pulse})`);
      glow.addColorStop(1, "rgba(255, 90, 24, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(hz.x - 24, hz.y - 36, hz.w + 48, 56);

      // Molten coals bar
      const core = ctx.createLinearGradient(hz.x, hz.y, hz.x, hz.y + hz.h);
      core.addColorStop(0, "#ffd485");
      core.addColorStop(0.55, "#e85c24");
      core.addColorStop(1, "#5c1b0c");
      ctx.fillStyle = core;
      roundRectPath(ctx, hz.x, hz.y, hz.w, hz.h, 3);
      ctx.fill();

      // Iron grate ribs
      ctx.fillStyle = "#2b1610";
      for (let gx = hz.x + 10; gx < hz.x + hz.w - 6; gx += 18) {
        ctx.fillRect(gx, hz.y, 4, hz.h);
      }
    }
  }

  function drawExitKilnArch() {
    const g = state.level.goal;
    const collected = state.level.seals.filter((s) => s.collected).length;
    const total = state.level.seals.length;
    const unlocked = collected === total;
    const cx = g.x + g.w * 0.5;
    const cy = g.y + g.h;

    ctx.save();
    // Outer arched brick frame
    ctx.beginPath();
    ctx.moveTo(g.x - 10, cy);
    ctx.lineTo(g.x - 10, g.y + 42);
    ctx.arc(cx, g.y + 42, g.w * 0.5 + 10, Math.PI, 0, false);
    ctx.lineTo(g.x + g.w + 10, cy);
    ctx.closePath();
    ctx.fillStyle = "#5c2f1d";
    ctx.fill();
    ctx.strokeStyle = unlocked ? "#ffd98c" : "#8f6239";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Inner portal glow
    ctx.beginPath();
    ctx.moveTo(g.x + 6, cy);
    ctx.lineTo(g.x + 6, g.y + 42);
    ctx.arc(cx, g.y + 42, g.w * 0.5 - 6, Math.PI, 0, false);
    ctx.lineTo(g.x + g.w - 6, cy);
    ctx.closePath();

    const inner = ctx.createRadialGradient(cx, g.y + 58, 6, cx, g.y + 62, 72);
    if (unlocked) {
      inner.addColorStop(0, "#fff8d9");
      inner.addColorStop(0.45, "#67e1ec");
      inner.addColorStop(1, "#1e5c6b");
    } else {
      inner.addColorStop(0, "#3b2318");
      inner.addColorStop(1, "#160d09");
    }
    ctx.fillStyle = inner;
    ctx.fill();

    // Seal pip indicator dots on arch keystone
    for (let i = 0; i < total; i++) {
      const a = Math.PI + ((i + 0.5) / total) * Math.PI;
      const px = cx + Math.cos(a) * (g.w * 0.5 + 1);
      const py = g.y + 42 + Math.sin(a) * (g.w * 0.5 + 1);
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fillStyle = i < collected ? "#7ff2fa" : "#2d1a11";
      ctx.fill();
      ctx.strokeStyle = i < collected ? "#fff6d8" : "#8f6239";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Label below arch crest
    ctx.font = "bold 10px Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = unlocked ? "#d8fcff" : "#caa780";
    ctx.fillText(unlocked ? "ENTER KILN" : `${collected}/${total} SEALS`, cx, g.y + g.h - 14);
    ctx.restore();
  }

  function drawSeals() {
    const t = state.globalTime;
    const pal = state.level.glazePalette;
    for (let i = 0; i < state.level.seals.length; i++) {
      const s = state.level.seals[i];
      if (s.collected) continue;
      const bobY = Math.sin(t * 2.8 + i * 1.4) * 5;
      const sx = s.x;
      const sy = s.y + bobY;

      // Halo glow
      const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, s.r * 2.1);
      halo.addColorStop(0, pal.glow);
      halo.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sx, sy, s.r * 2.1, 0, Math.PI * 2);
      ctx.fill();

      // Rotating brass bezel
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(t * 0.8 + i);
      ctx.strokeStyle = "#f0c882";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const r = s.r + 2;
        if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();

      // Ceramic glaze medallion core
      const core = ctx.createRadialGradient(sx - 4, sy - 4, 2, sx, sy, s.r - 2);
      core.addColorStop(0, "#ffffff");
      core.addColorStop(0.35, pal.surfaceBright);
      core.addColorStop(1, pal.surfaceMid);
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(sx, sy, s.r - 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBobbers() {
    for (const b of state.bobbers) {
      const cx = b.x + b.w * 0.5;
      const cy = b.y + b.h * 0.5;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(b.tilt);

      if (b.kind === "raft") {
        // Wooden glazed potter's float tray
        const g = ctx.createLinearGradient(0, -b.h * 0.5, 0, b.h * 0.5);
        g.addColorStop(0, "#d8925a");
        g.addColorStop(0.5, "#9c592f");
        g.addColorStop(1, "#5c3018");
        ctx.fillStyle = g;
        roundRectPath(ctx, -b.w * 0.5, -b.h * 0.5, b.w, b.h, 8);
        ctx.fill();
        ctx.strokeStyle = "#f2c896";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // Brass bands
        ctx.fillStyle = "#d9a15b";
        ctx.fillRect(-b.w * 0.36, -b.h * 0.5, 6, b.h);
        ctx.fillRect(b.w * 0.36 - 6, -b.h * 0.5, 6, b.h);
      } else {
        // Hollow terracotta test jar (buoyant Archimedes vessel)
        const g = ctx.createLinearGradient(-b.w * 0.5, 0, b.w * 0.5, 0);
        g.addColorStop(0, "#8f4528");
        g.addColorStop(0.35, "#de8f62");
        g.addColorStop(1, "#6d311a");
        ctx.fillStyle = g;
        roundRectPath(ctx, -b.w * 0.5 + 4, -b.h * 0.4, b.w - 8, b.h * 0.88, 12);
        ctx.fill();
        ctx.strokeStyle = "#f3cba0";
        ctx.lineWidth = 1.4;
        ctx.stroke();
        // Rim collar
        ctx.fillStyle = "#b8643c";
        roundRectPath(ctx, -b.w * 0.34, -b.h * 0.54, b.w * 0.68, 9, 3);
        ctx.fill();
        // Painted slip stripe
        ctx.fillStyle = "rgba(248, 232, 206, 0.72)";
        ctx.fillRect(-b.w * 0.4 + 4, -2, b.w * 0.8 - 8, 5);
      }

      ctx.restore();
    }
  }

  function drawAimPreview() {
    if (state.mode !== "playing" || !input.mouse.inside) return;
    const p = state.player;
    const ox = p.x + p.w * 0.5;
    const oy = p.y + p.h * 0.36;
    const dx = input.mouse.worldX - ox;
    const dy = input.mouse.worldY - oy;
    const angle = Math.atan2(dy, dx);
    const vx = Math.cos(angle) * PHYSICS.beadSpeed;
    const vy = Math.sin(angle) * PHYSICS.beadSpeed;

    ctx.save();
    for (let i = 1; i <= 7; i++) {
      const t = i * 0.048;
      const px = ox + vx * t;
      const py = oy + vy * t + 0.5 * PHYSICS.beadGravity * t * t;
      ctx.globalAlpha = (1 - i / 8) * 0.55;
      ctx.fillStyle = state.level.glazePalette.surfaceBright;
      ctx.beginPath();
      ctx.arc(px, py, 3.2 - i * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPlayerVessel() {
    const p = state.player;
    const cx = p.x + p.w * 0.5;
    const cy = p.y + p.h;
    const pal = state.level.glazePalette;

    // Expanding kiln pulse ring
    if (p.pulseRing > 0) {
      ctx.save();
      const rad = (1 - p.pulseRing) * 112 + 18;
      ctx.strokeStyle = p.submerged ? pal.surfaceBright : "#ffc878";
      ctx.globalAlpha = p.pulseRing * 0.78;
      ctx.lineWidth = 4 * p.pulseRing + 1;
      ctx.beginPath();
      ctx.arc(p.pulseX, p.pulseY, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(p.tilt);
    ctx.scale(p.squashX, p.squashY);

    // Subtle ground contact shadow
    if (p.grounded) {
      ctx.fillStyle = "rgba(8, 4, 2, 0.36)";
      ctx.beginPath();
      ctx.ellipse(0, 0, 19, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ceramic amphora handles
    ctx.strokeStyle = "#d9986b";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-14, -34);
    ctx.quadraticCurveTo(-24, -29, -17, -19);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(14, -34);
    ctx.quadraticCurveTo(24, -29, 17, -19);
    ctx.stroke();

    // Main bisque vessel body
    const bodyGrad = ctx.createLinearGradient(-18, -46, 18, 0);
    bodyGrad.addColorStop(0, "#f5e3c9");
    bodyGrad.addColorStop(0.45, "#dfad82");
    bodyGrad.addColorStop(1, "#945032");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(-11, 0);
    ctx.quadraticCurveTo(-20, -14, -17, -30);
    ctx.lineTo(-10, -40);
    ctx.lineTo(-13, -47);
    ctx.lineTo(13, -47);
    ctx.lineTo(10, -40);
    ctx.lineTo(17, -30);
    ctx.quadraticCurveTo(20, -14, 11, 0);
    ctx.closePath();
    ctx.fill();

    // Dynamic glaze coating clinging to the lower half of the vessel!
    if (p.glazeCoat > 0.02) {
      ctx.save();
      ctx.clip();
      const coatH = 44 * p.glazeCoat;
      const gCoat = ctx.createLinearGradient(0, -coatH, 0, 0);
      gCoat.addColorStop(0, pal.surfaceBright);
      gCoat.addColorStop(0.28, pal.surfaceMid);
      gCoat.addColorStop(1, "rgba(18, 72, 92, 0.92)");
      ctx.fillStyle = gCoat;
      ctx.globalAlpha = 0.78;
      ctx.fillRect(-24, -coatH, 48, coatH + 4);
      ctx.restore();
    }

    // Body crisp outline
    ctx.strokeStyle = "#592b18";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-11, 0);
    ctx.quadraticCurveTo(-20, -14, -17, -30);
    ctx.lineTo(-10, -40);
    ctx.lineTo(-13, -47);
    ctx.lineTo(13, -47);
    ctx.lineTo(10, -40);
    ctx.lineTo(17, -30);
    ctx.quadraticCurveTo(20, -14, 11, 0);
    ctx.closePath();
    ctx.stroke();

    // Brass Archimedes plummet collar around vessel neck
    ctx.fillStyle = "#e6b368";
    roundRectPath(ctx, -12, -41, 24, 5, 2);
    ctx.fill();
    ctx.strokeStyle = "#5e3d19";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Expressive glowing eyes glancing toward mouse aim
    const lookX = Math.cos(p.aimAngle) * 2.5;
    const lookY = Math.sin(p.aimAngle) * 1.4;
    ctx.fillStyle = "#2b160d";
    ctx.beginPath();
    ctx.ellipse(-5 + lookX * 0.7, -25 + lookY * 0.5, 3, 4.2, 0, 0, Math.PI * 2);
    ctx.ellipse(5 + lookX * 0.7, -25 + lookY * 0.5, 3, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff1c9";
    ctx.beginPath();
    ctx.arc(-5 + lookX, -26 + lookY * 0.7, 1.4, 0, Math.PI * 2);
    ctx.arc(5 + lookX, -26 + lookY * 0.7, 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Subtle specular ceramic rim highlight
    ctx.fillStyle = "rgba(255, 246, 224, 0.55)";
    ctx.beginPath();
    ctx.ellipse(-7, -18, 2.6, 8, -0.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawGlazeVatFront() {
    const vat = state.vat;
    const pal = state.level.glazePalette;
    const dx = vat.w / (vat.numCols - 1);
    const restY = vat.currentRestSurfaceY;

    // Liquid body polygon
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(vat.x, vat.y + vat.h);
    for (let i = 0; i < vat.numCols; i++) {
      const px = vat.x + i * dx;
      const py = restY + vat.cols[i].h;
      ctx.lineTo(px, py);
    }
    ctx.lineTo(vat.x + vat.w, vat.y + vat.h);
    ctx.closePath();

    const body = ctx.createLinearGradient(0, restY - 12, 0, vat.y + vat.h);
    body.addColorStop(0, pal.bodyTop);
    body.addColorStop(0.38, pal.bodyMid);
    body.addColorStop(1, pal.bodyDeep);
    ctx.fillStyle = body;
    ctx.fill();

    // Subtle submerged volumetric caustics & rising glaze bubbles
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    for (let i = 0; i < 6; i++) {
      const rx = vat.x + ((i * 112 + state.globalTime * 18) % (vat.w + 80)) - 40;
      ctx.beginPath();
      ctx.moveTo(rx, restY - 10);
      ctx.lineTo(rx + 28, restY - 10);
      ctx.lineTo(rx - 22, vat.y + vat.h);
      ctx.lineTo(rx - 54, vat.y + vat.h);
      ctx.closePath();
      ctx.fill();
    }

    for (const b of state.vatBubbles) {
      ctx.globalAlpha = b.alpha;
      ctx.strokeStyle = pal.surfaceBright;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.32, b.y - b.r * 0.32, b.r * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // Falling menu glaze droplets creating real surface splashes
    for (const d of state.ambientDrops) {
      const g = ctx.createRadialGradient(d.x - 1, d.y - 2, 1, d.x, d.y, d.r + 1);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.45, pal.surfaceBright);
      g.addColorStop(1, pal.surfaceMid);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y - d.r * 1.9);
      ctx.quadraticCurveTo(d.x + d.r * 1.2, d.y, d.x, d.y + d.r);
      ctx.quadraticCurveTo(d.x - d.r * 1.2, d.y, d.x, d.y - d.r * 1.9);
      ctx.fill();
    }

    // Specular meniscus wave ribbon along top surface
    ctx.beginPath();
    for (let i = 0; i < vat.numCols; i++) {
      const px = vat.x + i * dx;
      const py = restY + vat.cols[i].h;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = pal.surfaceBright;
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Etched baseline datum line (original rest height before displacement)
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = "rgba(242, 207, 148, 0.34)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(vat.x + 8, vat.baseSurfaceY);
    ctx.lineTo(vat.x + vat.w - 8, vat.baseSurfaceY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }

  function drawDisplacementGauge() {
    const vat = state.vat;
    const gx = vat.x + 14;
    const topY = vat.baseSurfaceY - vat.maxRise - 6;
    const botY = vat.baseSurfaceY + 18;

    ctx.save();
    // Brass vertical ruler bar mounted neatly on inner vat wall
    ctx.fillStyle = "rgba(38, 22, 14, 0.88)";
    roundRectPath(ctx, gx - 5, topY, 10, botY - topY, 3);
    ctx.fill();
    ctx.strokeStyle = "#d9a15b";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Graduation ticks
    ctx.strokeStyle = "#f2cf94";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const ty = lerp(vat.baseSurfaceY, vat.baseSurfaceY - vat.maxRise, i / 4);
      ctx.beginPath();
      ctx.moveTo(gx - 4, ty);
      ctx.lineTo(gx + 4, ty);
      ctx.stroke();
    }

    // Sliding Archimedes pointer needle tracking exact displaced glaze height
    const py = vat.currentRestSurfaceY;
    ctx.fillStyle = state.level.glazePalette.surfaceBright;
    ctx.beginPath();
    ctx.moveTo(gx + 6, py);
    ctx.lineTo(gx + 15, py - 5);
    ctx.lineTo(gx + 15, py + 5);
    ctx.closePath();
    ctx.fill();

    ctx.font = "bold 10px Consolas, monospace";
    ctx.textAlign = "left";
    ctx.fillStyle = "#f2cf94";
    ctx.fillText(`Δh +${vat.displacedPixels.toFixed(0)}`, gx + 19, py + 3);
    ctx.restore();
  }

  function drawBeads() {
    const pal = state.level.glazePalette;
    for (const b of state.beads) {
      // Motion trail
      for (let i = 0; i < b.trail.length; i++) {
        const pt = b.trail[i];
        const a = (i / b.trail.length) * 0.45;
        ctx.fillStyle = pal.droplet;
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, b.r * (0.4 + 0.55 * (i / b.trail.length)), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      const grad = ctx.createRadialGradient(b.x - 2, b.y - 2, 1, b.x, b.y, b.r);
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.45, pal.surfaceBright);
      grad.addColorStop(1, pal.surfaceMid);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawParticles() {
    for (const pt of state.particles) {
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawAmbientEmbers() {
    for (const e of state.embers) {
      ctx.globalAlpha = e.alpha * (0.7 + Math.sin(e.phase * 2) * 0.3);
      ctx.fillStyle = e.kind === "glaze" ? state.level.glazePalette.surfaceBright : "#ffae62";
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawFloatingTexts() {
    ctx.save();
    ctx.font = "bold 12px Consolas, monospace";
    ctx.textAlign = "center";
    for (const ft of state.floatingTexts) {
      ctx.globalAlpha = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.fillStyle = "rgba(18, 10, 6, 0.8)";
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }

  function drawLevel1Tutorial() {
    const c = state.level.upperCistern;
    const p1 = state.level.screwPumps && state.level.screwPumps[0];
    const delivered = c ? c.deliveredParcels : 0;
    const required = c ? c.requiredParcels : 12;

    let hint = "Step 1: Walk to SCREW-PUMP I and hold [E] (or drag crank) clockwise!";
    if (delivered >= required) {
      hint = "Cistern Full! Firing complete!";
    } else if (delivered > 0 || (p1 && p1.active)) {
      hint = `Step 2: Keep rotating clockwise to deliver ${required} water parcels (${delivered}/${required})!`;
    }

    ctx.save();
    ctx.fillStyle = "rgba(18, 11, 8, 0.84)";
    roundRectPath(ctx, 48, 18, 520, 86, 10);
    ctx.fill();
    ctx.strokeStyle = "rgba(217, 161, 91, 0.55)";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.font = "bold 11px Consolas, monospace";
    ctx.fillStyle = "#9ef4fa";
    ctx.fillText(`OBJECTIVE: Fill Upper Cistern (${delivered} / ${required} Water Parcels)`, 64, 40);

    ctx.font = "11px Consolas, monospace";
    ctx.fillStyle = "#f2cf94";
    ctx.fillText("CONTROLS: [A/D] Move · [Space] Jump · [E/Q] Rotate Pump · [Drag/Scroll]", 64, 62);

    ctx.fillStyle = "#ffe8c2";
    ctx.fillText(hint, 64, 84);
    ctx.restore();
  }

  function drawLevel2ObjectiveHUD() {
    const c = state.level.upperCistern;
    if (!c) return;
    const delivered = c.deliveredParcels;
    const required = c.requiredParcels;
    const inTransit = state.waterParcels ? state.waterParcels.length : 0;
    const lost = state.level.evaporatedParcels || 0;
    const pumps = state.level.screwPumps || [];
    const allPumpsActive = pumps.length > 0 && pumps.every((sp) => sp.angularVel > 0.35);
    const surgeActive = state.level.id === 3 && (state.elapsedTime % 14) < 6;

    ctx.save();
    ctx.fillStyle = "rgba(18, 11, 8, 0.86)";
    roundRectPath(ctx, 48, 18, 490, 88, 10);
    ctx.fill();
    ctx.strokeStyle = allPumpsActive ? "rgba(158, 251, 224, 0.72)" : "rgba(169, 212, 255, 0.52)";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.font = "bold 11px Consolas, monospace";
    ctx.fillStyle = state.level.id === 3 ? "#9efbe0" : "#a9d4ff";
    ctx.fillText(
      state.level.id === 3
        ? `THE KILN AWAKENING: Fill Cistern (${delivered}/${required}) · ${surgeActive ? "SURGE 1.25x!" : "STEADY"}`
        : `OBJECTIVE: Transport ${required} Water Parcels (Avoid Thermal Cracks!)`,
      64,
      40
    );

    ctx.font = "11px Consolas, monospace";
    ctx.fillStyle = "#f2cf94";
    ctx.fillText(
      `DELIVERED: ${delivered}/${required}   TRANSIT: ${inTransit}   LOST: ${lost}   SYNC: ${allPumpsActive ? "ON" : "IDLE"}`,
      64,
      62
    );

    // Real-time cistern progress bar
    const bx = 64;
    const by = 74;
    const bw = 360;
    const bh = 12;
    ctx.fillStyle = "rgba(12, 8, 6, 0.9)";
    roundRectPath(ctx, bx, by, bw, bh, 4);
    ctx.fill();
    if (c.fill > 0.01) {
      ctx.fillStyle = state.level.glazePalette.surfaceBright;
      roundRectPath(ctx, bx + 2, by + 2, (bw - 4) * c.fill, bh - 4, 2);
      ctx.fill();
    }
    ctx.strokeStyle = "#d9a15b";
    ctx.lineWidth = 1;
    roundRectPath(ctx, bx, by, bw, bh, 4);
    ctx.stroke();

    ctx.fillStyle = "#e8f4ff";
    ctx.fillText(`${Math.round(c.fill * 100)}%`, bx + bw + 12, by + 10);
    ctx.restore();
  }

  function getSpotlightVisibility(wx, wy) {
    if (!state.level || !state.level.spotlightEnabled || !state.level.spotlight) return 1;
    const sp = state.level.spotlight;
    const dx = wx - sp.x;
    const dy = wy - sp.y;
    const dist = Math.hypot(dx, dy);
    if (dist > sp.range) return 0.12;
    let diff = Math.atan2(dy, dx) - sp.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const absDiff = Math.abs(diff);
    const inner = sp.spread * 0.72;
    const outer = sp.spread * 1.15;
    if (absDiff <= inner) return 1;
    if (absDiff >= outer) return 0.15;
    return lerp(1, 0.15, (absDiff - inner) / (outer - inner));
  }

  function drawSpotlightMask() {
    const sp = state.level.spotlight;
    if (!sp) return;

    ctx.save();
    // Darken areas outside the rotating spotlight cone using even-odd fill rule
    ctx.beginPath();
    ctx.rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    ctx.moveTo(sp.x, sp.y);
    ctx.arc(sp.x, sp.y, sp.range, sp.angle - sp.spread * 1.12, sp.angle + sp.spread * 1.12, false);
    ctx.closePath();
    ctx.fillStyle = "rgba(7, 4, 3, 0.84)";
    ctx.fill("evenodd");

    // Soft feathered edge inside the spotlight cone for smooth lighting transitions
    const feather = ctx.createRadialGradient(sp.x, sp.y, 18, sp.x, sp.y, sp.range * 0.92);
    feather.addColorStop(0, "rgba(255, 224, 158, 0.24)");
    feather.addColorStop(0.55, "rgba(255, 178, 96, 0.08)");
    feather.addColorStop(1, "rgba(7, 4, 3, 0.45)");
    ctx.fillStyle = feather;
    ctx.beginPath();
    ctx.moveTo(sp.x, sp.y);
    ctx.arc(sp.x, sp.y, sp.range, sp.angle - sp.spread * 1.12, sp.angle + sp.spread * 1.12, false);
    ctx.closePath();
    ctx.fill();

    // Fair gameplay cues: subtle emissive outlines for pumps, parcels, and active hazards
    for (const spump of state.level.screwPumps || []) {
      const vis = getSpotlightVisibility(spump.x1, spump.y1);
      ctx.strokeStyle = `rgba(158, 244, 250, ${0.22 + vis * 0.45})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(spump.x1, spump.y1, 18, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const wp of state.waterParcels || []) {
      const vis = getSpotlightVisibility(wp.x, wp.y);
      ctx.fillStyle = `rgba(158, 244, 250, ${0.25 + vis * 0.55})`;
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, wp.r * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const tc of state.level.thermalCrackStates || []) {
      if (tc.phase === "dormant" || tc.pts.length === 0) continue;
      const vis = getSpotlightVisibility(tc.pts[0].x, tc.pts[0].y);
      ctx.strokeStyle =
        tc.phase === "warning"
          ? `rgba(255, 200, 90, ${0.35 + vis * 0.45})`
          : `rgba(255, 96, 40, ${0.4 + vis * 0.5})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tc.pts[0].x, tc.pts[0].y, 12, 0, Math.PI * 2);
      ctx.stroke();

      if (vis > 0.45) {
        ctx.font = "bold 10px Consolas, monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = tc.phase === "warning" ? "#ffd275" : "#ff8844";
        ctx.fillText(tc.phase === "warning" ? "⚠ CRACK" : "🔥 ACTIVE", tc.pts[0].x, tc.pts[0].y - 16);
      }
    }

    // Light source brass housing
    ctx.fillStyle = "#f2cf94";
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawKilnVignette() {
    const v = ctx.createRadialGradient(
      WORLD_WIDTH * 0.5,
      WORLD_HEIGHT * 0.48,
      WORLD_WIDTH * 0.28,
      WORLD_WIDTH * 0.5,
      WORLD_HEIGHT * 0.5,
      WORLD_WIDTH * 0.68
    );
    v.addColorStop(0, "rgba(0,0,0,0)");
    v.addColorStop(1, "rgba(10, 6, 4, 0.52)");
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  }

  function drawMouseReticle() {
    const mx = input.mouse.worldX;
    const my = input.mouse.worldY;
    ctx.save();
    ctx.translate(mx, my);
    ctx.strokeStyle = "rgba(242, 207, 148, 0.85)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 13, Math.sin(a) * 13);
      ctx.lineTo(Math.cos(a) * 6, Math.sin(a) * 6);
      ctx.stroke();
    }
    ctx.fillStyle = state.level.glazePalette.surfaceBright;
    ctx.beginPath();
    ctx.arc(0, 0, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawDebugOverlay() {
    const p = state.player;
    const vat = state.vat;

    ctx.save();
    // Subtle 64px world grid
    ctx.strokeStyle = "rgba(140, 232, 240, 0.08)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= WORLD_WIDTH; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, WORLD_HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y <= WORLD_HEIGHT; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD_WIDTH, y);
      ctx.stroke();
    }

    // Platform AABBs
    for (const plat of state.level.platforms) {
      ctx.strokeStyle = plat.oneWay ? "rgba(255, 214, 102, 0.85)" : "rgba(110, 235, 140, 0.72)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(plat.x + 0.5, plat.y + 0.5, plat.w - 1, plat.h - 1);
    }

    // Fluid volume box
    ctx.strokeStyle = "rgba(76, 224, 245, 0.9)";
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(vat.x, vat.currentRestSurfaceY, vat.w, vat.y + vat.h - vat.currentRestSurfaceY);
    ctx.setLineDash([]);

    // Player collider + velocity vector
    ctx.strokeStyle = p.submerged ? "#78f3ff" : "#ff8e52";
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x, p.y, p.w, p.h);

    const cx = p.x + p.w * 0.5;
    const cy = p.y + p.h * 0.5;
    ctx.strokeStyle = "#fff09c";
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + p.vx * 0.18, cy + p.vy * 0.18);
    ctx.stroke();

    // Active collision contact normals
    for (const c of state.contacts) {
      ctx.fillStyle = "#ff5c7c";
      ctx.beginPath();
      ctx.arc(c.x, c.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ff5c7c";
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x + c.nx * 20, c.y + c.ny * 20);
      ctx.stroke();
    }

    // On-canvas telemetry card
    ctx.fillStyle = "rgba(12, 8, 6, 0.84)";
    roundRectPath(ctx, 18, 18, 268, 148, 8);
    ctx.fill();
    ctx.strokeStyle = "rgba(70, 182, 194, 0.7)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.font = "11px Consolas, monospace";
    ctx.fillStyle = "#9ef2fa";
    const lines = [
      `MODE: ${state.mode.toUpperCase()}  |  LEVEL: ${state.level.id} (${state.level.roman})`,
      `PLAYER: (${p.x.toFixed(1)}, ${p.y.toFixed(1)})  STATE: ${p.actionState}`,
      `VEL: (${p.vx.toFixed(0)}, ${p.vy.toFixed(0)})  GROUND: ${p.grounded}`,
      `SUBMERGED: ${p.submerged}  RATIO: ${(p.submersionRatio * 100).toFixed(0)}%`,
      `GLAZE COAT: ${(p.glazeCoat * 100).toFixed(0)}%  Δh: +${vat.displacedPixels.toFixed(1)}px`,
      `MOUSE: (${Math.round(input.mouse.worldX)}, ${Math.round(input.mouse.worldY)})  AIM: ${(p.aimAngle * 57.3).toFixed(0)}°`,
      `CONTACTS: ${state.contacts.length}  BEADS: ${state.beads.length}  FPS: ${state.fps}`,
    ];
    lines.forEach((line, idx) => {
      ctx.fillText(line, 30, 38 + idx * 19);
    });
    ctx.restore();
  }

  // =========================================================================
  // 14. RESPONSIVE CANVAS SIZING (Sharp DPR + 16:9 Aspect Framing)
  // =========================================================================
  function resizeCanvas() {
    const rect = canvasMount.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const targetAspect = WORLD_WIDTH / WORLD_HEIGHT;
    const containerAspect = rect.width / rect.height;

    let cssW;
    let cssH;
    if (containerAspect > targetAspect) {
      cssH = rect.height;
      cssW = cssH * targetAspect;
    } else {
      cssW = rect.width;
      cssH = cssW / targetAspect;
    }

    canvas.style.width = `${Math.floor(cssW)}px`;
    canvas.style.height = `${Math.floor(cssH)}px`;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const backingW = Math.round(WORLD_WIDTH * dpr);
    const backingH = Math.round(WORLD_HEIGHT * dpr);
    if (canvas.width !== backingW || canvas.height !== backingH) {
      canvas.width = backingW;
      canvas.height = backingH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // =========================================================================
  // 15. MAIN GAME LOOP (Fixed Timestep Accumulator)
  // =========================================================================
  function gameLoop(timestamp) {
    if (!state.lastFrameTime) state.lastFrameTime = timestamp;
    let frameDt = (timestamp - state.lastFrameTime) / 1000;
    state.lastFrameTime = timestamp;
    frameDt = clamp(frameDt, 0, MAX_FRAME_DT);

    // FPS counter
    state.fpsFrames++;
    state.fpsTimer += frameDt;
    if (state.fpsTimer >= 0.4) {
      state.fps = Math.round(state.fpsFrames / state.fpsTimer);
      state.fpsFrames = 0;
      state.fpsTimer = 0;
      ui.statusFps.textContent = `${state.fps} FPS`;
    }

    state.accumulator += frameDt;
    while (state.accumulator >= FIXED_DT) {
      stepSimulation(FIXED_DT);
      input.endFrame();
      state.accumulator -= FIXED_DT;
    }

    render();

    // Update lightweight footer/HUD readouts
    ui.statusCoords.textContent = `X ${Math.round(state.player.x)} · Y ${Math.round(state.player.y)}`;
    syncUI();

    requestAnimationFrame(gameLoop);
  }

  // =========================================================================
  // 16. UI BUTTON WIRING
  // =========================================================================
  function enterGameplay(resetChamber = false) {
    audio.unlock();
    if (resetChamber) {
      loadLevel(state.levelIndex, false);
    }
    state.vat.splashAt(state.vat.x + state.vat.w * 0.5, 190, 4);
    audio.startChime();
    setMenuView("home");
    setMode("playing");
    syncUI();
    canvas.focus({ preventScroll: true });
  }

  function returnToMainMenu(view = "home") {
    audio.unlock();
    audio.uiClick();
    setMenuView(view);
    setMode("title");
    syncUI();
  }

  function toggleSound() {
    audio.toggle();
    if (audio.enabled) {
      audio.unlock();
      audio.uiClick();
    }
    syncUI();
  }

  function bindUI() {
    // Main Menu Home buttons
    ui.btnPlay.addEventListener("click", () => enterGameplay(false));
    ui.btnOpenLevels.addEventListener("click", () => {
      audio.unlock();
      audio.uiClick();
      setMenuView("levels");
    });
    ui.btnOpenInstructions.addEventListener("click", () => {
      audio.unlock();
      audio.uiClick();
      setMenuView("instructions");
    });
    ui.btnMenuSound.addEventListener("click", toggleSound);
    if (ui.btnMenuBgm) {
      ui.btnMenuBgm.addEventListener("click", () => {
        audio.toggleBGM();
        audio.uiClick();
        syncUI();
      });
    }
    ui.btnMenuRestart.addEventListener("click", () => enterGameplay(true));
    ui.btnTitleDebug.addEventListener("click", () => {
      state.debugGrid = true;
      enterGameplay(false);
    });

    // Level Selection cards & hover preview
    const levelCards = ui.overlayTitle.querySelectorAll(".level-card");
    levelCards.forEach((card) => {
      const idx = Number(card.getAttribute("data-level-index"));
      card.addEventListener("mouseenter", () => {
        if (state.levelIndex !== idx) {
          loadLevel(idx, true);
        }
      });
      card.addEventListener("click", () => {
        audio.unlock();
        loadLevel(idx, false);
        enterGameplay(false);
      });
    });

    ui.btnLevelsBack.addEventListener("click", () => {
      audio.uiClick();
      setMenuView("home");
    });
    ui.btnLevelsPlay.addEventListener("click", () => enterGameplay(false));

    ui.btnInstructionsBack.addEventListener("click", () => {
      audio.uiClick();
      setMenuView("home");
    });
    ui.btnInstructionsPlay.addEventListener("click", () => enterGameplay(false));

    // Clicking empty menu backdrop gently ripples the animated kiln glaze vat
    ui.overlayTitle.addEventListener("pointerdown", (e) => {
      if (e.target === ui.overlayTitle || e.target.classList.contains("menu-views-stage")) {
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0) {
          const wx = clamp(((e.clientX - rect.left) / rect.width) * WORLD_WIDTH, state.vat.x + 12, state.vat.x + state.vat.w - 12);
          state.vat.splashAt(wx, 180, 3);
          audio.unlock();
          audio.splash(0.35);
        }
      }
    });

    // Pause Overlay buttons
    ui.btnResume.addEventListener("click", () => {
      audio.uiClick();
      setMode("playing");
      canvas.focus({ preventScroll: true });
    });
    ui.btnPauseLevels.addEventListener("click", () => returnToMainMenu("levels"));
    ui.btnPauseInstructions.addEventListener("click", () => returnToMainMenu("instructions"));
    ui.btnPauseSound.addEventListener("click", toggleSound);
    ui.btnPauseReset.addEventListener("click", () => enterGameplay(true));
    ui.btnPauseMenu.addEventListener("click", () => returnToMainMenu("home"));

    // HUD Bar buttons
    ui.btnMenuHome.addEventListener("click", () => returnToMainMenu("home"));
    ui.btnReset.addEventListener("click", () => enterGameplay(true));
    ui.btnPause.addEventListener("click", () => {
      audio.uiClick();
      if (state.mode === "playing") setMode("paused");
      else if (state.mode === "paused") setMode("playing");
      else if (state.mode === "title") enterGameplay(false);
    });
    ui.btnDebug.addEventListener("click", () => {
      state.debugGrid = !state.debugGrid;
      audio.uiClick();
      syncUI();
      canvas.focus({ preventScroll: true });
    });
    ui.btnAudio.addEventListener("click", toggleSound);
    if (ui.btnBgm) {
      ui.btnBgm.addEventListener("click", () => {
        audio.toggleBGM();
        audio.uiClick();
        syncUI();
      });
    }
    ui.btnChamber.addEventListener("click", () => {
      audio.unlock();
      loadLevel(state.levelIndex + 1, false);
      enterGameplay(false);
    });

    // Level Complete & Level Failed buttons
    ui.btnNext.addEventListener("click", () => {
      loadLevel(state.levelIndex + 1, false);
      enterGameplay(false);
    });
    ui.btnReplay.addEventListener("click", () => enterGameplay(true));
    ui.btnCompleteMenu.addEventListener("click", () => returnToMainMenu("home"));
    if (ui.btnFailRetry) {
      ui.btnFailRetry.addEventListener("click", () => enterGameplay(true));
    }
    if (ui.btnFailMenu) {
      ui.btnFailMenu.addEventListener("click", () => returnToMainMenu("home"));
    }

    if (typeof ResizeObserver !== "undefined") {
      new ResizeObserver(resizeCanvas).observe(canvasMount);
    }
    window.addEventListener("resize", resizeCanvas);
  }

  // =========================================================================
  // 17. BOOTSTRAP
  // =========================================================================
  initAmbientEmbers();
  loadLevel(0, true);
  setMode("title");
  bindUI();
  resizeCanvas();
  requestAnimationFrame(gameLoop);
})();
