window.HorrorEngine = (() => {
  let active = false;
  let muted = false;
  let stressLevel = 0;
  let timers = [];
  let heartbeatTimer = null;
  let idleInterval = null;
  let lastActivity = Date.now();
  let lightRadius = 165;
  let pointerX = window.innerWidth / 2;
  let pointerY = window.innerHeight * 0.45;

  let flashlightEl = null;
  let vignetteEl = null;
  let audioCtx = null;

  // Callbacks från app.js
  let showToastFn = null;
  let getActiveRowFn = null;
  let getCurrentInputFn = null;

  // Spökskrivning
  let ghostTypingActive = false;
  let ghostTimers = [];

  const IDLE_WHISPERS = [
    "WHY DID YOU STOP?",
    "THE BATTERY IS DYING.",
    "IT HEARS YOU THINKING.",
    "DON'T LET THE LIGHT DIE.",
    "SOMETHING IS IN THE DARK."
  ];

  const BAD_GUESS_WHISPERS = [
    "NOT EVEN CLOSE.",
    "YOU'RE WASTING LIGHT.",
    "THAT LETTER IS DEAD.",
    "IT LIKES WHEN YOU MISS."
  ];

  const GLITCH_TITLES = ["ALONE", "TRAPPED", "BEHIND", "RUN", "WATCHED", "DARK"];
  const GHOST_WORDS = ["HELP", "RUN", "STOP", "LEAVE", "HIDE", "LOOK"];

  function randMs(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function clearAllTimers() {
    timers.forEach(t => clearTimeout(t));
    timers = [];
    if (heartbeatTimer) { clearTimeout(heartbeatTimer); heartbeatTimer = null; }
    if (idleInterval) { clearInterval(idleInterval); idleInterval = null; }
    clearGhostTyping();
  }

  // --- Ljud (Web Audio API) & Vibration ---
  function ensureAudio() {
    if (muted) return null;
    if (!audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      audioCtx = new AudioContext();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playThump(ctx, time, freqStart, freqEnd, gainPeak) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freqStart, time);
    osc.frequency.exponentialRampToValueAtTime(freqEnd, time + 0.14);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(gainPeak, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(time);
    osc.stop(time + 0.2);
  }

  function playHeartbeat() {
    if (!active || muted) return;
    const ctx = ensureAudio();
    if (ctx) {
      const now = ctx.currentTime;
      const vol = 0.16 + stressLevel * 0.055; // Starkare vid högre stress
      playThump(ctx, now, 62, 28, vol);
      playThump(ctx, now + 0.22, 52, 24, vol * 0.72);
    }

    // Haptics för Android (ignoreras tyst på iOS/dator)
    try {
      if (navigator.vibrate) {
        navigator.vibrate([75, 110, 50]);
      }
    } catch (_) {}
  }

  function playFlickerBuzz() {
    if (!active || muted) return;
    const ctx = ensureAudio();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(110, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.035, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  function scheduleHeartbeat() {
    if (!active) return;
    const intervals = [2600, 2150, 1750, 1300, 920, 640];
    const delay = intervals[Math.min(stressLevel, intervals.length - 1)];

    heartbeatTimer = setTimeout(() => {
      if (!active) return;
      playHeartbeat();
      scheduleHeartbeat();
    }, delay);
  }

  // --- Ficklampa & Aktivitet ---
  function updateLightStyle() {
    if (!flashlightEl) return;
    flashlightEl.style.setProperty("--hx", `${pointerX}px`);
    flashlightEl.style.setProperty("--hy", `${pointerY}px`);
    flashlightEl.style.setProperty("--hr", `${lightRadius}px`);
  }

  function registerActivity() {
    lastActivity = Date.now();
    if (lightRadius < 165) {
      lightRadius = 165;
      updateLightStyle();
    }
    if (ghostTypingActive) {
      clearGhostTyping();
    }
  }

  function onPointer(e) {
    if (!active) return;
    ensureAudio(); // Låser upp ljudet på iOS vid första trycket

    if (e.touches && e.touches.length > 0) {
      pointerX = e.touches[0].clientX;
      pointerY = e.touches[0].clientY;
    } else if (typeof e.clientX === "number") {
      pointerX = e.clientX;
      pointerY = e.clientY;
    }

    registerActivity();
    updateLightStyle();
    updateShyEyes();
  }

  // --- Skygga ögon ---
  function updateShyEyes() {
    document.querySelectorAll(".horror-eyes:not(.shut)").forEach(eyes => {
      const rect = eyes.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = pointerX - cx;
      const dy = pointerY - cy;
      const dist = Math.hypot(dx, dy);

      // Lyser man direkt på ögonen stänger de sig och flyr
      if (dist < 95) {
        eyes.classList.add("shut");
        setTimeout(() => eyes.remove(), 260);
        return;
      }

      // Pupillerna tittar mot ljuskäglan
      const angle = Math.atan2(dy, dx);
      const px = Math.cos(angle) * 3.5;
      const py = Math.sin(angle) * 1.8;
      eyes.querySelectorAll(".eye-pupil").forEach(p => {
        p.style.transform = `translate(${px}px, ${py}px)`;
      });
    });
  }

  function spawnEyes() {
    const eyes = document.createElement("div");
    eyes.className = "horror-eyes";
    eyes.innerHTML = `
      <span class="eye"><span class="eye-pupil"></span></span>
      <span class="eye"><span class="eye-pupil"></span></span>
    `;

    const left = 15 + Math.random() * 70;
    const top = 18 + Math.random() * 55;
    eyes.style.left = `${left}%`;
    eyes.style.top = `${top}%`;

    document.body.appendChild(eyes);
    updateShyEyes();

    const removeTimer = setTimeout(() => eyes.remove(), 3400);
    timers.push(removeTimer);
  }

  function scheduleEyes() {
    if (!active) return;
    const t = setTimeout(() => {
      if (!active) return;
      spawnEyes();
      scheduleEyes();
    }, randMs(6500, 14000));
    timers.push(t);
  }

  // --- Spökskrivning ---
  function clearGhostTyping() {
    ghostTimers.forEach(t => clearTimeout(t));
    ghostTimers = [];
    ghostTypingActive = false;

    document.querySelectorAll(".tile-letter.ghost-letter").forEach(el => {
      el.textContent = "";
      el.classList.remove("ghost-letter");
    });
  }

  function triggerGhostTyping() {
    if (!active || ghostTypingActive) return;
    if (!getActiveRowFn || !getCurrentInputFn) return;
    if (getCurrentInputFn().length > 0) return;

    const rowIndex = getActiveRowFn();
    const rowEl = document.querySelector(`.row[data-row="${rowIndex}"]`);
    if (!rowEl) return;

    const letters = [...rowEl.querySelectorAll(".tile-letter")];
    const word = GHOST_WORDS[Math.floor(Math.random() * GHOST_WORDS.length)];
    ghostTypingActive = true;

    [...word].forEach((ch, i) => {
      const t = setTimeout(() => {
        if (!active || !ghostTypingActive || getCurrentInputFn().length > 0) {
          clearGhostTyping();
          return;
        }
        if (letters[i]) {
          letters[i].textContent = ch;
          letters[i].classList.add("ghost-letter");
        }
      }, i * 420);
      ghostTimers.push(t);
    });

    const clearT = setTimeout(() => clearGhostTyping(), word.length * 420 + 1800);
    ghostTimers.push(clearT);
  }

  // --- Flimmer & Subliminal rubrik-glitch ---
  function scheduleFlicker() {
    if (!active) return;
    const t = setTimeout(() => {
      if (!active) return;
      const appEl = document.getElementById("app");
      const titleEl = document.querySelector(".title");
      const origTitle = titleEl ? titleEl.textContent : "UÖRDL";

      appEl.classList.add("horror-flicker");
      playFlickerBuzz();

      if (titleEl && Math.random() < 0.65) {
        titleEl.textContent = GLITCH_TITLES[Math.floor(Math.random() * GLITCH_TITLES.length)];
      }

      const off = setTimeout(() => {
        appEl.classList.remove("horror-flicker");
        if (titleEl) titleEl.textContent = origTitle;
        scheduleFlicker();
      }, randMs(150, 320));
      timers.push(off);
    }, randMs(5000, 12500));
    timers.push(t);
  }

  // --- Glappande tangenter ---
  function scheduleKeyGlitch() {
    if (!active) return;
    const t = setTimeout(() => {
      if (!active) return;
      const keys = [...document.querySelectorAll(".keyboard .key:not(.wide)")];
      if (keys.length > 0) {
        const keyEl = keys[Math.floor(Math.random() * keys.length)];
        const orig = keyEl.textContent;
        keyEl.textContent = "👁️";
        keyEl.classList.add("key-glitch");

        const revert = setTimeout(() => {
          keyEl.textContent = orig;
          keyEl.classList.remove("key-glitch");
        }, randMs(350, 750));
        timers.push(revert);
      }
      scheduleKeyGlitch();
    }, randMs(4500, 10000));
    timers.push(t);
  }

  // --- Idle-loop (döende ficklampa, spökskrivning & tvekan-viskningar) ---
  function startIdleLoop() {
    idleInterval = setInterval(() => {
      if (!active) return;
      const idleMs = Date.now() - lastActivity;

      if (idleMs > 2500 && lightRadius > 75) {
        lightRadius = Math.max(75, lightRadius - 4);
        updateLightStyle();
      }

      if (idleMs > 6500 && !ghostTypingActive && Math.random() < 0.28) {
        triggerGhostTyping();
      }

      if (idleMs > 9000 && showToastFn && Math.random() < 0.14) {
        const msg = IDLE_WHISPERS[Math.floor(Math.random() * IDLE_WHISPERS.length)];
        showToastFn(msg, 2000, "horror-toast");
        lastActivity = Date.now() - 4000; // Undvik spam
      }
    }, 300);
  }

  function createOverlays() {
    vignetteEl = document.createElement("div");
    vignetteEl.id = "horror-vignette";
    document.body.appendChild(vignetteEl);

    flashlightEl = document.createElement("div");
    flashlightEl.id = "horror-flashlight";
    updateLightStyle();
    document.body.appendChild(flashlightEl);
  }

  function removeOverlays() {
    if (flashlightEl) { flashlightEl.remove(); flashlightEl = null; }
    if (vignetteEl) { vignetteEl.remove(); vignetteEl = null; }
    document.querySelectorAll(".horror-eyes").forEach(el => el.remove());
  }

  function updateStress(guessCount) {
    stressLevel = Math.min(5, Math.max(0, guessCount));
    if (!active || !vignetteEl) return;
    vignetteEl.dataset.stress = String(stressLevel);

    const boardEl = document.getElementById("board");
    if (boardEl) {
      boardEl.classList.toggle("horror-tremble", guessCount >= 4);
    }
  }

  function updateAudioButton() {
    const btn = document.getElementById("btn-horror-audio");
    if (!btn) return;
    btn.classList.toggle("hidden", !active);
    btn.textContent = muted ? "🔇" : "🔊";
  }

  return {
    start(existingGuesses = 0, callbacks = {}) {
      this.stop();
      active = true;
      showToastFn = callbacks.showToast || null;
      getActiveRowFn = callbacks.getActiveRow || null;
      getCurrentInputFn = callbacks.getCurrentInput || null;
      lastActivity = Date.now();
      lightRadius = 165;

      document.body.classList.add("horror-mode");
      createOverlays();
      updateStress(existingGuesses);
      updateAudioButton();

      window.addEventListener("pointerdown", onPointer, { passive: true });
      window.addEventListener("pointermove", onPointer, { passive: true });
      window.addEventListener("touchstart", onPointer, { passive: true });
      window.addEventListener("touchmove", onPointer, { passive: true });

      scheduleFlicker();
      scheduleEyes();
      scheduleKeyGlitch();
      scheduleHeartbeat();
      startIdleLoop();
    },

    stop() {
      active = false;
      clearAllTimers();
      removeOverlays();
      document.body.classList.remove("horror-mode");

      const appEl = document.getElementById("app");
      if (appEl) appEl.classList.remove("horror-flicker");

      const boardEl = document.getElementById("board");
      if (boardEl) boardEl.classList.remove("horror-tremble");

      const titleEl = document.querySelector(".title");
      if (titleEl) titleEl.textContent = "UÖRDL";

      updateAudioButton();

      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("touchstart", onPointer);
      window.removeEventListener("touchmove", onPointer);
    },

    onUserInput() {
      if (!active) return;
      ensureAudio();
      registerActivity();
    },

    toggleMute() {
      muted = !muted;
      if (!muted) ensureAudio();
      updateAudioButton();
    },

    onGuessSubmitted(guessCount, evals = []) {
      if (!active) return;
      updateStress(guessCount);

      if (!showToastFn) return;
      const hits = evals.filter(e => e === "correct" || e === "present").length;

      if (guessCount === 5) {
        showToastFn("LAST CHANCE. DON'T MISS.", 2400, "horror-toast");
      } else if (guessCount === 4) {
        showToastFn("IT'S IN THE GRID NOW.", 2100, "horror-toast");
      } else if (hits === 0) {
        const msg = BAD_GUESS_WHISPERS[Math.floor(Math.random() * BAD_GUESS_WHISPERS.length)];
        showToastFn(msg, 2000, "horror-toast");
      }
    }
  };
})();
