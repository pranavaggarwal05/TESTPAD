/* ================================================================
   script.js — QuizBlitz
   Pure JavaScript quiz engine with:
     • Question shuffling
     • 15-second per-question countdown (SVG ring + number)
     • Answer highlighting (correct / wrong)
     • Live score tracking
     • Progress bar
     • Result screen with stars & stats
     • Synthetic sound effects via Web Audio API
================================================================ */

"use strict";

/* ================================================================
   1. QUESTION BANK
   Each object has:
     question  — the question string
     options   — array of 4 choices
     answer    — index (0-3) of the correct option
================================================================ */
const QUESTION_BANK = [
  {
    question: "What does HTML stand for?",
    options: [
      "HyperText Markup Language",
      "HighText Machine Language",
      "Hyper Transfer Markup Language",
      "HyperText Modern Language"
    ],
    answer: 0
  },
  {
    question: "Which keyword declares a block-scoped variable in JavaScript?",
    options: ["var", "int", "let", "define"],
    answer: 2
  },
  {
    question: "Which planet is known as the Red Planet?",
    options: ["Venus", "Jupiter", "Mars", "Saturn"],
    answer: 2
  },
  {
    question: "What is the time complexity of binary search?",
    options: ["O(n)", "O(n²)", "O(log n)", "O(1)"],
    answer: 2
  },
  {
    question: "Which CSS property controls the space between elements?",
    options: ["padding", "margin", "spacing", "gap"],
    answer: 1
  },
  {
    question: "Who wrote the play 'Romeo and Juliet'?",
    options: ["Charles Dickens", "William Shakespeare", "Mark Twain", "Homer"],
    answer: 1
  },
  {
    question: "What does CPU stand for?",
    options: [
      "Central Processing Unit",
      "Computer Personal Unit",
      "Central Program Utility",
      "Core Processing Unit"
    ],
    answer: 0
  },
  {
    question: "Which data structure operates on LIFO (Last In, First Out)?",
    options: ["Queue", "Array", "Stack", "Linked List"],
    answer: 2
  },
  {
    question: "What is the chemical symbol for Gold?",
    options: ["Gd", "Go", "Au", "Ag"],
    answer: 2
  },
  {
    question: "Which of these is NOT a JavaScript framework or library?",
    options: ["React", "Django", "Vue", "Angular"],
    answer: 1
  },
  {
    question: "How many bits are in a byte?",
    options: ["4", "16", "32", "8"],
    answer: 3
  },
  {
    question: "What does 'CSS' stand for?",
    options: [
      "Cascading Style Sheets",
      "Creative Style Syntax",
      "Computer Style Sheets",
      "Cascading Script Styles"
    ],
    answer: 0
  },
  {
    question: "Which gas makes up the majority of Earth's atmosphere?",
    options: ["Oxygen", "Carbon Dioxide", "Nitrogen", "Hydrogen"],
    answer: 2
  },
  {
    question: "What year was the World Wide Web invented?",
    options: ["1985", "1991", "1989", "1995"],
    answer: 2
  },
  {
    question: "Which sorting algorithm has the best average-case performance?",
    options: ["Bubble Sort", "Selection Sort", "Insertion Sort", "Quick Sort"],
    answer: 3
  }
];

/* ================================================================
   2. CONFIGURATION
================================================================ */
const CONFIG = {
  totalQuestions : 10,    // How many questions to pick per round
  timerSeconds   : 15,    // Seconds per question
  timerCircumference: 138.2  // 2 * Math.PI * 22 (SVG circle r=22)
};

