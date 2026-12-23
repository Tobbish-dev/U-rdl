window.MadnessEngine = (() => {
  let active = false;
  let timers = [];
  let onShuffleCallback = null;
  let guessCount = 0;

  // Vilda men läsbara teman för bakgrund, text och FELAKTIGA bokstäver
  const CHAOS_THEMES = [
    { bg: "#1a0b2e", surface: "#2b124c", text: "#ffea00", absent: "#4a2545", key: "#6d28d9" },
    { bg: "#042f2e", surface: "#115e59", text: "#fda4af", absent: "#134e4a", key: "#0f766e" },
    { bg: "#3b0764", surface: "#581c87", text: "#67e8f9", absent: "#4c1d95", key: "#7e22ce" },
    { bg: "#450a0a", surface: "#7f1d1d", text: "#fef08a", absent: "#5c1616", key: "#991b1b" },
    { bg: "#172554", surface: "#1e3a8a", text: "#f9a8d4", absent: "#1e293b", key: "#1d4ed8" },
    { bg: "#1c1917", surface: "#292524", text: "#a3e635", absent: "#44403c", key: "#57534e" }
  ];

  // Gemensamma färgpar för RÄTT och FELPLACERAD (skiftar först vid ny gissning)
  const HINT_PAIRS = [
    { correct: "#538d4e", present: "#b59f3b" }, // Klassisk (första gissningen)
    { correct: "#06b6d4", present: "#ec4899" }, // Cyan & Rosa
    { correct: "#22c55e", present: "#f97316" }, // Neongrön & Orange
    { correct: "#3b82f6", present: "#eab308" }, // Blå & Gul
    { correct: "#a855f7", present: "#14b8a6" }  // Lila & Turkos
  ];

  function randMs(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function clearAllTimers() {
    timers.forEach(t => clearTimeout(t));
    timers = [];
  }

  function resetVisuals() {
    const root = document.documentElement.style;
    ["--bg", "--surface", "--text", "--tile-absent", "--key-bg", "--tile-correct", "--tile-present"]
      .forEach(v => root.removeProperty(v));
    document.getElementById("app").classList.remove("upside-down");
  }

  function scheduleKeyboardShuffle() {
    if (!active) return;
    const t = setTimeout(() => {
      if (!active) return;
      if (onShuffleCallback) onShuffleCallback();
      scheduleKeyboardShuffle();
    }, randMs(4000, 10000)); // Ojämna intervall: 4–10 sek
    timers.push(t);
  }

  function scheduleColorShift() {
    if (!active) return;
    const t = setTimeout(() => {
      if (!active) return;
      const theme = CHAOS_THEMES[Math.floor(Math.random() * CHAOS_THEMES.length)];
      const root = document.documentElement.style;
      root.setProperty("--bg", theme.bg);
      root.setProperty("--surface", theme.surface);
      root.setProperty("--text", theme.text);
      root.setProperty("--tile-absent", theme.absent);
      root.setProperty("--key-bg", theme.key);
      scheduleColorShift();
    }, randMs(3200, 8500)); // Helt egen timer i otakt med tangentbordet
    timers.push(t);
  }

  function scheduleScreenFlip() {
    if (!active) return;
    const t = setTimeout(() => {
      if (!active) return;
      const appEl = document.getElementById("app");
      appEl.classList.add("upside-down");

      const revert = setTimeout(() => {
        appEl.classList.remove("upside-down");
        scheduleScreenFlip();
      }, randMs(5000, 8000)); // Upp och ner i 5–8 sek
      timers.push(revert);
    }, randMs(11000, 22000)); // Slumpmässigt var 11–22 sek
    timers.push(t);
  }

  function triggerClown() {
    const el = document.createElement("div");
    el.className = "clown-popup";
    el.textContent = "🤡";
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 650);
  }

  return {
    start(shuffleCb, existingGuesses = 0) {
      this.stop();
      active = true;
      onShuffleCallback = shuffleCb;
      guessCount = existingGuesses;
      scheduleKeyboardShuffle();
      scheduleColorShift();
      scheduleScreenFlip();
    },

    stop() {
      active = false;
      clearAllTimers();
      resetVisuals();
    },

    // Anropas varje gång en giltig gissning skickas in
    onGuessSubmitted() {
      if (!active) return;
      guessCount++;
      const root = document.documentElement.style;
      // Första gissningen = klassiskt grön/gul, därefter skiftar paret gemensamt
      const pair = guessCount === 1
        ? HINT_PAIRS[0]
        : HINT_PAIRS[1 + Math.floor(Math.random() * (HINT_PAIRS.length - 1))];
      root.setProperty("--tile-correct", pair.correct);
      root.setProperty("--tile-present", pair.present);
    },

    // Returnerar true om knapptrycket ska blockeras av clownen (14% chans)
    shouldBlockKey(key) {
      if (!active) return false;
      if (!/^[A-Z]$/.test(key)) return false;
      if (Math.random() < 0.14) {
        triggerClown();
        return true;
      }
      return false;
    },

    // Shufflar ALLA tangenter inkl. ENTER och BACK
    getShuffledRows(baseRows) {
      const flat = baseRows.flat();
      for (let i = flat.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [flat[i], flat[j]] = [flat[j], flat[i]];
      }
      return [flat.slice(0, 10), flat.slice(10, 19), flat.slice(19)];
    }
  };
})();
