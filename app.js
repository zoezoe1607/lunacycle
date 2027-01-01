"use strict";

const STORAGE_KEY = "lunacycle-state-v1";
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const SYNODIC_MONTH = 29.530588853;
const KNOWN_NEW_MOON_UTC = Date.UTC(2000, 0, 6, 18, 14, 0);

const FLOW_LABELS = {
  light: "🩸 Light",
  medium: "🩸🩸 Medium",
  heavy: "🩸🩸🩸 Heavy",
  "very-heavy": "🩸🩸🩸🩸 Very heavy"
};

const OPTION_LISTS = {
  symptoms: [
    "Acne", "Appetite", "Backache", "Bloating", "Constipation", "Cramps", "Cravings",
    "Diarrhea", "Dizziness", "Fatigue", "Headache", "Hot flashes", "Indigestion",
    "Insomnia", "Migraine", "Nausea", "Pain during sex", "Sex drive", "Sick",
    "Sore Breasts", "Vaginal Pain"
  ],
  moods: [
    "Angry", "Anxious", "Calm", "Emotional", "Depressed", "Energetic", "Excited",
    "Focused", "Frustrated", "Guilt", "Happy", "In love", "Irritated", "Sensitive",
    "Moody", "Obsessive", "Restless", "Sad", "Self-Critical", "Tired"
  ],
  exercise: ["none", "cycling", "jogging", "pilates", "walking", "yoga", "weights", "pottery"],
  meds: ["Alcohol", "Antidepressant", "Caffeine", "Melatonin", "Nicotine", "Vitamins", "herbal tea"]
};

const MOON_PHASES = [
  { name: "New Moon", emoji: "🌑" },
  { name: "Waxing Crescent", emoji: "🌒" },
  { name: "First Quarter", emoji: "🌓" },
  { name: "Waxing Gibbous", emoji: "🌔" },
  { name: "Full Moon", emoji: "🌕" },
  { name: "Waning Gibbous", emoji: "🌖" },
  { name: "Last Quarter", emoji: "🌗" },
  { name: "Waning Crescent", emoji: "🌘" }
];

let state = loadState();
let viewDate = startOfDay(new Date());
let deferredInstallPrompt = null;
let toastTimer = null;

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  const installButton = document.getElementById("installButton");
  if (installButton) installButton.classList.remove("hidden");
});

document.addEventListener("DOMContentLoaded", init);

function init() {
  buildOptionLists();
  attachEvents();
  setSettingsInputs();

  const todayKey = toDateKey(new Date());
  document.getElementById("logDate").value = todayKey;
  populateForm(todayKey);
  render();
  registerServiceWorker();
}

function $(selector) {
  return document.querySelector(selector);
}

function createDefaultState() {
  return {
    logs: {},
    settings: {
      cycleLength: 30,
      periodLength: 6,
      lunarOverlay: true
    }
  };
}

function loadState() {
  const fallback = createDefaultState();

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return fallback;

    const parsed = JSON.parse(saved);
    return {
      logs: parsed && typeof parsed.logs === "object" && parsed.logs !== null ? parsed.logs : {},
      settings: {
        ...fallback.settings,
        ...(parsed && typeof parsed.settings === "object" && parsed.settings !== null ? parsed.settings : {})
      }
    };
  } catch (error) {
    console.warn("Could not load LunaCycle state:", error);
    return fallback;
  }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    console.error("Could not save LunaCycle state:", error);
    showToast("Could not save locally. Your browser storage may be full or blocked.");
    return false;
  }
}

