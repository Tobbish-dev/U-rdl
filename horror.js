window.HorrorEngine = (() => {
  let active = false;
  let timers = [];
  let flashlightEl = null;
  let vignetteEl = null;
  let showToastFn = null;

  const WHISPERS = [
    "IT'S WATCHING...",
    "TOO SLOW...",
    "WRONG CHOICE.",
    "DON'T LOOK BACK.",
    "CAN YOU HEAR THAT?",
    "RUNNING OUT OF TIME.",
    "SOMETHING MOVED.",
    "ARE YOU ALONE?"
  ];

  function randMs(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function clearAllTimers() {
    timers.forEach(t => clearTimeout(t));
    timers = [];
  }

  function updateLightPosition(x, y) {
    if (!flashlightEl) return;
    flashlightEl.style.setProperty("--hx", `${x}px`);
    flashlightEl.style.setProperty("--hy", `${y}px`);
  }

  function onPointer(e) {
    if (!active) return;
    if (e.touches && e.touches.length > 0) {
      updateLightPosition(e.touches[0].clientX, e.touches[0].clientY);
    } else if (typeof e.clientX === "number") {
      updateLightPosition(e.clientX, e.clientY);
    }
  }

  function createOverlays() {
    vignetteEl = document.createElement("div");
    vignetteEl.id = "horror-vignette";
    document.body.appendChild(vignetteEl);

    flashlightEl = document.createElement("div");
    flashlightEl.id = "horror-flashlight";
    flashlightEl.style.setProperty("--hx", `${window.innerWidth / 2}px`);
    flashlightEl.style.setProperty("--hy", `${window.innerHeight * 0.45}px`);
    document.body.appendChild(flashlightEl);
  }

  function removeOverlays() {
    if (flashlightEl) { flashlightEl.remove(); flashlightEl = null; }
    if (vignetteEl) { vignetteEl.remove(); vignetteEl = null; }
    document.querySelectorAll(".horror-eyes").forEach(el => el.remove());
  }

  function scheduleFlicker() {
    if (!active) return;
    const t = setTimeout(() => {
      if (!active) return;
      const appEl = document.getElementById("app");
      appEl.classList.add("horror-flicker");

      const off = setTimeout(() => {
        appEl.classList.remove("horror-flicker");
        scheduleFlicker();
      }, randMs(180, 420));
      timers.push(off);
    }, randMs(5000, 14000));
    timers.push(t);
  }

  function scheduleEyes() {
    if (!active) return;
    const t = setTimeout(() => {
      if (!active) return;
      spawnEyes();
      scheduleEyes();
    }, randMs(7000, 16000));
    timers.push(t);
  }

  function spawnEyes() {
    const eyes = document.createElement("div");
    eyes.className = "horror-eyes";
    eyes.innerHTML = `<span class="eye"></span><span class="eye"></span>`;

    // Placera slumpmässigt över spelytan
    const left = 15 + Math.random() * 70;
    const top = 15 + Math.random() * 60;
    eyes.style.left = `${left}%`;
    eyes.style.top = `${top}%`;

    document.body.appendChild(eyes);
    const removeTimer = setTimeout(() => eyes.remove(), 2600);
    timers.push(removeTimer);
  }

  function scheduleWhisper() {
    if (!active) return;
    const t = setTimeout(() => {
      if (!active) return;
      if (showToastFn) {
        const msg = WHISPERS[Math.floor(Math.random() * WHISPERS.length)];
        showToastFn(msg, 2000, "horror-toast");
      }
      scheduleWhisper();
    }, randMs(10000, 22000));
    timers.push(t);
  }

  function updateStress(guessCount) {
    if (!active || !vignetteEl) return;
    const stress = Math.min(5, Math.max(0, guessCount));
    vignetteEl.dataset.stress = String(stress);

    const boardEl = document.getElementById("board");
    if (boardEl) {
      if (guessCount >= 4) {
        boardEl.classList.add("horror-tremble");
      } else {
        boardEl.classList.remove("horror-tremble");
      }
    }
  }

  return {
    start(existingGuesses = 0, toastFn = null) {
      this.stop();
      active = true;
      showToastFn = toastFn;

      document.body.classList.add("horror-mode");
      createOverlays();
      updateStress(existingGuesses);

      window.addEventListener("pointerdown", onPointer, { passive: true });
      window.addEventListener("pointermove", onPointer, { passive: true });
      window.addEventListener("touchstart", onPointer, { passive: true });
      window.addEventListener("touchmove", onPointer, { passive: true });

      scheduleFlicker();
      scheduleEyes();
      scheduleWhisper();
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

      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("touchstart", onPointer);
      window.removeEventListener("touchmove", onPointer);
    },

    onGuessSubmitted(guessCount) {
      if (!active) return;
      updateStress(guessCount);

      if (guessCount === 4 && showToastFn) {
        showToastFn("TWO CHANCES LEFT...", 2000, "horror-toast");
      } else if (guessCount === 5 && showToastFn) {
        showToastFn("LAST CHANCE. DON'T FAIL.", 2400, "horror-toast");
      }
    }
  };
})();
