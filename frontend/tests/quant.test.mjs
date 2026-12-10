import assert from "node:assert/strict";
import { test } from "node:test";
import {
  RECOVER_BUCKETS,
  currentCell,
  currentRecover,
  fmtGenerated,
  fmtPct,
  fmtProb,
  orderedCells,
  pupTone,
  rangeBar,
} from "../src/domains/quant/lib/format.ts";

const d = { n: 622, median: 0.0414, p10: -0.1548, p25: -0.056, p75: 0.1243, p90: 0.1905, pup: 0.625, mean: 0.035 };

test("확률 등급 — 75% 이상 좋음, 60% 이상 보통, 45% 이상 주의, 그 밖은 나쁨. 없으면 보통", () => {
  assert.equal(pupTone(0.84), "high");
  assert.equal(pupTone(0.63), "neutral");
  assert.equal(pupTone(0.5), "warn");
  assert.equal(pupTone(0.12), "bad");
  assert.equal(pupTone(null), "neutral");
  assert.equal(pupTone(NaN), "neutral");
});

test("서식 — 부호 있는 퍼센트와 정수 확률", () => {
  assert.equal(fmtPct(0.837), "+83.7%");
  assert.equal(fmtPct(-0.1394), "-13.9%"); // 부동소수점: -13.95 는 -14.0 로 반올림된다
  assert.equal(fmtPct(-0.1548, 0), "-15%");
  assert.equal(fmtPct(null), "-");
  assert.equal(fmtProb(0.625), "63%");
  assert.equal(fmtProb(0.0), "0%");
  assert.equal(fmtProb(null), "-");
  assert.equal(fmtGenerated("2026-12-10T13:53:35+09:00"), "12/10 13:53");
  assert.equal(fmtGenerated(undefined), "-");
});

test("분포 막대 — 0 이 가운데(50), p10 은 왼쪽·p90 은 오른쪽, 범위가 넓은 쪽이 끝에 닿는다", () => {
  const c = rangeBar(d);
  assert.equal(c.zero, 50);
  assert.ok(c.x10 < 50 && c.x90 > 50 && c.x10 >= 0 && c.x90 <= 100);
  assert.equal(c.x90, 100); // |p90| > |p10| → p90 이 끝
  assert.ok(c.xm > 50 && c.xm < c.x90);
  assert.ok(c.x25 < c.xm && c.xm < c.x75);
  assert.equal(rangeBar(null), null);
  const neg = rangeBar({ ...d, p10: -0.4, p90: 0.1 });
  assert.equal(neg.x10, 0); // 하락 폭이 더 크면 p10 이 끝
  assert.ok(neg.x90 < 75);
});

test("지금 상태와 같은 칸·회복 행 찾기", () => {
  const row = { ticker: "QQQ", above50: false, above200: false, dd: -0.139, regime: "high", volpct: 0.9, mom126: -0.05, rsi14: 46, bucket: "−15~−5%", hist63: d, hist126: d };
  const cells = [
    { above: true, regime: "low", n: 1, median: 0, p10: 0, p25: 0, p75: 0, p90: 0, pup: 0.7, mean: 0, ci_lo: null, ci_hi: null },
    { above: false, regime: "high", n: 2, median: 0, p10: 0, p25: 0, p75: 0, p90: 0, pup: 0.6, mean: 0, ci_lo: null, ci_hi: null },
  ];
  assert.equal(currentCell(row, cells)?.regime, "high");
  assert.equal(currentCell({ ...row, above200: true }, cells), null);
  assert.equal(currentCell(row, undefined), null);

  const rec = [
    { bucket: "−30% 이하", p63: 0, p126: 0, p252: 0, n: 748 },
    { bucket: "−15~−5%", p63: 0.53, p126: 0.82, p252: 0.9, n: 1489 },
  ];
  assert.equal(currentRecover(rec, "−15~−5%")?.p252, 0.9);
  assert.equal(currentRecover(rec, "−5% 이내"), null);
  assert.equal(currentRecover(rec, null), null);
  assert.deepEqual(RECOVER_BUCKETS, ["−30% 이하", "−30~−15%", "−15~−5%", "−5% 이내"]);
});

test("상태 칸 정렬 — 200일선 위(낮음·보통·높음) 뒤에 200일선 아래", () => {
  const cells = [
    { above: false, regime: "high", n: 1, median: 0, p10: 0, p25: 0, p75: 0, p90: 0, pup: 0, mean: 0, ci_lo: null, ci_hi: null },
    { above: true, regime: "mid", n: 1, median: 0, p10: 0, p25: 0, p75: 0, p90: 0, pup: 0, mean: 0, ci_lo: null, ci_hi: null },
    { above: false, regime: "low", n: 1, median: 0, p10: 0, p25: 0, p75: 0, p90: 0, pup: 0, mean: 0, ci_lo: null, ci_hi: null },
    { above: true, regime: "low", n: 1, median: 0, p10: 0, p25: 0, p75: 0, p90: 0, pup: 0, mean: 0, ci_lo: null, ci_hi: null },
  ];
  assert.deepEqual(
    orderedCells(cells, ["low", "mid", "high"]).map((c) => `${c.above ? "위" : "아래"}${c.regime}`),
    ["위low", "위mid", "아래low", "아래high"],
  );
  assert.deepEqual(orderedCells(undefined, ["low"]), []);
});