function attachEvents() {
  $("#logForm").addEventListener("submit", handleLogSubmit);
  $("#logDate").addEventListener("change", (event) => populateForm(event.target.value));
  $("#deleteLogButton").addEventListener("click", deleteCurrentLog);
  $("#logTodayButton").addEventListener("click", logBleedingToday);

  $("#flow").addEventListener("change", (event) => {
    if (event.target.value) $("#periodDay").checked = true;
  });

  $("#previousMonth").addEventListener("click", () => changeMonth(-1));
  $("#nextMonth").addEventListener("click", () => changeMonth(1));

  $("#cycleLengthSetting").addEventListener("change", updateSettingsFromInputs);
  $("#periodLengthSetting").addEventListener("change", updateSettingsFromInputs);
  $("#lunarOverlaySetting").addEventListener("change", updateSettingsFromInputs);

  $("#exportButton").addEventListener("click", exportBackup);
  $("#importButton").addEventListener("click", () => $("#importFile").click());
  $("#importFile").addEventListener("change", handleImportFile);
  $("#clearButton").addEventListener("click", clearLocalData);

  $("#installButton").addEventListener("click", installApp);
}

function buildOptionLists() {
  const containers = {
    symptoms: $("#symptomsOptions"),
    moods: $("#moodsOptions"),
    exercise: $("#exerciseOptions"),
    meds: $("#medsOptions")
  };

  Object.entries(containers).forEach(([key, container]) => {
    container.innerHTML = "";

    OPTION_LISTS[key].forEach((option) => {
      const label = document.createElement("label");
      label.className = "chip";

      const input = document.createElement("input");
      input.type = "checkbox";
      input.value = option;

      const span = document.createElement("span");
      span.textContent = option;

      label.append(input, span);
      container.appendChild(label);
    });
  });
}

function handleLogSubmit(event) {
  event.preventDefault();

  const dateKey = $("#logDate").value;
  if (!isValidDateKey(dateKey)) {
    showToast("Pick a valid date first.");
    return;
  }

  const log = collectLogFromForm();

  if (isEmptyLog(log)) {
    delete state.logs[dateKey];
  } else {
    state.logs[dateKey] = {
      ...log,
      updatedAt: new Date().toISOString()
    };
  }

  if (persist()) {
    render();
    populateForm(dateKey);
    showToast("Saved. Your predictions updated.");
  }
}

function collectLogFromForm() {
  return {
    period: $("#periodDay").checked,
    flow: $("#flow").value,
    cramps: $("#cramps").value,
    energy: $("#energy").value ? Number($("#energy").value) : null,
    intimate: $("#intimate").checked,
    symptoms: collectCheckboxValues("#symptomsOptions"),
    moods: collectCheckboxValues("#moodsOptions"),
    exercise: collectCheckboxValues("#exerciseOptions"),
    meds: collectCheckboxValues("#medsOptions"),
    notes: $("#notes").value.trim()
  };
}

function isEmptyLog(log) {
  return !log.period &&
    !log.flow &&
    !log.cramps &&
    !log.energy &&
    !log.intimate &&
    log.symptoms.length === 0 &&
    log.moods.length === 0 &&
    log.exercise.length === 0 &&
    log.meds.length === 0 &&
    !log.notes;
}

function populateForm(dateKey) {
  if (!isValidDateKey(dateKey)) return;

  const log = state.logs[dateKey] || {};
  $("#logDate").value = dateKey;
  $("#periodDay").checked = Boolean(log.period);
  $("#flow").value = typeof log.flow === "string" ? log.flow : "";
  $("#cramps").value = typeof log.cramps === "string" ? log.cramps : "";
  $("#energy").value = log.energy ? String(log.energy) : "";
  $("#intimate").checked = Boolean(log.intimate);
  $("#notes").value = typeof log.notes === "string" ? log.notes : "";

  setCheckboxValues("#symptomsOptions", log.symptoms);
  setCheckboxValues("#moodsOptions", log.moods);
  setCheckboxValues("#exerciseOptions", log.exercise);
  setCheckboxValues("#medsOptions", log.meds);

  $("#deleteLogButton").disabled = !state.logs[dateKey];
  $("#logTitle").textContent = state.logs[dateKey]
    ? `Edit ${formatDateShort(parseDateKey(dateKey))}`
    : "How are you feeling?";
}

function collectCheckboxValues(containerSelector) {
  return Array.from(document.querySelectorAll(`${containerSelector} input:checked`))
    .map((input) => input.value);
}

function setCheckboxValues(containerSelector, values) {
  const selected = new Set(Array.isArray(values) ? values : []);
  document.querySelectorAll(`${containerSelector} input[type="checkbox"]`).forEach((input) => {
    input.checked = selected.has(input.value);
  });
}