/* ================================================================
   3. DOM REFERENCES — cached once for performance
================================================================ */
const DOM = {
  // Screens
  startScreen   : document.getElementById("startScreen"),
  quizScreen    : document.getElementById("quizScreen"),
  resultScreen  : document.getElementById("resultScreen"),

  // Header
  scoreBadge    : document.getElementById("scoreBadge"),
  liveScore     : document.getElementById("liveScore"),

  // Quiz
  questionCounter: document.getElementById("questionCounter"),
  timerRing      : document.getElementById("timerRing"),
  timerNumber    : document.getElementById("timerNumber"),
  progressFill   : document.getElementById("progressFill"),
  questionText   : document.getElementById("questionText"),
  optionsGrid    : document.getElementById("optionsGrid"),
  nextBtn        : document.getElementById("nextBtn"),

  // Result
  resultEmoji   : document.getElementById("resultEmoji"),
  resultTitle   : document.getElementById("resultTitle"),
  resultMessage : document.getElementById("resultMessage"),
  finalScore    : document.getElementById("finalScore"),
  finalTotal    : document.getElementById("finalTotal"),
  starsRow      : document.getElementById("starsRow"),
  statCorrect   : document.getElementById("statCorrect"),
  statWrong     : document.getElementById("statWrong"),
  statSkipped   : document.getElementById("statSkipped"),

  // Buttons
  startBtn  : document.getElementById("startBtn"),
  restartBtn: document.getElementById("restartBtn")
};

/* ================================================================
   4. GAME STATE — single source of truth
================================================================ */
let state = {
  questions     : [],   // Shuffled subset of QUESTION_BANK
  currentIndex  : 0,    // Which question we're on (0-based)
  score         : 0,    // Number of correct answers
  skipped       : 0,    // Timed-out questions
  wrongCount    : 0,    // Incorrect answers
  answered      : false,// Has user picked an option this question?
  timerValue    : CONFIG.timerSeconds,
  timerInterval : null  // Reference to setInterval
};

/* ================================================================
   5. SOUND ENGINE — Web Audio API (no files needed)
   Creates short synthesised tones for feedback
================================================================ */
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;

/**
 * Plays a short synthesised beep.
 * @param {number} frequency  — Hz
 * @param {string} type       — oscillator type: 'sine'|'square'|'sawtooth'
 * @param {number} duration   — seconds
 * @param {number} volume     — 0.0 – 1.0
 */
