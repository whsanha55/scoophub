import assert from "node:assert/strict";
import { test } from "node:test";
import {
  RECOVER_BUCKETS,
  currentCell,
  currentRecover,
  dowLabel,
  eventTone,
  fmtGenerated,
  fmtPrice,
  fmtPct,
  fmtProb,
  fmtSkill,
  hitOf,
  ivMinusReal,
  ruleStatus,
  comboGrade,
  rangeDirection,
  SIGMA_ADD_SRC,
  sigmaAddNote,
  sigmaAhNote,
  sigmaLogitShift,
  sigmaDeltaWord,
  sigmaSrcShort,
  sigmaUsedList,
  touchPartsOk,
  comboGradeTone,
  longTone,
  isBaseName,
  matchRow,
  orderedCells,
  prevBucket,
  pupTone,
  rangeBar,
  rsi14Bucket,
  rsi2Bucket,
  shortTone,
  streakBucket,
  streakLabel,
  summarizeFc,
  termLabel,
  verdictOf,
  vixBucket,
  vixChgBucket,
  weekBucket,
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

test("단기 구간 — 경계값은 분석 스크립트(pd.cut right=False) 와 같은 규칙으로 윗구간에 든다", () => {
  // 경계 포함: -0.03 은 '-3~−1%', 0 은 '0~+1%'
  assert.equal(prevBucket(-0.031), "≤−3%");
  assert.equal(prevBucket(-0.03), "−3~−1%");
  assert.equal(prevBucket(0), "0~+1%");
  assert.equal(prevBucket(0.0099), "0~+1%");
  assert.equal(prevBucket(0.03), "≥+3%");
  assert.equal(prevBucket(null), null);
  assert.equal(weekBucket(-0.05), "−5~−2%");
  assert.equal(weekBucket(-0.0501), "≤−5%");
  assert.equal(weekBucket(-0.019), "−2~0%");
  assert.equal(rsi2Bucket(9.9), "<10");
  assert.equal(rsi2Bucket(90), ">90");
  assert.equal(rsi14Bucket(30), "30~40");
  assert.equal(rsi14Bucket(69.9), "60~70");
  assert.equal(vixBucket(14.9), "<15");
  assert.equal(vixBucket(30), "≥30");
  assert.equal(vixChgBucket(-0.1), "−10~0%");
  assert.equal(vixChgBucket(0.0999), "0~+10%");
});

test("연속 등락·요일·지금 행 찾기", () => {
  assert.equal(streakBucket(0), "없음(상승·보합)");
  assert.equal(streakBucket(1), "1일");
  assert.equal(streakBucket(2), "2일");
  assert.equal(streakBucket(3), "3~4일");
  assert.equal(streakBucket(4), "3~4일");
  assert.equal(streakBucket(5), "5일 이상");
  assert.equal(streakBucket(9), "5일 이상");
  assert.equal(streakBucket(null), null);
  assert.equal(streakLabel(0, 2), "2일 상승");
  assert.equal(streakLabel(0, 1), "없음");
  assert.equal(streakLabel(3, 0), "3일 하락");
  assert.equal(streakLabel(null, 1), "-");
  assert.equal(dowLabel("2026-12-09"), "수");
  assert.equal(dowLabel("2026-12-14"), "월");
  assert.equal(dowLabel("2026-12-13"), null); // 일요일
  assert.equal(dowLabel(undefined), null);
  const rows = [{ bucket: "0~+1%", d1: null }];
  assert.equal(matchRow(rows, "0~+1%"), rows[0]);
  assert.equal(matchRow(rows, "≥+3%"), null);
  assert.equal(matchRow(undefined, "0~+1%"), null);
  assert.equal(matchRow(rows, null), null);
});

test("단기 등급 — 50% 근처에 몰린 지평에는 중장기 기준 대신 자체 기준(62/54/46%)", () => {
  assert.equal(shortTone(0.75), "high");
  assert.equal(shortTone(0.62), "high");
  assert.equal(shortTone(0.57), "neutral");
  assert.equal(shortTone(0.53), "warn");
  assert.equal(shortTone(0.46), "warn");
  assert.equal(shortTone(0.44), "bad");
  assert.equal(shortTone(null), "neutral");
  assert.equal(shortTone(NaN), "neutral");
});

test("적중 검증 — 예측 해석·요약: 50% 이상은 상승 예측, 통과 여부는 robust 플래그", () => {
  assert.equal(fmtSkill(0.0023), "+0.2%");
  assert.equal(fmtSkill(-0.0151), "-1.5%");
  assert.equal(fmtSkill(0), "0.0%");
  assert.equal(fmtSkill(null), "-");
  assert.equal(hitOf(0.56, 1), "hit");
  assert.equal(hitOf(0.56, 0), "miss");
  assert.equal(hitOf(0.48, 0), "hit"); // 50% 미만 = 하락쪽 예측
  assert.equal(hitOf(0.48, 1), "miss");
  assert.equal(hitOf(0.5, 1), "hit"); // 50% 는 상승쪽으로 해석
  assert.equal(hitOf(0.56, null), null); // 결과 미확정
  assert.equal(hitOf(null, 1), null);
  assert.equal(isBaseName("기저율 (과거 평균만)"), true);
  assert.equal(isBaseName("기저율 · 최근 3년 창"), true);
  assert.equal(isBaseName("추세 · 20일선 위/아래"), false);

  const mk = (name, skill, acc, robust = false) => ({ name, n: 4000, skill, skill_lo: null, skill_hi: null, acc, acc_base: 0.55, hi_n: 0, hi_hit: null, lo_n: 0, lo_hit: null, ret_call: null, ret_all: 0.004, skill_h1: null, skill_h2: null, skill_recent: null, robust });
  const rows = [mk("기저율 (과거 평균만)", 0, 0.55), mk("기저율 · 최근 3년 창", 0.004, 0.551), mk("추세 · 20일선", 0.001, 0.549), mk("반전 · RSI", 0.003, 0.556, true), mk("모형 · 로지스틱", -0.002, 0.548)];
  const s = summarizeFc(rows);
  assert.equal(s.total, 3); // 기저율(누적·최근 3년 창) 두 종류는 이론 수에서 빠진다
  assert.equal(s.robust, 1);
  assert.equal(s.best.name, "반전 · RSI");
  assert.equal(s.accWins, 1);
  assert.equal(s.base.name, "기저율 (과거 평균만)"); // '최근 3년 창' 변형이 아니라 기준 기저율
  assert.deepEqual(summarizeFc(undefined), { total: 0, robust: 0, best: null, accWins: 0, base: null });
});

test("일일 리포트 — 저평가 판정(3개 이상·2개·그 밖), 가격 자릿수, 이벤트 칸 색(|z| ≥ 2 인 경우만)", () => {
  assert.equal(verdictOf(4).label, "저평가 구간");
  assert.equal(verdictOf(3).tone, "high");
  assert.equal(verdictOf(2).label, "중립");
  assert.equal(verdictOf(2).tone, "warn");
  assert.equal(verdictOf(1).label, "저평가 아님");
  assert.equal(verdictOf(0).tone, "neutral");
  assert.equal(fmtPrice(147.81), "147.8");
  assert.equal(fmtPrice(681.04), "681.0");
  assert.equal(fmtPrice(2345.6), "2346");
  assert.equal(fmtPrice(9.13), "9.13");
  assert.equal(fmtPrice(null), "-");
  const st = (z, pup, base) => ({ n: 100, pup, median: 0, mean: 0, base_pup: base, base_mean: 0, neff: 100, z, pup_h1: null, pup_h2: null });
  assert.equal(eventTone(st(2.4, 0.61, 0.54)), "high"); // 골든크로스 다음날: 평소보다 유의하게 높음
  assert.equal(eventTone(st(-2.1, 0.45, 0.6)), "bad");
  assert.equal(eventTone(st(0.8, 0.66, 0.55)), "neutral"); // 차이는 커 보여도 유의하지 않으면 색 없음
  assert.equal(eventTone(null), "neutral");
});

test("옵션 시계판 — 기간 구조 판정(1 초과 = 역전), 내재−실현 변동성 차이", () => {
  assert.equal(termLabel(1.04), "역전");
  assert.equal(termLabel(1.0), "정상");
  assert.equal(termLabel(0.94), "정상");
  assert.equal(termLabel(null), "-");
  assert.equal(ivMinusReal(0.304, 0.412).toFixed(3), "-0.108");
  assert.equal(ivMinusReal(0.3, null), null);
  assert.equal(ivMinusReal(undefined, 0.2), null);
});

test("장기 추세 판정 색 — 상승 계열은 초록, 약세 계열은 빨강, 그 밖은 보통", () => {
  assert.equal(longTone("장기 상승"), "high");
  assert.equal(longTone("장기 상승 · 약화(200일선 아래로 꺾이는 중)"), "high");
  assert.equal(longTone("장기 약세 · 초기(200일선 기울기는 아직 상승)"), "bad");
  assert.equal(longTone("장기 약세"), "bad");
  assert.equal(longTone("중립"), "neutral");
  assert.equal(longTone(undefined), "neutral");
});

test("오늘 신호 규칙 — RSI(2) 계열은 200일선 위에서만, IBS 는 200일선 조건 없음", () => {
  const below = { rsi2: 15.9, ibs: 0.04, above200: false, above5: false, down3: false, ibs_entry: true };
  const a = ruleStatus(below);
  assert.equal(a.find((x) => x.key === "rsi2").active, false, "200일선 아래면 RSI(2) 신호는 대기");
  assert.equal(a.find((x) => x.key === "dip").active, false);
  assert.equal(a.find((x) => x.key === "ibs").active, true, "IBS 진입 조건은 200일선 무관");
  const up = { ...below, above200: true, rsi2: 8.2, ibs: 0.9, ibs_entry: false };
  const b = ruleStatus(up);
  assert.equal(b.find((x) => x.key === "rsi2").active, true);
  assert.equal(b.find((x) => x.key === "dip").active, true, "RSI(2)<10 이면 급락 매수도 발동");
  assert.equal(b.find((x) => x.key === "ibs").active, false);
  const calm = { ...up, rsi2: 55, ibs: 0.5 };
  assert.equal(ruleStatus(calm).every((x) => !x.active), true, "조건이 하나도 없으면 모두 대기");
  assert.deepEqual(ruleStatus(null), []);
});

test("4시간 콤보 등급 — 양쪽 40건 이상·65% 이상이 안정형, 작으면 표본 작음", () => {
  assert.equal(comboGrade({ n: 86, win: 0.651 }, { n: 88, win: 0.716 }), "안정형");
  assert.equal(comboGrade({ n: 24, win: 0.833 }, { n: 23, win: 0.826 }), "표본 작음", "75%라도 표본이 작으면 등급을 못 준다");
  assert.equal(comboGrade({ n: 92, win: 0.707 }, { n: 76, win: 0.5 }), "참고", "한쪽이 65% 미만이면 참고");
  assert.equal(comboGrade(null, { n: 50, win: 0.7 }), "참고");
  assert.equal(comboGradeTone("안정형"), "high");
  assert.equal(comboGradeTone("표본 작음"), "warn");
  assert.equal(comboGradeTone("참고"), "neutral");
});

test("시그마 레인지 방향 — 먼저 닿는 쪽 확률 차가 5%p 이상일 때만 방향을 부른다", () => {
  assert.equal(rangeDirection(0.206, 0.282), "하단 먼저");
  assert.equal(rangeDirection(0.214, 0.241), "중립", "3%p 차이는 방향이 아니다");
  assert.equal(rangeDirection(0.33, 0.2), "상단 먼저");
  assert.equal(rangeDirection(0.25, 0.25), "중립");
  assert.equal(touchPartsOk(0.206, 0.282, 0.512), true);
  assert.equal(touchPartsOk(0.2, 0.2, 0.4), false, "합이 1이 아니면 깨진 데이터");
});

test("시그마 레인지 예측 근거 — src 가 가산 모형인 행만 가산으로 말하고, 오늘 3분위의 효과 방향을 짚는다", () => {
  assert.equal(SIGMA_ADD_SRC, "가산(내재/실현 비율)", "sigma_range.py 의 ADD_SRC 와 글자가 같아야 한다");
  assert.equal(sigmaSrcShort("가산(내재/실현 비율)"), "가산 모형");
  assert.equal(sigmaSrcShort("모르는 후보"), "모르는 후보");
  const rows = [
    { N: 1, src: "가산(내재/실현 비율)", ref_n: 746 },
    { N: 3, src: "변동성×추세", ref_n: 744 },
    { N: 5, src: "변동성 구간", ref_n: 752 },
    { N: 10, src: "무조건", ref_n: 6962 },
  ];
  assert.equal(sigmaUsedList(rows), "1일: 가산 모형 · 3일: 변동성×추세(n=744) · 5일: 변동성 구간(n=752) · 10일: 무조건(n=6962)");
  assert.equal(sigmaDeltaWord(-0.44), "덜 닿음");
  assert.equal(sigmaDeltaWord(0.02), "거의 그대로");
  assert.equal(sigmaDeltaWord(0.35), "더 닿음");
  const add = {
    ratio: 0.402,
    terc: 0,
    delta_up: [-0.525, -0.035, 0.469],
    delta_dn: [-0.35, 0.066, 0.237],
    skill_add: [0.0416, 0.0179],
    skill_cur: [0.014, 0.0058],
  };
  assert.equal(
    sigmaAddNote(add),
    "오늘 내재/실현 변동성 비율 0.40배(3분위 낮음) → 상단 덜 닿음 · 하단 덜 닿음 · 걸어가며 스킬 상/하 +4.2%/+1.8% vs 칸 빈도 +1.4%/+0.6%",
  );
  assert.equal(sigmaAddNote({ ...add, terc: 2 }).includes("3분위 높음) → 상단 더 닿음 · 하단 더 닿음"), true, "3분위를 바꾸면 오늘 효과도 바뀐다");
  assert.equal(sigmaAddNote({ ...add, terc: 1 }).includes("상단 거의 그대로 · 하단 더 닿음"), true, "상·하 효과가 다르면 따로 말한다");
  assert.equal(sigmaAddNote(null), null, "가산 모형을 쓰지 않은 행에는 설명이 없다");
});

test("시간외 층(그림자) 설명 — 실제 페이로드(QQQ 2026-12-11) 숫자로 반영 시 확률을 미리 계산하고, 자격 있는 날은 백엔드 값을 그대로 쓴다", () => {
  assert.equal(sigmaAhNote(null, 0.2, 0.2), null, "ah 가 없는 행(옛 페이로드·1일 외)에는 설명이 없다");
  assert.equal(sigmaLogitShift(0.5, 0, 1), 0.5, "β=0 이면 확률 그대로");
  // sigma_range.json → tickers.QQQ.rows[0] (2026-12-13 01:31 생성분): 발행 17.53/21.54% · x +0.0242σ · β +2.350/−1.307
  const qqq = {
    bar: "18:00",
    x: 0.02420864416697683,
    ah: 0.0006400435098325996,
    why: "",
    live: false,
    new: false,
    n: 648,
    n_pairs: 721,
    skill_ah: [0.14121324789448098, 0.034010416870235094],
    skill_add: [0.059178405350844066, 0.002881600393798811],
    beta: [2.3504288864161196, -1.3073370440631524],
    eligible: false,
    applied: false,
  };
  assert.equal(
    sigmaAhNote(qqq, 0.1752677423976023, 0.21538907360269888),
    "시간외 층(그림자 — 아직 발행 확률에 반영하지 않음): 18:00 ET 봉 시간외 수익률 +0.06% = x +0.02σ → 반영 시 1일 상단 17.5% → 18.4% · 하단 21.5% → 21.0% · 걸어가며 스킬 상/하 +14.1%/+3.4% vs 가산 모형 +5.9%/+0.3% · 이미 발행된 날이라 확률 고정",
    "회차 49 검증의 미리보기(상 17.53 → 18.36% · 하 21.54 → 21.01%)와 같아야 한다",
  );
  // 자격 있는 새 발행일 — 백엔드가 낸 확률을 그대로 보여준다(화면 계산 아님)
  const eligible = sigmaAhNote({ ...qqq, new: true, eligible: true, p_up: 0.25, p_dn: 0.19 }, 0.1752677423976023, 0.21538907360269888);
  assert.equal(eligible?.includes("반영 시 1일 상단 17.5% → 25.0% · 하단 21.5% → 19.0%"), true);
  assert.equal(eligible?.endsWith("vs 가산 모형 +5.9%/+0.3%"), true, "새 발행일이고 자격이 있으면 이유 문구가 없다");
  const noGate = sigmaAhNote({ ...qqq, new: true, eligible: false }, 0.2, 0.2);
  assert.equal(noGate?.endsWith("자격 없음(게이트 미통과)"), true, "새 발행일인데 게이트를 못 넘으면 그렇게 말한다");
  // live — 반영된 날은 화살표 없이 반영된 값만
  const applied = sigmaAhNote({ ...qqq, live: true, new: true, eligible: true, applied: true, p_up: 0.25, p_dn: 0.19 }, 0.25, 0.19);
  assert.equal(applied?.startsWith("시간외 층(사용 중): 18:00 ET 봉"), true);
  assert.equal(applied?.includes("→ 1일 상단 25.0% · 하단 19.0%(층 반영) ·"), true, "반영된 날은 '반영 시' 미리보기가 아니다");
  // x 가 없거나 자료가 없으면 이유만
  assert.equal(sigmaAhNote({ ...qqq, bar: "", x: null, ah: null, why: "당일 시간외 봉 없음" }, 0.2, 0.2), "시간외 층 — 미적용: 당일 시간외 봉 없음");
  assert.equal(sigmaAhNote({ ...qqq, x: null, ah: null, why: "" }, 0.2, 0.2), "시간외 층 — 미적용: 당일 시간외 봉 없음", "이유가 비어도 기본 문구");
  assert.equal(
    sigmaAhNote({ ...qqq, error: "시간외 봉 자료 없음" }, 0.2, 0.2),
    "시간외 층 — 미적용: 시간외 봉 자료 없음",
    "자료 오류는 error 문구를 그대로",
  );
  // SOXX 2026-12-11: x 0 → 확률 그대로
  const soxx = sigmaAhNote({ ...qqq, x: 0.0, ah: 0.0, skill_ah: [0.09071524682422094, 0.06769860713735565], skill_add: [0.012141282383171137, -0.0003282536474011888], beta: [2.251251621105582, -2.182609895770978] }, 0.2071135993112689, 0.20581775836596908);
  assert.equal(soxx?.includes("시간외 수익률 +0.00% = x +0.00σ → 반영 시 1일 상단 20.7% → 20.7% · 하단 20.6% → 20.6%"), true);
  assert.equal(soxx?.includes("걸어가며 스킬 상/하 +9.1%/+6.8% vs 가산 모형 +1.2%/0.0%"), true, "-0.03%p 는 fmtSkill 이 0.0% 로 보인다");
});