function logBleedingToday() {
  const todayKey = toDateKey(new Date());
  $("#logDate").value = todayKey;
  populateForm(todayKey);
  $("#periodDay").checked = true;

  if (!$("#flow").value) $("#flow").value = "medium";

  $("#log").scrollIntoView({ behavior: "smooth", block: "start" });
  showToast("Bleeding day marked. Add flow or symptoms if you want, then save.");
}

function deleteCurrentLog() {
  const dateKey = $("#logDate").value;
  if (!state.logs[dateKey]) return;

  const shouldDelete = window.confirm(`Delete the log for ${formatDate(parseDateKey(dateKey))}?`);
  if (!shouldDelete) return;

  delete state.logs[dateKey];
  if (persist()) {
    render();
    populateForm(dateKey);
    showToast("Deleted that day.");
  }
}

function changeMonth(direction) {
  viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() + direction, 1);
  renderCalendar();
}

function render() {
  renderToday();
  renderCalendar();
  renderInsights();
  renderMoonPattern();
  renderForecast();
  renderHistory();
}

function renderToday() {
  const today = startOfDay(new Date());
  const todayKey = toDateKey(today);
  const metrics = getCycleMetrics();
  const prediction = getPrediction(metrics);
  const moon = getMoonInfo(today);
  const nextNewMoon = findNextMoonPhase(0, today);
  const nextFullMoon = findNextMoonPhase(0.5, today);

  $("#todayDate").textContent = formatDateShort(today);

  if (!prediction.hasData) {
    $("#todayContent").innerHTML = `
      <div class="empty-state">
        <strong>No cycle data yet.</strong><br>
        Log your first bleeding day and LunaCycle will start estimating your next period, fertile window, ovulation day, and phase timeline.
      </div>
    `;
  } else {
    const phase = getPhaseInfo(prediction.currentCycleDay, metrics.typicalCycle, metrics.typicalPeriod);
    const nextPeriodText = describeNextPeriod(prediction.daysUntilExpectedPeriod, metrics.typicalCycle);
    const loggedToday = state.logs[todayKey] && state.logs[todayKey].period ? "Yes" : "No";

    $("#todayContent").innerHTML = `
      <div class="cycle-day">
        <strong>Day ${prediction.currentCycleDay}</strong>
        <span>Current cycle day</span>
      </div>
      <div class="status-grid">
        <div class="status-item">
          <span>Phase</span>
          <strong>${phase.label}</strong>
        </div>
        <div class="status-item">
          <span>Next period</span>
          <strong>${nextPeriodText}</strong>
        </div>
        <div class="status-item">
          <span>Bleeding today</span>
          <strong>${loggedToday}</strong>
        </div>
      </div>
    `;
  }

  $("#moonContent").innerHTML = `
    <div class="moon-hero">
      <div class="moon-emoji" aria-hidden="true">${moon.emoji}</div>
      <div>
        <h3>${moon.name}</h3>
        <p>${moon.illumination}% illuminated · lunar day ${moon.lunarDay}</p>
      </div>
    </div>
    <div class="status-grid">
      <div class="status-item">
        <span>Next new moon</span>
        <strong>${formatDateShort(nextNewMoon)}</strong>
      </div>
      <div class="status-item">
        <span>Next full moon</span>
        <strong>${formatDateShort(nextFullMoon)}</strong>
      </div>
      <div class="status-item">
        <span>Source</span>
        <strong>On-device</strong>
      </div>
    </div>
  `;
}

