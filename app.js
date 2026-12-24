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
  const btnShare = document.getElementById("btn-share");
  const btnHorrorAudio = document.getElementById("btn-horror-audio");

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
        window.HorrorEngine.start(puzzle.guesses.length, {
          showToast,
          getActiveRow: () => getPuzzle(activeDate).guesses.length,
          getCurrentInput: () => currentInput
        });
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
      let maxDur = 0;
      tiles.forEach((tile, i) => {
        const durMs = Math.floor(300 + Math.random() * 701);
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
        window.HorrorEngine.onGuessSubmitted(puzzle.guesses.length, evals);
      }

      if (isWin || isLoss) {
        syncModeEngines();
        render();
        showToast(
          isWin
            ? (puzzle.isRetroactive ? "Solved! (Archive – no streak)" : "Splendid!")
            : `Word was ${target}`,
          isWin ? 2000 : 2800
        );
        setTimeout(() => {
          if (activeDate === startedDate) {
            renderStats();
            openModal(modalStats);
          }
        }, 1200);
      } else {
        renderKeyboard();
      }
    });
  }

  function handleKey(key) {
    const puzzle = getPuzzle(activeDate);
    if (puzzle.status !== "playing" || isRevealing) return;

    if (puzzle.difficulty === "horror" && window.HorrorEngine) {
      window.HorrorEngine.onUserInput();
    }

    if (puzzle.difficulty === "madness" && window.MadnessEngine && window.MadnessEngine.shouldBlockKey(key)) {
      return;
    }

    if (key === "ENTER") {
      submitGuess();
    } else if (key === "BACK") {
      currentInput = currentInput.slice(0, -1);
      renderBoard();
    } else if (/^[A-Z]$/.test(key) && currentInput.length < WORD_LENGTH) {
      currentInput += key;
      renderBoard();
    }
  }

  // --- Dela resultat ---
  function buildShareText(dateKey, puzzle) {
    const target = getWordForDate(dateKey);
    const diffObj = DIFFICULTIES.find(d => d.id === puzzle.difficulty) || DIFFICULTIES[0];
    const score = puzzle.status === "won" ? `${puzzle.guesses.length}/${MAX_GUESSES}` : `X/${MAX_GUESSES}`;
    const modeTag = puzzle.difficulty === "standard" ? "" : ` • ${diffObj.label}`;
    const retroTag = puzzle.isRetroactive ? " (Archive)" : "";

    const header = `Uördl ${dateKey} ${score}${modeTag}${retroTag}`;
    const grid = puzzle.guesses
      .map(g =>
        evaluateGuess(g, target)
          .map(st => (st === "correct" ? "🟩" : st === "present" ? "🟨" : "⬛"))
          .join("")
      )
      .join("\n");

    return `${header}\n\n${grid}`;
  }

  async function shareResult() {
    const puzzle = getPuzzle(activeDate);
    if (puzzle.status === "playing") return;

    const text = buildShareText(activeDate, puzzle);

    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(text);
      showToast("Result copied to clipboard!");
    } catch (_) {
      showToast("Could not copy result");
    }
  }

  // --- Rendering ---
  function render() {
    renderHeader();
    renderBoard();
    renderKeyboard();
  }

  function renderHeader() {
    const puzzle = getPuzzle(activeDate);
    const diffObj = DIFFICULTIES.find(d => d.id === puzzle.difficulty) || DIFFICULTIES[0];
    btnDifficulty.textContent = diffObj.label;
    btnDifficulty.dataset.mode = diffObj.id;

    const todayKey = getTodayKey();
    if (activeDate !== todayKey) {
      archiveBanner.classList.remove("hidden");
      archiveLabel.textContent = `Archive: ${activeDate} (won't affect streak)`;
    } else {
      archiveBanner.classList.add("hidden");
    }
  }

  function renderBoard() {
    const puzzle = getPuzzle(activeDate);
    const target = getWordForDate(activeDate);
    boardEl.innerHTML = "";

    for (let r = 0; r < MAX_GUESSES; r++) {
      const rowEl = document.createElement("div");
      rowEl.className = "row";
      rowEl.dataset.row = r;

      const isRevealingRow = isRevealing && r === puzzle.guesses.length - 1;
      const isSubmitted = r < puzzle.guesses.length && !isRevealingRow;
      const isCurrent = r === puzzle.guesses.length && puzzle.status === "playing" && !isRevealing;

      const word = isRevealingRow
        ? puzzle.guesses[r]
        : isSubmitted
          ? puzzle.guesses[r]
          : isCurrent
            ? currentInput
            : "";

      const evals = isSubmitted ? evaluateGuess(word, target) : null;

      for (let c = 0; c < WORD_LENGTH; c++) {
        const tile = document.createElement("div");
        tile.className = "tile";
        const ch = word[c] || "";

        const letterEl = document.createElement("span");
        letterEl.className = "tile-letter";
        letterEl.textContent = ch;
        tile.appendChild(letterEl);

        if (isSubmitted) {
          tile.classList.add(evals[c]);
        } else if (ch) {
          tile.classList.add("filled");
        }
        rowEl.appendChild(tile);
      }
      boardEl.appendChild(rowEl);
    }
  }

  function renderKeyboard() {
    const puzzle = getPuzzle(activeDate);
    const target = getWordForDate(activeDate);

    const priority = { correct: 3, present: 2, absent: 1 };
    const keyStates = {};
    const limit = isRevealing ? puzzle.guesses.length - 1 : puzzle.guesses.length;

    for (let g = 0; g < limit; g++) {
      const guess = puzzle.guesses[g];
      const evals = evaluateGuess(guess, target);
      for (let i = 0; i < WORD_LENGTH; i++) {
        const ch = guess[i];
        const st = evals[i];
        if (!keyStates[ch] || priority[st] > priority[keyStates[ch]]) {
          keyStates[ch] = st;
        }
      }
    }

    keyboardEl.innerHTML = "";
    for (const row of currentKeyboardRows) {
      const rowEl = document.createElement("div");
      rowEl.className = "key-row";

      for (const k of row) {
        const btn = document.createElement("button");
        btn.className = "key";
        if (k === "ENTER" || k === "BACK") btn.classList.add("wide");
        if (keyStates[k]) btn.classList.add(keyStates[k]);

        btn.textContent = k === "BACK" ? "⌫" : k;
        btn.addEventListener("click", () => handleKey(k));
        rowEl.appendChild(btn);
      }
      keyboardEl.appendChild(rowEl);
    }
  }

  function shakeCurrentRow() {
    const puzzle = getPuzzle(activeDate);
    const rowEl = boardEl.querySelector(`.row[data-row="${puzzle.guesses.length}"]`);
    if (!rowEl) return;
    rowEl.classList.remove("shake");
    void rowEl.offsetWidth;
    rowEl.classList.add("shake");
  }

  function showToast(msg, duration = 1600, extraClass = "") {
    const el = document.createElement("div");
    el.className = `toast ${extraClass}`.trim();
    el.textContent = msg;
    toastContainer.appendChild(el);
    setTimeout(() => el.remove(), duration);
  }

  // --- Kalender ---
  function renderCalendar() {
    const todayKey = getTodayKey();
    const firstDay = new Date(calViewYear, calViewMonth, 1);
    const daysInMonth = new Date(calViewYear, calViewMonth + 1, 0).getDate();
    const monthName = firstDay.toLocaleString("en-US", { month: "long", year: "numeric" });
    calMonthLabel.textContent = monthName;

    const startOffset = (firstDay.getDay() + 6) % 7;
    calGrid.innerHTML = "";

    for (let i = 0; i < startOffset; i++) {
      calGrid.appendChild(document.createElement("div"));
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const key = formatDateKey(calViewYear, calViewMonth + 1, day);
      const isFuture = key > todayKey;
      const isBeforeEpoch = key < EPOCH_DATE;
      const p = store.puzzles[key];

      const cell = document.createElement("button");
      cell.className = "cal-day";
      if (key === todayKey) cell.classList.add("today");
      if (key === activeDate) cell.classList.add("selected");
      if (isFuture || isBeforeEpoch) {
        cell.classList.add("disabled");
        cell.disabled = true;
      }

      const numSpan = document.createElement("span");
      numSpan.textContent = day;
      cell.appendChild(numSpan);

      if (p && p.status !== "playing") {
        const dot = document.createElement("span");
        dot.className = "dot " + (p.status === "lost" ? "dot-lost" : `dot-${p.difficulty}`);
        cell.appendChild(dot);

        if (p.isRetroactive) {
          const retro = document.createElement("span");
          retro.className = "retro-badge";
          retro.textContent = "*";
          retro.title = "Solved retroactively (no streak)";
          cell.appendChild(retro);
        }
      }

      if (!isFuture && !isBeforeEpoch) {
        cell.addEventListener("click", () => {
          isRevealing = false;
          activeDate = key;
          currentInput = "";
          closeModal(modalCalendar);
          syncModeEngines();
          render();
        });
      }

      calGrid.appendChild(cell);
    }
  }

  // --- Statistik & Streak ---
  function calculateStats() {
    const finished = Object.entries(store.puzzles).filter(([, p]) => p.status === "won" || p.status === "lost");
    const played = finished.length;
    const wins = finished.filter(([, p]) => p.status === "won");
    const winPct = played ? Math.round((wins.length / played) * 100) : 0;

    const dist = [0, 0, 0, 0, 0, 0];
    for (const [, p] of wins) {
      const idx = p.guesses.length - 1;
      if (idx >= 0 && idx < 6) dist[idx]++;
    }

    const onTimeWinDates = Object.entries(store.puzzles)
      .filter(([, p]) => p.status === "won" && !p.isRetroactive)
      .map(([dateKey]) => dateKey)
      .sort();

    const winSet = new Set(onTimeWinDates);

    let maxStreak = 0;
    let running = 0;
    let prevDate = null;
    for (const d of onTimeWinDates) {
      if (prevDate && addDays(prevDate, 1) === d) {
        running++;
      } else {
        running = 1;
      }
      if (running > maxStreak) maxStreak = running;
      prevDate = d;
    }

    const todayKey = getTodayKey();
    let currentStreak = 0;
    let cursor = winSet.has(todayKey) ? todayKey : addDays(todayKey, -1);
    while (winSet.has(cursor)) {
      currentStreak++;
      cursor = addDays(cursor, -1);
    }

    return { played, winPct, currentStreak, maxStreak, dist };
  }

  function renderStats() {
    const s = calculateStats();
    document.getElementById("stat-played").textContent = s.played;
    document.getElementById("stat-winpct").textContent = s.winPct;
    document.getElementById("stat-streak").textContent = s.currentStreak;
    document.getElementById("stat-maxstreak").textContent = s.maxStreak;

    const distEl = document.getElementById("guess-distribution");
    distEl.innerHTML = "";
    const maxVal = Math.max(1, ...s.dist);
    const activePuzzle = getPuzzle(activeDate);

    s.dist.forEach((count, i) => {
      const row = document.createElement("div");
      row.className = "dist-row";
      const pct = Math.max(8, Math.round((count / maxVal) * 100));
      const isHighlight = activePuzzle.status === "won" && activePuzzle.guesses.length === i + 1;

      row.innerHTML = `
        <span>${i + 1}</span>
        <div class="dist-bar ${isHighlight ? "highlight" : ""}" style="width: ${pct}%">${count}</div>
      `;
      distEl.appendChild(row);
    });

    btnShare.classList.toggle("hidden", activePuzzle.status === "playing");
  }

  // --- Modaler & Events ---
  function openModal(el) { el.classList.remove("hidden"); }
  function closeModal(el) { el.classList.add("hidden"); }

  btnDifficulty.addEventListener("click", () => {
    if (isRevealing) return;
    const puzzle = getPuzzle(activeDate);
    if (puzzle.guesses.length > 0) {
      showToast("Difficulty is locked once you start guessing");
      return;
    }
    const idx = DIFFICULTIES.findIndex(d => d.id === puzzle.difficulty);
    const next = DIFFICULTIES[(idx + 1) % DIFFICULTIES.length];
    puzzle.difficulty = next.id;
    store.settings.difficulty = next.id;
    saveStore();
    syncModeEngines();
    render();
    showToast(`Mode: ${next.label}`);
  });

  btnShare.addEventListener("click", shareResult);

  if (btnHorrorAudio) {
    btnHorrorAudio.addEventListener("click", () => {
      if (window.HorrorEngine) window.HorrorEngine.toggleMute();
    });
  }

  document.getElementById("btn-calendar").addEventListener("click", () => {
    const [y, m] = activeDate.split("-").map(Number);
    calViewYear = y;
    calViewMonth = m - 1;
    renderCalendar();
    openModal(modalCalendar);
  });

  document.getElementById("cal-prev").addEventListener("click", () => {
    calViewMonth--;
    if (calViewMonth < 0) { calViewMonth = 11; calViewYear--; }
    renderCalendar();
  });

  document.getElementById("cal-next").addEventListener("click", () => {
    calViewMonth++;
    if (calViewMonth > 11) { calViewMonth = 0; calViewYear++; }
    renderCalendar();
  });

  document.getElementById("btn-stats").addEventListener("click", () => {
    renderStats();
    openModal(modalStats);
  });

  btnBackToday.addEventListener("click", () => {
    isRevealing = false;
    activeDate = getTodayKey();
    currentInput = "";
    syncModeEngines();
    render();
  });

  document.querySelectorAll(".close-btn").forEach(btn => {
    btn.addEventListener("click", () => closeModal(document.getElementById(btn.dataset.close)));
  });

  [modalCalendar, modalStats].forEach(modal => {
    modal.addEventListener("click", e => {
      if (e.target === modal) closeModal(modal);
    });
  });

  window.addEventListener("keydown", e => {
    if (!modalCalendar.classList.contains("hidden") || !modalStats.classList.contains("hidden")) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.key === "Enter") handleKey("ENTER");
    else if (e.key === "Backspace") handleKey("BACK");
    else if (/^[a-zA-Z]$/.test(e.key)) handleKey(e.key.toUpperCase());
  });

  // Starta
  loadDictionary();
  syncModeEngines();
  render();
})();
