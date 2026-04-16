const QUESTION_COUNTS = {
  legislazione_venatoria: 6,
  zoologia_applicata: 4,
  armi_munizioni_legislazione: 4,
  ecologia_tutela_ambiente: 4,
  pronto_soccorso_sicurezza: 4,
  cinghiale_braccata: 3,
};

const CATEGORY_LABELS = {
  legislazione_venatoria: "Legislazione venatoria",
  zoologia_applicata: "Zoologia applicata alla caccia",
  armi_munizioni_legislazione:
    "Armi e munizioni da caccia e relativa legislazione",
  ecologia_tutela_ambiente: "Ecologia e tutela dell'ambiente",
  pronto_soccorso_sicurezza: "Pronto soccorso e sicurezza",
  cinghiale_braccata: "Caccia al cinghiale in braccata",
};

const PASS_MAX_ERRORS = 5;
const QUIZ_DURATION_SECONDS = 30 * 60;

const startBtn = document.getElementById("startBtn");
const restartBtn = document.getElementById("restartBtn");
const submitBtn = document.getElementById("submitBtn");
const intro = document.getElementById("intro");
const quizPanel = document.getElementById("quizPanel");
const resultPanel = document.getElementById("resultPanel");
const quizForm = document.getElementById("quizForm");
const reviewEl = document.getElementById("review");
const summaryEl = document.getElementById("summary");
const timerEl = document.getElementById("timer");
const progressText = document.getElementById("progressText");

let db = null;
let quiz = [];
let submitted = false;
let timerId = null;
let timeLeft = QUIZ_DURATION_SECONDS;

function showLoadError(message) {
  const target = document.createElement("div");
  target.className = "panel";
  target.style.marginTop = "16px";
  target.innerHTML = `
    <h2>Errore di caricamento</h2>
    <p>${message}</p>
    <p>Se stai aprendo il file direttamente dal computer, prova a pubblicarlo su GitHub Pages oppure ad avviarlo con un piccolo server locale.</p>
  `;
  const existing = document.getElementById("loadErrorPanel");
  if (existing) existing.remove();
  target.id = "loadErrorPanel";
  document.querySelector(".container").prepend(target);
}

async function loadQuestions() {
  if (db) return db;
  let res;
  try {
    res = await fetch("./questions.json", { cache: "no-store" });
  } catch (err) {
    throw new Error(
      "Non riesco a leggere questions.json. Probabilmente la pagina è stata aperta con file:// oppure il file JSON non è stato pubblicato insieme agli altri file.",
    );
  }
  if (!res.ok) {
    throw new Error(
      `Impossibile caricare questions.json (HTTP ${res.status}). Verifica che questions.json sia nella stessa cartella di index.html.`,
    );
  }
  db = await res.json();
  return db;
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function sample(arr, count) {
  if (!Array.isArray(arr)) {
    throw new Error(
      "Una categoria del database JSON non è valida o manca del tutto.",
    );
  }
  if (arr.length < count) {
    throw new Error(
      `Domande insufficienti nella categoria richiesta: ne servono ${count}, disponibili ${arr.length}.`,
    );
  }
  return shuffle(arr).slice(0, count);
}

function buildQuiz(database) {
  const selected = [];
  for (const [category, count] of Object.entries(QUESTION_COUNTS)) {
    const picked = sample(database[category], count).map((q) => {
      const options = shuffle([
        { text: q.correct, isCorrect: true },
        ...q.wrong.map((text) => ({ text, isCorrect: false })),
      ]);
      return { ...q, category, options };
    });
    selected.push(...picked);
  }
  return shuffle(selected);
}

function renderQuiz() {
  quizForm.innerHTML = "";
  quiz.forEach((q, index) => {
    const card = document.createElement("article");
    card.className = "question-card";
    card.dataset.questionId = q.id;

    const title = document.createElement("h3");
    title.textContent = `${index + 1}. ${q.question}`;

    const meta = document.createElement("div");
    meta.className = "meta";
    meta.textContent = CATEGORY_LABELS[q.category];

    const optionsWrap = document.createElement("div");
    optionsWrap.className = "options";

    q.options.forEach((opt, optIndex) => {
      const label = document.createElement("label");
      label.className = "option";

      const input = document.createElement("input");
      input.type = "radio";
      input.name = q.id;
      input.value = String(optIndex);
      input.addEventListener("change", updateProgress);

      const span = document.createElement("span");
      span.textContent = opt.text;

      label.append(input, span);
      optionsWrap.appendChild(label);
    });

    card.append(title, meta, optionsWrap);
    quizForm.appendChild(card);
  });
  updateProgress();
}

function updateProgress() {
  const answered = quiz.filter((q) =>
    quizForm.querySelector(`input[name="${q.id}"]:checked`),
  ).length;
  progressText.textContent = `Risposte date: ${answered} di ${quiz.length}`;
}

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, "0");
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function startTimer() {
  clearInterval(timerId);
  timeLeft = QUIZ_DURATION_SECONDS;
  timerEl.textContent = formatTime(timeLeft);
  timerId = setInterval(() => {
    timeLeft -= 1;
    timerEl.textContent = formatTime(Math.max(0, timeLeft));
    if (timeLeft <= 0) {
      clearInterval(timerId);
      submitQuiz(true);
    }
  }, 1000);
}

