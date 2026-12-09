import assert from "node:assert/strict";
import { test } from "node:test";
import "./helpers/alias-hooks.mjs";
// 별칭·확장자 없는 import 는 alias-hooks 가 훀에 연결한 뒤 동적으로 가져온다
const {
  alignSeries,
  downsample,
  equityChart,
  fmtPct,
  fmtPctPlain,
  headline,
  logTicks,
  paramText,
  rankRuns,
  unstableParams,
  verdicts,
} = await import("../src/domains/stock/lib/backtest.ts");

const stats = (sharpe, cagr = 0.1, mdd = -0.15, exposure = 0.5) => ({
  cagr,
  max_drawdown: mdd,
  sharpe,
  exposure,
  trades_per_year: 4,
});

const bench = stats(1.1, 0.24, -0.3);

function run(over) {
  return {
    id: 1,
    strategy_id: "ma_price",
    family: "trend",
    mode: "walk_forward",
    params: { n: 100, adx_min: 0, obv_up: 1, above_sma200: 0 },
    grid: {},
    metrics: { oos: stats(1.3), benchmark_oos: bench, full_sample: stats(1.25), overfit_gap_sharpe: -0.05 },
    equity: [],
    detail: {},
    start_date: "2019-10-14",
    end_date: "2026-10-16",
    tickers: 123,
    duration_ms: 15000,
    created_at: "2026-12-09T07:00:00Z",
    ...over,
  };
}

test("내세우는 지표 — walk-forward 는 OOS, 전체 구간 실행은 full 과 벤치마크", () => {
  assert.equal(headline(run({})).stats.sharpe, 1.3);
  assert.equal(headline(run({})).gap, -0.05);
  const full = run({ mode: "full", metrics: { full: stats(0.9), benchmark: bench } });
  assert.equal(headline(full).stats.sharpe, 0.9);
  assert.equal(headline(full).benchmark.sharpe, 1.1);
  assert.equal(headline(full).gap, null);
});

test("판정 — 보유 상회·낙폭 축소·과적합 없음은 좋음, 격차가 크면 과적합 경고", () => {
  const texts = verdicts(run({})).map((v) => v.text);
  assert.ok(texts.some((t) => t.includes("단순 보유보다 Sharpe +0.20 높음")));
  assert.ok(texts.some((t) => t.includes("최대 낙폭은 보유의 50%")));
  assert.ok(texts.some((t) => t.includes("과적합 없음")));
  assert.equal(verdicts(run({}))[0].tone, "good");

  const overfit = verdicts(run({ metrics: { oos: stats(0.2, 0.02, -0.2, 0.15), benchmark_oos: bench, full_sample: stats(0.65), overfit_gap_sharpe: 0.45 } }));
  assert.equal(overfit[0].tone, "bad");
  assert.ok(overfit.some((v) => v.tone === "bad" && v.text.includes("과적합 경고") && v.text.includes("+0.45")));
  assert.ok(overfit.some((v) => v.tone === "warn" && v.text.includes("현금이 많아")));

  const windows = Array.from({ length: 6 }, (_, i) => ({
    train: `t${i}`,
    test: `w${i}`,
    best: { n: 50 + i },
    train_sharpe: 1,
    test_sharpe: i < 4 ? -0.5 : 1,
    test_cagr: 0.1,
    test_max_drawdown: -0.1,
  }));
  const picks = { n: { "50.0": 4, "100.0": 2 }, adx_min: { "0.0": 3, "20.0": 3 } };
  const withWindows = verdicts(run({ detail: { windows, pick_counts: picks } }));
  assert.ok(withWindows.some((v) => v.tone === "warn" && v.text.includes("6창 중 4창이 손실")));
  assert.ok(withWindows.some((v) => v.tone === "warn" && v.text.includes("창마다 바뀐 파라미터: 기간")));
  assert.ok(withWindows.some((v) => v.tone === "muted" && v.text.includes("필터")));
  assert.deepEqual(unstableParams(run({ detail: { pick_counts: picks } })), ["n", "adx_min"]);
  // 지표가 없으면 판정도 없다
  assert.deepEqual(verdicts(run({ metrics: {} })), []);
});