function playTone(frequency, type = "sine", duration = 0.15, volume = 0.25) {
  try {
    if (!audioCtx) audioCtx = new AudioCtx();
    const osc  = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.type      = type;
    osc.frequency.setValueAtTime(frequency, audioCtx.currentTime);

    // Soft fade-out to avoid clicks
    gain.gain.setValueAtTime(volume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);

    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (_) {
    // Silently fail if audio is blocked
  }
}

/* Convenience sound presets */
const sounds = {
  correct : () => playTone(880, "sine",     0.25, 0.3),
  wrong   : () => playTone(200, "sawtooth", 0.3,  0.25),
  tick    : () => playTone(660, "sine",     0.06, 0.1),
  start   : () => { playTone(523, "sine", 0.12); setTimeout(() => playTone(659, "sine", 0.12), 130); setTimeout(() => playTone(784, "sine", 0.2), 260); },
  finish  : () => { [523,659,784,1047].forEach((f,i) => setTimeout(() => playTone(f,"sine",0.2,0.3), i*120)); }
};

/* ================================================================
   6. UTILITY HELPERS
================================================================ */

/**
 * Fisher-Yates shuffle — returns a new shuffled array.
 * Used to randomise question order each round.
 */
function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Show one screen, hide the others */
function showScreen(screenEl) {
  [DOM.startScreen, DOM.quizScreen, DOM.resultScreen].forEach(s => {
    s.classList.add("hidden");
  });
  screenEl.classList.remove("hidden");
}

/** Toggle live-score badge in header */
function setScoreBadgeVisible(visible) {
  DOM.scoreBadge.classList.toggle("visible", visible);
}

/* ================================================================
   7. TIMER — SVG ring countdown
================================================================ */

/** Start the per-question countdown */
function startTimer() {
  state.timerValue = CONFIG.timerSeconds;
  updateTimerUI(state.timerValue);

  // Clear any existing interval first (safety)
  clearInterval(state.timerInterval);

  state.timerInterval = setInterval(() => {
    state.timerValue--;

    // Tick sound in the last 5 seconds
    if (state.timerValue <= 5 && state.timerValue > 0) sounds.tick();

    updateTimerUI(state.timerValue);

    // Time ran out — auto-advance
    if (state.timerValue <= 0) {
      clearInterval(state.timerInterval);
      if (!state.answered) {
        state.skipped++;
        revealCorrectAnswer();      // Show correct answer
        showNextButton();
      }
    }
  }, 1000);
}

/** Stop the timer (called when user selects an option) */
function stopTimer() {
  clearInterval(state.timerInterval);
}

/**
 * Update the SVG ring and number to reflect remaining seconds.
 * stroke-dashoffset shrinks from 0 (full) → circumference (empty)
 */
function updateTimerUI(seconds) {
  const fraction = seconds / CONFIG.timerSeconds;
  const offset   = CONFIG.timerCircumference * (1 - fraction);

  DOM.timerRing.style.strokeDashoffset = offset;
  DOM.timerNumber.textContent = seconds;

  // Colour coding: normal → warn (≤7) → danger (≤3)
  DOM.timerRing.classList.remove("warn", "danger");
  DOM.timerNumber.classList.remove("warn", "danger");

  if (seconds <= 3) {
    DOM.timerRing.classList.add("danger");
    DOM.timerNumber.classList.add("danger");
  } else if (seconds <= 7) {
    DOM.timerRing.classList.add("warn");
    DOM.timerNumber.classList.add("warn");
  }
}

/* ================================================================
   8. PROGRESS BAR
================================================================ */
function updateProgressBar() {
  // Progress = questions completed / total  (includes current question)
  const pct = ((state.currentIndex) / state.questions.length) * 100;
  DOM.progressFill.style.width = Math.max(pct, 4) + "%";
}

/* ================================================================
   9. RENDER QUESTION
   Injects the current question and its 4 options into the DOM
================================================================ */
function renderQuestion() {
  const q   = state.questions[state.currentIndex];
  const num = state.currentIndex + 1;
  const tot = state.questions.length;

  // Update counter
  DOM.questionCounter.textContent = `Question ${num} / ${tot}`;

  // Update progress bar
  updateProgressBar();

  // Set question text
  DOM.questionText.textContent = q.question;

  // Clear previous options
  DOM.optionsGrid.innerHTML = "";

  // Labels A–D
  const labels = ["A", "B", "C", "D"];

  // Build each option button dynamically
  q.options.forEach((optionText, index) => {
    const btn = document.createElement("button");
    btn.className  = "option-btn";
    btn.dataset.index = index;      // Store option index for answer checking

    btn.innerHTML = `
      <span class="option-badge">${labels[index]}</span>
      <span class="option-text">${optionText}</span>
    `;

    // Click handler for this option
    btn.addEventListener("click", () => handleOptionSelect(index));

    DOM.optionsGrid.appendChild(btn);
  });

  // Hide next button until answer is submitted
  DOM.nextBtn.classList.add("hidden");

  // Reset answered flag
  state.answered = false;

  // Start countdown
  startTimer();
}

/* ================================================================
   10. ANSWER HANDLING
================================================================ */

/** Called when user clicks an option */
function handleOptionSelect(selectedIndex) {
  if (state.answered) return;   // Ignore double-clicks
  state.answered = true;

  stopTimer();

  const q = state.questions[state.currentIndex];
  const isCorrect = selectedIndex === q.answer;

  if (isCorrect) {
    state.score++;
    DOM.liveScore.textContent = state.score;
    sounds.correct();
  } else {
    state.wrongCount++;
    sounds.wrong();
  }

  // Highlight options
  highlightAnswers(selectedIndex, q.answer);

  showNextButton();
}

/**
 * Applies .correct / .wrong CSS classes to option buttons
 * after an answer is locked in (or time runs out).
 */
function highlightAnswers(selectedIndex, correctIndex) {
  const buttons = DOM.optionsGrid.querySelectorAll(".option-btn");

  buttons.forEach((btn, i) => {
    btn.disabled = true;    // Prevent further clicks

    if (i === correctIndex) {
      btn.classList.add("correct");   // Always highlight correct
    } else if (i === selectedIndex) {
      btn.classList.add("wrong");     // Highlight wrong selection
    }
  });
}

/** Reveal correct answer when time expires without selection */
function revealCorrectAnswer() {
  const q = state.questions[state.currentIndex];
  highlightAnswers(-1, q.answer);   // -1 means nothing was selected
}

/** Show the NEXT button after lock-in */
function showNextButton() {
  DOM.nextBtn.classList.remove("hidden");
}

/* ================================================================
   11. ADVANCING QUESTIONS
================================================================ */

/** Moves to next question or ends quiz */
function advanceQuestion() {
  state.currentIndex++;

  if (state.currentIndex >= state.questions.length) {
    endQuiz();
  } else {
    renderQuestion();
  }
}

/* ================================================================
   12. QUIZ START
================================================================ */
function startQuiz() {
  sounds.start();

  // Pick CONFIG.totalQuestions random questions (shuffle and slice)
  state.questions    = shuffle(QUESTION_BANK).slice(0, CONFIG.totalQuestions);
  state.currentIndex = 0;
  state.score        = 0;
  state.wrongCount   = 0;
  state.skipped      = 0;
  state.answered     = false;

  // Reset live score display
  DOM.liveScore.textContent = "0";
  setScoreBadgeVisible(true);

  showScreen(DOM.quizScreen);
  renderQuestion();
}

/* ================================================================
   13. QUIZ END — show results
================================================================ */
function endQuiz() {
  stopTimer();
  sounds.finish();
  setScoreBadgeVisible(false);

  const total   = state.questions.length;
  const score   = state.score;
  const pct     = score / total;    // 0.0 – 1.0

  // Emoji + title + message based on performance
  let emoji, title, message;

  if (pct === 1) {
    emoji   = "🏆";
    title   = "PERFECT!";
    message = "You got every single question right. Legendary!";
  } else if (pct >= 0.8) {
    emoji   = "🎉";
    title   = "Excellent!";
    message = "Outstanding performance! You really know your stuff.";
  } else if (pct >= 0.6) {
    emoji   = "👍";
    title   = "Good Job!";
    message = "Solid work! A bit more practice and you'll ace it.";
  } else if (pct >= 0.4) {
    emoji   = "🤔";
    title   = "Not Bad";
    message = "Decent effort! Review the topics and try again.";
  } else {
    emoji   = "😅";
    title   = "Try Again!";
    message = "Don't give up — every attempt makes you smarter!";
  }

  DOM.resultEmoji.textContent   = emoji;
  DOM.resultTitle.textContent   = title;
  DOM.resultMessage.textContent = message;

  // Score numbers
  DOM.finalScore.textContent = score;
  DOM.finalTotal.textContent = ` / ${total}`;

  // Stats
  DOM.statCorrect.textContent = state.score;
  DOM.statWrong.textContent   = state.wrongCount;
  DOM.statSkipped.textContent = state.skipped;

  // Star rating: 5 stars scaled to score
  const stars = Math.round(pct * 5);
  DOM.starsRow.textContent =
    "⭐".repeat(stars) + "☆".repeat(5 - stars);

  showScreen(DOM.resultScreen);
}

/* ================================================================
   14. EVENT LISTENERS
================================================================ */

// Start button → begin quiz
DOM.startBtn.addEventListener("click", startQuiz);

// Next button → advance to next question
DOM.nextBtn.addEventListener("click", advanceQuestion);

// Restart button → go back to start screen and reset
DOM.restartBtn.addEventListener("click", () => {
  stopTimer();
  setScoreBadgeVisible(false);
  showScreen(DOM.startScreen);
});

/* ================================================================
   15. KEYBOARD SUPPORT
   Press 1-4 to select options, Enter/Space to proceed
================================================================ */
document.addEventListener("keydown", (e) => {
  const key = e.key;

  // On quiz screen: 1-4 select options
  if (!DOM.quizScreen.classList.contains("hidden") && !state.answered) {
    if (["1","2","3","4"].includes(key)) {
      handleOptionSelect(parseInt(key) - 1);
    }
  }

  // Enter or Space clicks the visible primary button
  if (key === "Enter" || key === " ") {
    e.preventDefault();
    if (!DOM.startScreen.classList.contains("hidden")) {
      startQuiz();
    } else if (!DOM.nextBtn.classList.contains("hidden")) {
      advanceQuestion();
    } else if (!DOM.resultScreen.classList.contains("hidden")) {
      showScreen(DOM.startScreen);
    }
  }
});

/* ================================================================
   END OF script.js
================================================================ */