function renderCalendar() {
  const grid = $("#calendarGrid");
  const monthLabel = $("#monthLabel");
  const metrics = getCycleMetrics();
  const today = startOfDay(new Date());
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstOfMonth = new Date(year, month, 1);
  const mondayOffset = (firstOfMonth.getDay() + 6) % 7;
  const gridStart = addDays(firstOfMonth, -mondayOffset);

  monthLabel.textContent = new Intl.DateTimeFormat(undefined, {
    month: "long",
    year: "numeric"
  }).format(firstOfMonth);

  grid.innerHTML = "";

  for (let index = 0; index < 42; index += 1) {
    const date = addDays(gridStart, index);
    const dateKey = toDateKey(date);
    const log = state.logs[dateKey];
    const moon = getMoonInfo(date);
    const classes = ["day-cell"];
    const labels = [formatDate(date)];

    if (date.getMonth() !== month) classes.push("other-month");
    if (isSameDay(date, today)) classes.push("today");

    if (log && log.period) {
      classes.push("logged-period");
      labels.push("logged period");
    } else if (metrics.lastStart && date >= today) {
      const cycleDay = getCycleDayForDate(date, metrics);
      const phase = getPhaseInfo(cycleDay, metrics.typicalCycle, metrics.typicalPeriod);

      if (phase.key === "menstrual") {
        classes.push("predicted-period");
        labels.push("predicted period");
      } else if (phase.key === "ovulation") {
        classes.push("ovulation");
        labels.push("estimated ovulation");
      } else if (phase.key === "fertile") {
        classes.push("fertile");
        labels.push("fertile window");
      }
    }

    const button = document.createElement("button");
    button.type = "button";
    button.className = classes.join(" ");
    button.dataset.date = dateKey;
    button.setAttribute("aria-label", labels.join(", "));

    const dayNumber = document.createElement("span");
    dayNumber.className = "day-number";
    dayNumber.textContent = String(date.getDate());
    button.appendChild(dayNumber);

    if (state.settings.lunarOverlay) {
      const moonSpan = document.createElement("span");
      moonSpan.className = "day-moon";
      moonSpan.textContent = moon.emoji;
      moonSpan.title = moon.name;
      button.appendChild(moonSpan);
    }

    const marker = document.createElement("span");
    marker.className = "day-marker";
    button.appendChild(marker);

    button.addEventListener("click", () => {
      populateForm(dateKey);
      $("#log").scrollIntoView({ behavior: "smooth", block: "start" });
    });

    grid.appendChild(button);
  }
}

function renderInsights() {
  const metrics = getCycleMetrics();
  const container = $("#insightsContent");

  if (!metrics.lastStart) {
    container.innerHTML = `<div class="empty-state">Log at least one bleeding day to unlock cycle insights.</div>`;
    return;
  }

  const irregularText = metrics.irregular
    ? "Worth watching"
    : "Looks steady enough";
  const irregularSmall = metrics.irregular
    ? "Your logged gaps vary a lot. Missing logs can also make this look worse than it is."
    : "Your recent usable cycle lengths are fairly consistent.";

  const cycleBasis = metrics.predictionCycleLengths.length
    ? `${metrics.predictionCycleLengths.length} usable recent cycle${metrics.predictionCycleLengths.length === 1 ? "" : "s"}`
    : "Using fallback setting until a usable 21–45 day gap is logged";
  const periodBasis = metrics.predictionPeriodLengths.length
    ? `${metrics.predictionPeriodLengths.length} recent period${metrics.predictionPeriodLengths.length === 1 ? "" : "s"}`
    : "Using fallback period length until a usable run is logged";

  container.innerHTML = `
    ${statRow("Typical cycle", `${metrics.typicalCycle} days`, cycleBasis)}
    ${statRow("Typical period", `${metrics.typicalPeriod} days`, periodBasis)}
    ${statRow("Logged periods", `${metrics.runs.length}`, "Consecutive bleeding days grouped automatically")}
    ${statRow("Last period", formatDate(metrics.lastStart), `Started during ${getMoonInfo(metrics.lastStart).name}`)}
    ${statRow("Regularity", irregularText, irregularSmall)}
  `;
}

