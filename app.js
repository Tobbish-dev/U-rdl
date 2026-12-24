(() => {
  const STORAGE_KEY = "custom_wordle_v1";
  const EPOCH_DATE = "2026-01-01";
  const MAX_GUESSES = 6;
  const WORD_LENGTH = 5;

  const DIFFICULTIES = [
    { id: "standard", label: "Standard" },
    { id: "hard", label: "Hard Mode" },
    { id: "madness", label: "Madness 🤡" },
    { id: "horror", label: "Horror 🕯️" }
  ];

  const KEYBOARD_ROWS = [
    ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
    ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
    ["ENTER", "Z", "X", "C", "V", "B", "N", "M", "BACK"]
  ];

  // State
  let store = loadStore();
  let activeDate = getTodayKey();
  let currentInput = "";
  let currentKeyboardRows = KEYBOARD_ROWS;
  let dictionaryLoaded = false;
  let isRevealing = false;
  let calViewYear = new Date().getFullYear();
  let calViewMonth = new Date().getMonth();

  // DOM
  const boardEl = document.getElementById("board");
  const keyboardEl = document.getElementById("keyboard");
  const toastContainer = document.getElementById("toast-container");
  const btnDifficulty = document.getElementById("btn-difficulty");
  const archiveBanner = document.getElementById("archive-banner");
  const archiveLabel = document.getElementById("archive-label");
  const btnBackToday = document.getElementById("btn-back-today");

  const modalCalendar = document.getElementById("modal-calendar");
  const modalStats = document.getElementById("modal-stats");
  const calGrid = document.getElementById("calendar-grid");
  const calMonthLabel = document.getElementById("cal-month-label");

  // --- Ordlista ---
  async function loadDictionary() {
    try {
      const res = await fetch("./valid-words.txt");
      if (!res.ok) return;
      const text = await res.text();
      text.split(/\r?\n/).forEach(w => {
        const clean = w.trim().toUpperCase();
        if (clean.length === WORD_LENGTH) VALID_GUESSES.add(clean);
      });
      dictionaryLoaded = true;
    } catch (_) {}
  }

  // --- Synk för special-lägen (Madness & Horror) ---
  function syncModeEngines() {
    const puzzle = getPuzzle(activeDate);
    const isPlaying = puzzle.status === "playing";

    if (window.MadnessEngine) {
      if (puzzle.difficulty === "madness" && isPlaying) {
        window.MadnessEngine.start(() => {
          currentKeyboardRows = window.MadnessEngine.getShuffledRows(KEYBOARD_ROWS);
          renderKeyboard();
        }, puzzle.guesses.length);
      } else {
        window.MadnessEngine.stop();
        currentKeyboardRows = KEYBOARD_ROWS;
      }
    }

    if (window.HorrorEngine) {
      if (puzzle.difficulty === "horror" && isPlaying) {
        window.HorrorEngine.start(puzzle.guesses.length, showToast);
      } else {
        window.HorrorEngine.stop();
      }
    }
  }

  // --- Datumverktyg ---
  function formatDateKey(y, m, d) {
    return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }

  function getTodayKey() {
    const now = new Date();
    return formatDateKey(now.getFullYear(), now.getMonth() + 1, now.getDate());
  }

  function getDayIndex(dateKey) {
    const [y, m, d] = dateKey.split("-").map(Number);
    const [ey, em, ed] = EPOCH_DATE.split("-").map(Number);
    const targetUtc = Date.UTC(y, m - 1, d);
    const epochUtc = Date.UTC(ey, em - 1, ed);
    return Math.floor((targetUtc - epochUtc) / 86400000);
  }

  function getWordForDate(dateKey) {
    const idx = getDayIndex(dateKey);
    const safeIdx = ((idx % SOLUTIONS.length) + SOLUTIONS.length) % SOLUTIONS.length;
    return SOLUTIONS[safeIdx];
  }

  function addDays(dateKey, delta) {
    const [y, m, d] = dateKey.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + delta));
    return formatDateKey(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }

  // --- Lagring ---
  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return {
      settings: { difficulty: "standard" },
      puzzles: {}
    };
  }

  function saveStore() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  }

  function getPuzzle(dateKey) {
    if (!store.puzzles[dateKey]) {
      store.puzzles[dateKey] = {
        guesses: [],
        status: "playing",
        difficulty: store.settings.difficulty,
        completedOn: null,
        isRetroactive: false
      };
    }
    return store.puzzles[dateKey];
  }

  // --- Spellogik ---
  function evaluateGuess(guess, target) {
    const result = Array(WORD_LENGTH).fill("absent");
    const targetCounts = {};

    for (let i = 0; i < WORD_LENGTH; i++) {
      if (guess[i] === target[i]) {
        result[i] = "correct";
      } else {
        targetCounts[target[i]] = (targetCounts[target[i]] || 0) + 1;
      }
    }

    for (let i = 0; i < WORD_LENGTH; i++) {
      if (result[i] === "correct") continue;
      const ch = guess[i];
      if (targetCounts[ch] > 0) {
        result[i] = "present";
        targetCounts[ch]--;
      }
    }

    return result;
  }

  function validateHardMode(guess, prevGuesses, target) {
    for (const prev of prevGuesses) {
      const evals = evaluateGuess(prev, target);
      const requiredCounts = {};

      for (let i = 0; i < WORD_LENGTH; i++) {
        if (evals[i] === "correct") {
          if (guess[i] !== prev[i]) {
            return `${ordinal(i + 1)} letter must be ${prev[i]}`;
          }
          requiredCounts[prev[i]] = (requiredCounts[prev[i]] || 0) + 1;
        } else if (evals[i] === "present") {
          requiredCounts[prev[i]] = (requiredCounts[prev[i]] || 0) + 1;
        }
      }

      for (const [letter, minCount] of Object.entries(requiredCounts)) {
        const countInGuess = [...guess].filter(c => c === letter).length;
        if (countInGuess < minCount) {
          return minCount > 1
            ? `Guess must contain at least ${minCount} ${letter}s`
            : `Guess must contain ${letter}`;
        }
      }
    }
    return null;
  }

  function ordinal(n) {
    return ["1st", "2nd", "3rd", "4th", "5th"][n - 1] || `${n}th`;
  }

  // --- Reveal-animationer ---
  function animateReveal(rowIndex, evals, difficulty, onComplete) {
    const rowEl = boardEl.querySelector(`.row[data-row="${rowIndex}"]`);
    if (!rowEl) {
      onComplete();
      return;
    }

    const tiles = [...rowEl.querySelectorAll(".tile")];

    if (difficulty === "madness") {
      // Bara bokstaven inuti rutan snurrar snabbt i slumpat tempo mellan 0,3 s och 1,0 s
      let maxDur = 0;
      tiles.forEach((tile, i) => {
        const durMs = Math.floor(300 + Math.random() * 701); // 300–1000 ms
        if (durMs > maxDur) maxDur = durMs;

        tile.style.setProperty("--spin-dur", `${durMs}ms`);
        tile.classList.add("madness-spin");

        setTimeout(() => {
          tile.classList.remove("filled", "madness-spin");
          tile.classList.add(evals[i]);
        }, durMs);
      });

      setTimeout(onComplete, maxDur + 120);
      return;
    }

    // Standard, Hard & Horror: klassisk flip från vänster till höger
    const isHorror = difficulty === "horror";
    const stagger = isHorror ? 320 : 260;
    const duration = isHorror ? 650 : 500;
    const flipClass = isHorror ? "horror-flip" : "flip";

    tiles.forEach((tile, i) => {
      const delay = i * stagger;
      setTimeout(() => {
        tile.classList.add(flipClass);
      }, delay);

      setTimeout(() => {
        tile.classList.remove("filled");
        tile.classList.add(evals[i]);
      }, delay + duration / 2);
    });

    setTimeout(onComplete, (WORD_LENGTH - 1) * stagger + duration + 80);
  }

  function submitGuess() {
    const puzzle = getPuzzle(activeDate);
    if (puzzle.status !== "playing" || isRevealing) return;

    if (currentInput.length < WORD_LENGTH) {
      shakeCurrentRow();
      showToast("Not enough letters");
      return;
    }

    if ((dictionaryLoaded || STRICT_DICTIONARY) && !VALID_GUESSES.has(currentInput)) {
      shakeCurrentRow();
      showToast("Not in word list");
      return;
    }

    const target = getWordForDate(activeDate);

    if (puzzle.difficulty === "hard" && puzzle.guesses.length > 0) {
      const err = validateHardMode(currentInput, puzzle.guesses, target);
      if (err) {
        shakeCurrentRow();
        showToast(err);
        return;
      }
    }

    const guess = currentInput;
    const rowIndex = puzzle.guesses.length;
    const evals = evaluateGuess(guess, target);

    puzzle.guesses.push(guess);
    currentInput = "";
    isRevealing = true;

    if (puzzle.difficulty === "madness" && window.MadnessEngine) {
      window.MadnessEngine.onGuessSubmitted();
    }

    const todayKey = getTodayKey();
    const isWin = guess === target;
    const isLoss = !isWin && puzzle.guesses.length >= MAX_GUESSES;

    if (isWin) {
      puzzle.status = "won";
      puzzle.completedOn = todayKey;
      puzzle.isRetroactive = activeDate !== todayKey;
    } else if (isLoss) {
      puzzle.status = "lost";
      puzzle.completedOn = todayKey;
      puzzle.isRetroactive = activeDate !== todayKey;
    }
    saveStore();

    renderBoard();

    const startedDate = activeDate;
    animateReveal(rowIndex, evals, puzzle.difficulty, () => {
      if (activeDate !== startedDate) return;
      isRevealing = false;

      if (puzzle.difficulty === "horror" && window.HorrorEngine && !isWin && !isLoss) {
        window.HorrorEngine.onGuessSubmitted(puzzle.guesses.length);
      }

      if (isWin) {
        syncModeEngines();
        render();
        showToast(puzzle.isRetroactive ? "Solved! (Archive – no streak)" : "Splendid!", 2200);
