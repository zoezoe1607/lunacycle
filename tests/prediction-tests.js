"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const appSource = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");

function createAppContext(logs = {}, settings = {}) {
  const storedState = {
    logs,
    settings: {
      cycleLength: 30,
      periodLength: 6,
      lunarOverlay: true,
      ...settings
    }
  };

  const context = {
    console,
    localStorage: {
      getItem: () => JSON.stringify(storedState),
      setItem: () => {}
    },
    window: {
      addEventListener: () => {},
      clearTimeout,
      setTimeout,
      confirm: () => true
    },
    document: {
      addEventListener: () => {},
      querySelector: () => null,
      createElement: () => ({ click() {}, remove() {}, style: {} }),
      body: { appendChild() {} }
    },
    navigator: {},
    location: { protocol: "http:" },
    Intl,
    Date,
    Number,
    Math,
    JSON,
    Array,
    Object,
    Set,
    Map,
    String,
    Boolean,
    RegExp,
    Promise,
    Response: class {},
    Blob: class {},
    URL: {
      createObjectURL: () => "blob:mock",
      revokeObjectURL: () => {}
    },
    FileReader: class {}
  };

  vm.createContext(context);
  vm.runInContext(appSource, context);
  return context;
}

function evaluate(context, expression) {
  const result = vm.runInContext(expression, context);

  if (result && typeof result === "object") {
    return JSON.parse(JSON.stringify(result));
  }

  return result;
}

function periodDay() {
  return { period: true };
}

function testPeriodRunGrouping() {
  const context = createAppContext({
    "2026-01-01": periodDay(),
    "2026-01-02": periodDay(),
    "2026-01-03": periodDay(),
    "2026-01-10": periodDay()
  });

  const runs = evaluate(context, `
    getPeriodRuns().map((run) => ({
      startKey: run.startKey,
      endKey: run.endKey,
      length: run.length
    }))
  `);

  assert.deepEqual(runs, [
    { startKey: "2026-01-01", endKey: "2026-01-03", length: 3 },
    { startKey: "2026-01-10", endKey: "2026-01-10", length: 1 }
  ]);
}

function testMedianCyclePrediction() {
  const context = createAppContext({
    "2026-01-01": periodDay(),
    "2026-01-29": periodDay(),
    "2026-03-01": periodDay(),
    "2026-03-29": periodDay(),
    "2026-05-20": periodDay(),
    "2026-06-19": periodDay()
  });

  const metrics = evaluate(context, `
    (() => {
      const metrics = getCycleMetrics();
      return {
        typicalCycle: metrics.typicalCycle,
        typicalPeriod: metrics.typicalPeriod,
        predictionBasis: metrics.predictionBasis,
        usableCycleLengths: metrics.usableCycleLengths,
        irregular: metrics.irregular
      };
    })()
  `);

  assert.equal(metrics.typicalCycle, 29);
  assert.equal(metrics.typicalPeriod, 1);
  assert.equal(metrics.predictionBasis, "history");
  assert.deepEqual(metrics.usableCycleLengths, [28, 31, 28, 30]);
  assert.equal(metrics.irregular, true);
}

function testFallbackIgnoresOutlierOnlyHistory() {
  const context = createAppContext({
    "2026-01-01": periodDay(),
    "2026-03-01": periodDay()
  }, { cycleLength: 34, periodLength: 5 });

  const metrics = evaluate(context, `
    (() => {
      const metrics = getCycleMetrics();
      return {
        typicalCycle: metrics.typicalCycle,
        typicalPeriod: metrics.typicalPeriod,
        predictionBasis: metrics.predictionBasis,
        predictionCycleLengths: metrics.predictionCycleLengths
      };
    })()
  `);

  assert.equal(metrics.typicalCycle, 34);
  assert.equal(metrics.typicalPeriod, 1);
  assert.equal(metrics.predictionBasis, "fallback");
  assert.deepEqual(metrics.predictionCycleLengths, []);
}

function testPhaseBoundaries() {
  const context = createAppContext();

  assert.equal(evaluate(context, `getPhaseInfo(5, 30, 6).key`), "menstrual");
  assert.equal(evaluate(context, `getPhaseInfo(10, 30, 6).key`), "follicular");
  assert.equal(evaluate(context, `getPhaseInfo(11, 30, 6).key`), "fertile");
  assert.equal(evaluate(context, `getPhaseInfo(16, 30, 6).key`), "ovulation");
  assert.equal(evaluate(context, `getPhaseInfo(17, 30, 6).key`), "fertile");
  assert.equal(evaluate(context, `getPhaseInfo(20, 30, 6).key`), "luteal");
  assert.equal(evaluate(context, `getOvulationDay(30, 6)`), 16);
}

function testRollingCycleDay() {
  const context = createAppContext({
    "2026-01-01": periodDay()
  });

  const cycleDay = evaluate(context, `
    (() => {
      const metrics = getCycleMetrics();
      return getCycleDayForDate(parseDateKey("2026-01-31"), metrics);
    })()
  `);

  assert.equal(cycleDay, 1);
}

function testStaleNextPeriodCopy() {
  const context = createAppContext();

  assert.equal(evaluate(context, `describeNextPeriod(5, 30)`), "in 5 days");
  assert.equal(evaluate(context, `describeNextPeriod(0, 30)`), "due today");
  assert.equal(evaluate(context, `describeNextPeriod(-5, 30)`), "5 days late");
  assert.equal(evaluate(context, `describeNextPeriod(-31, 30)`), "stale — log new start");
}

function testMoonPhaseApproximation() {
  const context = createAppContext();
  const moon = evaluate(context, `
    (() => {
      const info = getMoonInfo(new Date(Date.UTC(2000, 0, 7, 12, 0, 0)));
      return {
        phaseIndex: info.phaseIndex,
        name: info.name,
        illumination: info.illumination,
        lunarDay: info.lunarDay
      };
    })()
  `);

  assert.equal(moon.phaseIndex, 0);
  assert.equal(moon.name, "New Moon");
  assert.equal(moon.lunarDay, 1);
  assert.ok(moon.illumination >= 0 && moon.illumination <= 3);
}

const tests = [
  testPeriodRunGrouping,
  testMedianCyclePrediction,
  testFallbackIgnoresOutlierOnlyHistory,
  testPhaseBoundaries,
  testRollingCycleDay,
  testStaleNextPeriodCopy,
  testMoonPhaseApproximation
];

for (const test of tests) {
  test();
  console.log(`ok - ${test.name}`);
}

console.log(`${tests.length} prediction tests passed.`);