function renderMoonPattern() {
  const metrics = getCycleMetrics();
  const container = $("#moonPatternContent");

  if (!metrics.lastStart) {
    container.innerHTML = `<div class="empty-state">Your moon-phase pattern will appear after you log period start dates.</div>`;
    return;
  }

  const starts = metrics.starts.slice(-8);
  const counts = new Map();

  starts.forEach((start) => {
    const moon = getMoonInfo(start);
    const key = `${moon.emoji} ${moon.name}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  });

  const rows = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([phase, count]) => statRow(phase, `${count} start${count === 1 ? "" : "s"}`, "Last 8 period starts"))
    .join("");

  const today = startOfDay(new Date());
  let nextPeriod = addDays(metrics.lastStart, metrics.typicalCycle);

  while (nextPeriod < today) {
    nextPeriod = addDays(nextPeriod, metrics.typicalCycle);
  }

  const nextMoon = getMoonInfo(nextPeriod);

  container.innerHTML = `
    ${rows}
    ${statRow("Next estimated period", `${nextMoon.emoji} ${nextMoon.name}`, formatDate(nextPeriod))}
  `;
}

function renderForecast() {
  const metrics = getCycleMetrics();
  const container = $("#forecastContent");

  if (!metrics.lastStart) {
    container.innerHTML = `<div class="empty-state">No forecast yet. Log a bleeding day first — preferably the first day of your most recent period.</div>`;
    return;
  }

  const today = startOfDay(new Date());
  const expectedFirst = addDays(metrics.lastStart, metrics.typicalCycle);
  let firstForecast = expectedFirst;

  while (firstForecast < today) {
    firstForecast = addDays(firstForecast, metrics.typicalCycle);
  }

  const staleWarning = expectedFirst < today
    ? `<div class="empty-state"><strong>Heads up:</strong> your last logged period started ${diffDays(metrics.lastStart, today)} days ago. These are rolling estimates until you log a new period start.</div>`
    : "";
  const cards = [];

  for (let cycleOffset = 0; cycleOffset < 3; cycleOffset += 1) {
    const start = addDays(firstForecast, cycleOffset * metrics.typicalCycle);
    const end = addDays(start, metrics.typicalPeriod - 1);
    const ovulationDay = getOvulationDay(metrics.typicalCycle, metrics.typicalPeriod);
    const fertileStartDay = Math.max(1, ovulationDay - 5);
    const fertileEndDay = Math.min(metrics.typicalCycle, ovulationDay + 1);
    const ovulation = addDays(start, ovulationDay - 1);
    const fertileStart = addDays(start, fertileStartDay - 1);
    const fertileEnd = addDays(start, fertileEndDay - 1);
    const moon = getMoonInfo(start);
    const label = cycleOffset === 0
      ? (start < today ? "Expected / late" : "Next estimate")
      : `Cycle +${cycleOffset}`;

    cards.push(`
      <article class="forecast-card">
        <div>
          <h3>${label}: ${formatDate(start)}</h3>
          <p><strong>Period:</strong> ${formatDateShort(start)} – ${formatDateShort(end)}</p>
          <p><strong>Fertile window:</strong> ${formatDateShort(fertileStart)} – ${formatDateShort(fertileEnd)}</p>
          <p><strong>Estimated ovulation:</strong> ${formatDate(ovulation)}</p>
        </div>
        <div class="forecast-moon" title="${moon.name} at estimated period start">
          <span aria-hidden="true">${moon.emoji}</span>
          <strong>${moon.name}</strong>
        </div>
      </article>
    `);
  }

  container.innerHTML = staleWarning + cards.join("");
}

function renderHistory() {
  const metrics = getCycleMetrics();
  const container = $("#historyContent");

  if (metrics.runs.length === 0) {
    container.innerHTML = `<div class="empty-state">No period history yet.</div>`;
    return;
  }

  const rows = metrics.runs
    .slice()
    .reverse()
    .slice(0, 10)
    .map((run, index, reversedRuns) => {
      const previous = reversedRuns[index + 1];
      const cycleGap = previous ? diffDays(previous.start, run.start) : null;
      const moon = getMoonInfo(run.start);

      return `
        <article class="history-card">
          <div>
            <h3>${formatDate(run.start)} – ${formatDateShort(run.end)}</h3>
            <p>${run.length} day${run.length === 1 ? "" : "s"} bleeding${cycleGap ? ` · ${cycleGap} days since previous start` : ""}</p>
          </div>
          <div class="history-moon" title="${moon.name} at period start">
            <span aria-hidden="true">${moon.emoji}</span>
            <strong>${moon.name}</strong>
          </div>
        </article>
      `;
    });

  container.innerHTML = rows.join("");
}

function statRow(label, value, detail) {
  return `
    <div class="stat">
      <div>
        <span>${label}</span>
        ${detail ? `<small>${detail}</small>` : ""}
      </div>
      <strong>${value}</strong>
    </div>
  `;
}

function getPrediction(metrics = getCycleMetrics()) {
  if (!metrics.lastStart) {
    return { hasData: false, metrics };
  }

  const today = startOfDay(new Date());
  const currentCycleDay = diffDays(metrics.lastStart, today) + 1;
  const expectedNextPeriod = addDays(metrics.lastStart, metrics.typicalCycle);
  const daysUntilExpectedPeriod = diffDays(today, expectedNextPeriod);

  return {
    hasData: true,
    metrics,
    currentCycleDay,
    expectedNextPeriod,
    daysUntilExpectedPeriod
  };
}

function getCycleMetrics() {
  const runs = getPeriodRuns();
  const starts = runs.map((run) => run.start);
  const cycleLengths = [];

  for (let index = 1; index < starts.length; index += 1) {
    cycleLengths.push(diffDays(starts[index - 1], starts[index]));
  }

  const usableCycleLengths = cycleLengths.filter((length) => length >= 21 && length <= 45);
  const predictionCycleLengths = usableCycleLengths.slice(-6);
  const fallbackCycleLength = clampNumber(Number(state.settings.cycleLength), 15, 120, 30);
  const typicalCycle = Math.round(median(predictionCycleLengths)) || fallbackCycleLength;
  const predictionBasis = predictionCycleLengths.length ? "history" : "fallback";

  const periodLengths = runs.map((run) => run.length);
  const usablePeriodLengths = periodLengths.filter((length) => length >= 1 && length <= 10);
  const predictionPeriodLengths = usablePeriodLengths.slice(-6);
  const fallbackPeriodLength = clampNumber(Number(state.settings.periodLength), 1, 15, 6);
  const typicalPeriod = Math.round(median(predictionPeriodLengths)) || fallbackPeriodLength;
  const periodPredictionBasis = predictionPeriodLengths.length ? "history" : "fallback";

  const irregular = cycleLengths.length >= 3 && (
    cycleLengths.some((length) => length < 21 || length > 45) ||
    Math.max(...cycleLengths) - Math.min(...cycleLengths) > 14
  );

  return {
    runs,
    starts,
    cycleLengths,
    usableCycleLengths,
    predictionCycleLengths,
    periodLengths,
    predictionPeriodLengths,
    typicalCycle,
    typicalPeriod,
    predictionBasis,
    periodPredictionBasis,
    lastStart: starts.length ? starts[starts.length - 1] : null,
    lastRun: runs.length ? runs[runs.length - 1] : null,
    irregular
  };
}

function getPeriodRuns() {
  const dateKeys = Object.keys(state.logs)
    .filter((key) => isValidDateKey(key) && state.logs[key] && state.logs[key].period)
    .sort();

  const runs = [];

  dateKeys.forEach((key) => {
    const date = parseDateKey(key);
    const lastRun = runs[runs.length - 1];

    if (lastRun && diffDays(lastRun.end, date) === 1) {
      lastRun.end = date;
      lastRun.endKey = key;
      lastRun.length += 1;
    } else {
      runs.push({
        start: date,
        end: date,
        startKey: key,
        endKey: key,
        length: 1
      });
    }
  });

  return runs;
}

function getPhaseInfo(cycleDay, cycleLength, periodLength) {
  const ovulationDay = getOvulationDay(cycleLength, periodLength);
  const fertileStart = Math.max(1, ovulationDay - 5);
  const fertileEnd = Math.min(cycleLength, ovulationDay + 1);

  if (cycleDay <= periodLength) {
    return { key: "menstrual", label: "Menstrual" };
  }

  if (cycleDay === ovulationDay) {
    return { key: "ovulation", label: "Est. ovulation" };
  }

  if (cycleDay >= fertileStart && cycleDay <= fertileEnd) {
    return { key: "fertile", label: "Fertile window" };
  }

  if (cycleDay < ovulationDay) {
    return { key: "follicular", label: "Follicular" };
  }

  return { key: "luteal", label: "Luteal" };
}

function getOvulationDay(cycleLength, periodLength) {
  return Math.max(periodLength + 1, cycleLength - 14);
}

function getCycleDayForDate(date, metrics) {
  if (!metrics.lastStart) return null;

  const difference = diffDays(metrics.lastStart, date);
  return ((difference % metrics.typicalCycle) + metrics.typicalCycle) % metrics.typicalCycle + 1;
}

function describeNextPeriod(daysUntil, cycleLength) {
  if (daysUntil > 0) return `in ${daysUntil} day${daysUntil === 1 ? "" : "s"}`;
  if (daysUntil === 0) return "due today";

  const daysLate = Math.abs(daysUntil);
  if (daysLate > cycleLength) return "stale — log new start";

  return `${daysLate} day${daysLate === 1 ? "" : "s"} late`;
}

function getMoonInfo(date) {
  const utcNoon = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0);
  let age = (utcNoon - KNOWN_NEW_MOON_UTC) / MS_PER_DAY;
  age = ((age % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH;

  const phaseValue = age / SYNODIC_MONTH;
  const phaseIndex = Math.round(phaseValue * 8) % 8;
  const illumination = Math.round(((1 - Math.cos(2 * Math.PI * phaseValue)) / 2) * 100);
  const phase = MOON_PHASES[phaseIndex];

  return {
    age,
    phaseValue,
    phaseIndex,
    name: phase.name,
    emoji: phase.emoji,
    illumination,
    lunarDay: Math.max(1, Math.round(age))
  };
}

function findNextMoonPhase(targetPhase, fromDate) {
  let bestDate = startOfDay(fromDate);
  let bestDistance = Number.POSITIVE_INFINITY;

  for (let offset = 0; offset <= 45; offset += 1) {
    const candidate = addDays(fromDate, offset);
    const phase = getMoonInfo(candidate).phaseValue;
    const directDistance = Math.abs(phase - targetPhase);
    const circularDistance = Math.min(directDistance, 1 - directDistance);

    if (circularDistance < bestDistance) {
      bestDistance = circularDistance;
      bestDate = candidate;
    }
  }

  return bestDate;
}

function setSettingsInputs() {
  $("#cycleLengthSetting").value = String(state.settings.cycleLength || 30);
  $("#periodLengthSetting").value = String(state.settings.periodLength || 6);
  $("#lunarOverlaySetting").checked = Boolean(state.settings.lunarOverlay);
}

function updateSettingsFromInputs() {
  state.settings.cycleLength = clampNumber(Number($("#cycleLengthSetting").value), 15, 120, 30);
  state.settings.periodLength = clampNumber(Number($("#periodLengthSetting").value), 1, 15, 6);
  state.settings.lunarOverlay = $("#lunarOverlaySetting").checked;

  setSettingsInputs();
  if (persist()) {
    render();
    showToast("Settings saved.");
  }
}

function exportBackup() {
  const payload = {
    app: "LunaCycle",
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: state.settings,
    logs: state.logs
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `lunacycle-backup-${toDateKey(new Date())}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);

  showToast("Backup exported.");
}

function handleImportFile(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  const reader = new FileReader();

  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      importBackup(parsed);
    } catch (error) {
      console.error("Import failed:", error);
      showToast("That file is not valid LunaCycle JSON.");
    } finally {
      event.target.value = "";
    }
  };

  reader.onerror = () => {
    event.target.value = "";
    showToast("Could not read that file.");
  };

  reader.readAsText(file);
}