test("순위는 내세우는 Sharpe 내림차순, 가족 필터가 있다", () => {
  const a = run({ id: 1, strategy_id: "a", family: "trend", metrics: { oos: stats(0.5), benchmark_oos: bench } });
  const b = run({ id: 2, strategy_id: "b", family: "momentum", metrics: { oos: stats(1.4), benchmark_oos: bench } });
  const c = run({ id: 3, strategy_id: "c", family: "trend", mode: "full", metrics: { full: stats(0.9), benchmark: bench } });
  assert.deepEqual(rankRuns([a, b, c]).map((r) => r.id), [2, 3, 1]);
  assert.deepEqual(rankRuns([a, b, c], "trend").map((r) => r.id), [3, 1]);
  assert.deepEqual(rankRuns([a, b, c], "mean_revert"), []);
});

test("파라미터 표기 — 끈 필터는 빼고 켠 필터는 '켬'", () => {
  assert.equal(paramText({ fast: 50, slow: 200, adx_min: 0, obv_up: 1, above_sma200: 0 }), "단기 MA 50 · 장기 MA 200 · OBV 상승만 켬");
  assert.equal(paramText({ k: 1.5, unknown_key: 3 }), "k (σ 배수) 1.5 · unknown_key 3");
});

test("퍼센트 표기 — 수익률은 부호, 노출은 부호 없이", () => {
  assert.equal(fmtPct(0.837), "+83.7%");
  assert.equal(fmtPct(-0.47), "-47.0%");
  assert.equal(fmtPctPlain(1.0), "100.0%");
  assert.equal(fmtPctPlain(0.454, 0), "45%");
  assert.equal(fmtPctPlain(null), "-");
});

test("곡선 정렬 — 날짜 기준으로 맞추고 한쪽에 없는 날은 null", () => {
  const r = alignSeries(
    [
      ["d1", 1],
      ["d2", 2],
      ["d3", 3],
    ],
    [
      ["d2", 1.5],
      ["d3", 2],
      ["d4", 3],
    ],
  );
  assert.deepEqual(r.dates, ["d1", "d2", "d3", "d4"]);
  assert.deepEqual(r.a, [1, 2, 3, null]);
  assert.deepEqual(r.b, [null, 1.5, 2, 3]);
});

test("곡선 정렬 — [date, nav] 꼴이 아닌 항목(객체·NaN)은 무시하고 터지지 않는다", () => {
  const bad = [{ first: "d1", second: 1 }, ["d2", "x"], null];
  const r = alignSeries([["d1", 1], ["d3", 3]], bad);
  assert.deepEqual(r.dates, ["d1", "d3"]);
  assert.deepEqual(r.b, [null, null]);
  const chart = equityChart(r.dates, r.a, r.b);
  assert.equal(chart.pathB, "");
});

test("다운샘플 — max 이하면 그대로, 넘으면 양끝을 남기고 균등 간격", () => {
  assert.deepEqual(downsample([1, 2, 3], 5), [1, 2, 3]);
  const sampled = downsample(Array.from({ length: 1001 }, (_, i) => i), 11);
  assert.equal(sampled.length, 11);
  assert.equal(sampled[0], 0);
  assert.equal(sampled.at(-1), 1000);
  assert.deepEqual(sampled, [0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]);
});

test("로그 축 눈금과 차트 경로 — 2배 간격, 값이 클수록 y 는 작다", () => {
  assert.deepEqual(logTicks(0.8, 8), [1, 2, 4, 8]);
  assert.deepEqual(logTicks(3, 5), [4]);
  assert.deepEqual(logTicks(0, 0), [1]);
  const chart = equityChart(["d1", "d2", "d3"], [1, 2, 4], [1, null, 2]);
  assert.deepEqual(chart.yTicks.map((t) => t.label), ["1x", "2x", "4x"]);
  assert.ok(chart.pathA.startsWith("M48.0,") && chart.pathA.split("L").length === 3, chart.pathA);
  // b = [1, null, 2] → null 앞뒤로 M 이 두 번(맨 앞 빈 문자열 포함해 split 은 3조각)
  assert.equal(chart.pathB.split("M").length, 3, "null 에서 끊긴다: " + chart.pathB);
  assert.ok(chart.yOf(4) < chart.yOf(2) && chart.yOf(2) < chart.yOf(1));
  assert.deepEqual(chart.xTicks, [], "날짜가 yyyy-mm-dd 가 아니면 x 눈금은 없다");
  const yearly = equityChart(["2020-01-01", "2020-06-01", "2021-01-01"], [1, 1, 1], [1, 1, 1]);
  assert.deepEqual(yearly.xTicks.map((t) => t.label), ["2020", "2021"]);
  assert.deepEqual(yearly.xTicks.map((t) => t.x), [48, 800 - 16]);
});