function getSelectedOptionIndex(questionId) {
  const checked = quizForm.querySelector(`input[name="${questionId}"]:checked`);
  return checked ? Number(checked.value) : null;
}

function submitQuiz(auto = false) {
  if (submitted) return;
  submitted = true;
  clearInterval(timerId);

  const results = quiz.map((q) => {
    const selectedIndex = getSelectedOptionIndex(q.id);
    const correctIndex = q.options.findIndex((o) => o.isCorrect);
    const isCorrect = selectedIndex === correctIndex;
    return { ...q, selectedIndex, correctIndex, isCorrect };
  });

  const errors = results.filter((r) => !r.isCorrect).length;
  const correct = results.length - errors;
  const passed = errors <= PASS_MAX_ERRORS;

  intro.classList.add("hidden");
  quizPanel.classList.add("hidden");
  resultPanel.classList.remove("hidden");

  const badgeClass = passed ? "badge-pass" : "badge-fail";
  const badgeText = passed ? "SUPERATO" : "NON SUPERATO";
  summaryEl.innerHTML = `
    <div style="grid-column: 1 / -1;">
      <span class="${badgeClass}">${badgeText}</span>
      <p>${auto ? "Tempo scaduto: il quiz è stato consegnato automaticamente." : "Quiz consegnato."}</p>
    </div>
    <div class="stat"><span>Risposte corrette</span><strong>${correct}</strong></div>
    <div class="stat"><span>Errori</span><strong>${errors}</strong></div>
    <div class="stat"><span>Limite errori</span><strong>${PASS_MAX_ERRORS}</strong></div>
    <div class="stat"><span>Esito</span><strong>${passed ? "Idoneo" : "Non idoneo"}</strong></div>
  `;

  reviewEl.innerHTML = "";
  results.forEach((r, idx) => {
    const card = document.createElement("article");
    card.className = "question-card";

    const title = document.createElement("h3");
    title.textContent = `${idx + 1}. ${r.question}`;

    const meta = document.createElement("div");
    meta.className = "meta";
    meta.textContent = CATEGORY_LABELS[r.category];

    const optionsWrap = document.createElement("div");
    optionsWrap.className = "options";

    r.options.forEach((opt, i) => {
      const row = document.createElement("div");
      row.className = "option";
      const marker = document.createElement("strong");
      marker.style.minWidth = "2rem";

      if (i === r.correctIndex) {
        row.classList.add("correct");
        marker.textContent = "✓";
      }
      if (i === r.selectedIndex && !opt.isCorrect) {
        row.classList.add("wrong");
        marker.textContent = "✗";
      }
      if (i === r.selectedIndex && opt.isCorrect) {
        marker.textContent = "✓";
      }
      if (!marker.textContent) marker.textContent = "•";

      const text = document.createElement("span");
      text.textContent =
        opt.text + (i === r.selectedIndex ? " (tua risposta)" : "");
      row.append(marker, text);
      optionsWrap.appendChild(row);
    });

    card.append(title, meta, optionsWrap);
    reviewEl.appendChild(card);
  });

  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function startQuiz() {
  try {
    const database = await loadQuestions();
    quiz = buildQuiz(database);
    submitted = false;
    intro.classList.add("hidden");
    resultPanel.classList.add("hidden");
    quizPanel.classList.remove("hidden");
    renderQuiz();
    startTimer();
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (err) {
    console.error(err);
    showLoadError(err.message);
  }
}

startBtn.addEventListener("click", startQuiz);
restartBtn.addEventListener("click", startQuiz);
submitBtn.addEventListener("click", () => submitQuiz(false));