function importBackup(payload) {
  if (!payload || typeof payload !== "object" || typeof payload.logs !== "object" || payload.logs === null) {
    showToast("That backup does not contain a logs object.");
    return;
  }

  const cleanLogs = {};

  Object.entries(payload.logs).forEach(([dateKey, log]) => {
    if (!isValidDateKey(dateKey) || !log || typeof log !== "object") return;
    cleanLogs[dateKey] = sanitizeLog(log);
  });

  state.logs = {
    ...state.logs,
    ...cleanLogs
  };

  if (payload.settings && typeof payload.settings === "object") {
    state.settings.cycleLength = clampNumber(Number(payload.settings.cycleLength), 15, 120, state.settings.cycleLength || 30);
    state.settings.periodLength = clampNumber(Number(payload.settings.periodLength), 1, 15, state.settings.periodLength || 6);
    state.settings.lunarOverlay = typeof payload.settings.lunarOverlay === "boolean"
      ? payload.settings.lunarOverlay
      : state.settings.lunarOverlay;
  }

  if (persist()) {
    setSettingsInputs();
    render();
    populateForm($("#logDate").value || toDateKey(new Date()));
    showToast(`Imported ${Object.keys(cleanLogs).length} day${Object.keys(cleanLogs).length === 1 ? "" : "s"}.`);
  }
}

function sanitizeLog(log) {
  return {
    period: Boolean(log.period || log.flow),
    flow: Object.prototype.hasOwnProperty.call(FLOW_LABELS, log.flow) ? log.flow : "",
    cramps: ["None", "Okay", "Bad", "horrible"].includes(log.cramps) ? log.cramps : "",
    energy: clampNumber(Number(log.energy), 1, 5, null),
    intimate: Boolean(log.intimate),
    symptoms: sanitizeArray(log.symptoms, OPTION_LISTS.symptoms),
    moods: sanitizeArray(log.moods, OPTION_LISTS.moods),
    exercise: sanitizeArray(log.exercise, OPTION_LISTS.exercise),
    meds: sanitizeArray(log.meds, OPTION_LISTS.meds),
    notes: typeof log.notes === "string" ? log.notes.slice(0, 2000) : "",
    updatedAt: typeof log.updatedAt === "string" ? log.updatedAt : new Date().toISOString()
  };
}

function sanitizeArray(value, allowedValues) {
  if (!Array.isArray(value)) return [];
  const allowed = new Set(allowedValues);
  return value.map(String).filter((item) => allowed.has(item));
}

function clearLocalData() {
  const shouldClear = window.confirm("Clear every LunaCycle log stored on this device? Export a backup first if you care about it.");
  if (!shouldClear) return;

  state = createDefaultState();

  if (persist()) {
    setSettingsInputs();
    const todayKey = toDateKey(new Date());
    $("#logDate").value = todayKey;
    populateForm(todayKey);
    render();
    showToast("Local data cleared.");
  }
}

async function installApp() {
  if (!deferredInstallPrompt) {
    showToast("On iPhone, use Share → Add to Home Screen. On Android, use the browser install option.");
    return;
  }

  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  $("#installButton").classList.add("hidden");
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  if (location.protocol === "file:") return;

  navigator.serviceWorker.register("./sw.js").catch((error) => {
    console.warn("Service worker registration failed:", error);
  });
}

function median(values) {
  const numbers = values
    .map(Number)
    .filter((value) => Number.isFinite(value))
    .sort((a, b) => a - b);

  if (numbers.length === 0) return null;

  const middle = Math.floor(numbers.length / 2);
  if (numbers.length % 2 === 1) return numbers[middle];
  return (numbers[middle - 1] + numbers[middle]) / 2;
}

function clampNumber(value, min, max, fallback) {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function startOfDay(date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function addDays(date, days) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return startOfDay(copy);
}

function diffDays(fromDate, toDate) {
  return Math.round((startOfDay(toDate).getTime() - startOfDay(fromDate).getTime()) / MS_PER_DAY);
}

function isSameDay(first, second) {
  return toDateKey(first) === toDateKey(second);
}

function toDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseDateKey(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function isValidDateKey(dateKey) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
  const date = parseDateKey(dateKey);
  return toDateKey(date) === dateKey;
}

function formatDate(date) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric"
  }).format(date);
}

function formatDateShort(date) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric"
  }).format(date);
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");

  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toast.classList.remove("show");
  }, 2800);
}
