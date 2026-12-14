import assert from "node:assert/strict";
import { test } from "node:test";
import "./helpers/alias-hooks.mjs";

// 별칭·확장자 없는 import 는 alias-hooks 가 훅에 연결한 뒤 동적으로 가져온다(format 이 score 의 상수를 쓴다).
const {
  budgetLabel,
  confidenceLabel,
  costBreakdownLine,
  costScoreReason,
  formatDailyRoundTrip,
  formatDestinationLine,
  formatHousingLine,
  formatKilometers,
  formatKstShort,
  formatLegMinutes,
  formatMeasureResult,
  formatMinutes,
  formatPercent,
  formatScore,
  formatWon,
  formatWan,
  kakaoMapHref,
  kindLabel,
  legFareLabel,
  legTimeLabel,
  legWarnings,
  modeLabel,
  tempLegLabel,
} = await import("../src/domains/home/lib/format.ts");

// 사는곳 비교 표시 규칙(기획서 4.2·5.7). 기대하는 글자는 기획서 와이어프레임·5.4절 표에 적힌 그대로다.

test("분은 정수면 그대로, 소수는 1자리까지 쓴다(중앙값은 .5일 수 있다)", () => {
  assert.equal(formatMinutes(22), "22");
  assert.equal(formatMinutes(41.5), "41.5");
  assert.equal(formatMinutes(50.4), "50.4");
});

test("구간 통상 시간은 '분±오차분' — 22±2분, 41.5±2분. 오차가 없으면 ±를 붙이지 않는다", () => {
  assert.equal(formatLegMinutes(22, 2), "22±2분");
  assert.equal(formatLegMinutes(41.5, 2), "41.5±2분");
  assert.equal(formatLegMinutes(21, null), "21분");
});

test("하루 왕복은 분을 정수로 반올림해 'N±오차분' — 50.4±4 → 50±4분", () => {
  assert.equal(formatDailyRoundTrip(50.4, 4), "50±4분");
  assert.equal(formatDailyRoundTrip(73.2, 4), "73±4분");
  assert.equal(formatDailyRoundTrip(120.4, 4), "120±4분");
  // 임시값·예측만 있는 후보는 오차가 없다
  assert.equal(formatDailyRoundTrip(54.4, 0), "54분");
});

test("만원은 십진 반올림으로 소수 1자리 — 133.35만은 133.4만, 96.03만은 96.0만", () => {
  assert.equal(formatWan(133.35), "133.4만");
  assert.equal(formatWan(96.03), "96.0만");
  assert.equal(formatWan(90.58333333333334), "90.6만");
  // 기획서 5.4절 표의 주거·이동 비용(만원)
  assert.equal(formatWan(127.5), "127.5만");
  assert.equal(formatWan(5.85), "5.9만");
  assert.equal(formatWan(7.28), "7.3만");
  assert.equal(formatWan(7.583333333333333), "7.6만");
  assert.equal(formatWan(88.75), "88.8만");
});

test("평점은 소수 1자리이고 ±를 붙이지 않는다", () => {
  assert.equal(formatScore(4.172000000000001), "4.2");
  assert.equal(formatScore(4.124), "4.1");
  assert.equal(formatScore(3.1946666666666665), "3.2");
  assert.equal(formatScore(4.32), "4.3");
  assert.equal(formatScore(4.11), "4.1");
  assert.equal(formatScore(4), "4.0");
  assert.equal(formatScore(0.5), "0.5");
});

test("원은 쉼표를 넣어 정수 원으로, 예산 대비 비율은 정수 %", () => {
  assert.equal(formatWon(1250), "1,250원");
  assert.equal(formatWon(175833.3333), "175,833원");
  assert.equal(formatWon(null), "-");
  assert.equal(formatPercent(0.889), "89%");
  assert.equal(formatPercent(1.17770009199632), "118%");
});

test("구간 요금: 재면 '1,250원', 요금을 재지 못한 구간(fare_won null)은 '요금 미측정'", () => {
  assert.equal(legFareLabel(1250), "1,250원");
  assert.equal(legFareLabel(0), "0원");
  assert.equal(legFareLabel(null), "요금 미측정");
});

test("측정 신뢰도: 10개 이상 안정, 4~9개 보통, 3개 이하 측정 중(서버 값이 없으면 표본 수로 정한다)", () => {
  assert.equal(confidenceLabel("STABLE", 10), "안정");
  assert.equal(confidenceLabel("NORMAL", 8), "보통");
  assert.equal(confidenceLabel("MEASURING", 2), "측정 중");
  assert.equal(confidenceLabel(null, 10), "안정");
  assert.equal(confidenceLabel(null, 4), "보통");
  assert.equal(confidenceLabel(null, 3), "측정 중");
  assert.equal(confidenceLabel(null, 0), "측정 중");
});

test("종류·이동 수단 코드는 한국어 이름으로", () => {
  assert.deepEqual(
    ["APARTMENT", "VILLA", "OFFICETEL", "DETACHED", "TOWN"].map(kindLabel),
    ["아파트", "빌라·다세대", "오피스텔", "단독주택", "동네"],
  );
  assert.equal(modeLabel("TRANSIT"), "대중교통");
  assert.equal(modeLabel("CAR"), "자차");
});

test("후보지 비용 줄: 전세는 '전세 3억·관리비 15만', 월세는 '보증 5,000만·월세 60만·관리비 10만'", () => {
  assert.equal(formatHousingLine({ deposit_wan: 30000, rent_wan: 0, fee_wan: 15 }), "전세 3억·관리비 15만");
  assert.equal(formatHousingLine({ deposit_wan: 5000, rent_wan: 60, fee_wan: 10 }), "보증 5,000만·월세 60만·관리비 10만");
  assert.equal(formatHousingLine({ deposit_wan: 20000, rent_wan: 0, fee_wan: 0 }), "전세 2억");
});

test("목적지 줄: '회사 A · 판교테크노밸리 · 주4회 · 08:30 도착 · 60분 이내'", () => {
  const base = {
    name: "본사", place_name: "강남역", address: "", lat: 0, lng: 0, visits_per_week: 1, arrive_time: "08:30",
    max_minutes: null, mode: "TRANSIT", parking_won: null,
  };
  assert.equal(formatDestinationLine(base), "본사 · 강남역 · 주1회 · 08:30 도착");
  assert.equal(
    formatDestinationLine({ ...base, name: "회사 A", place_name: "판교테크노밸리", visits_per_week: 4, max_minutes: 60 }),
    "회사 A · 판교테크노밸리 · 주4회 · 08:30 도착 · 60분 이내",
  );
  assert.equal(
    formatDestinationLine({ ...base, place_name: "", visits_per_week: 5, arrive_time: "09:00", mode: "CAR", parking_won: 5000 }),
    "본사 · 주5회 · 09:00 도착 · 자차",
  );
});

test("'지금 측정' 시각은 KST 로 '12/12 토 11:12'", () => {
  assert.equal(formatKstShort("2026-12-12T02:12:00Z"), "12/12 토 11:12");
  assert.equal(formatKstShort("2026-12-12T02:12:00.123456Z"), "12/12 토 11:12");
  assert.equal(formatKstShort("invalid"), "");
});

test("지금 측정 결과는 'N건 측정, 실패 N건'", () => {
  const failure = { candidate_id: 1, destination_id: 2, reason: "NO_RESULTS" };
  assert.equal(formatMeasureResult({ requested: 5, succeeded: 4, failed: [failure] }), "4건 측정, 실패 1건");
  assert.equal(formatMeasureResult({ requested: 6, succeeded: 6, failed: [] }), "6건 측정, 실패 0건");
});

test("카카오맵 링크: https://map.kakao.com 주소만 걸고 그 밖(다른 호스트·http·스키마 없음)은 걸지 않는다", () => {
  const link = "https://map.kakao.com/link/by/popup/ToMap.do?by=kakao&app=web";
  assert.equal(kakaoMapHref(link), link);
  assert.equal(kakaoMapHref("HTTPS://MAP.KAKAO.COM/link/x"), "https://map.kakao.com/link/x");
  assert.equal(kakaoMapHref(null), null);
  for (const bad of [
    "http://map.kakao.com/link/x",
    "https://map.kakao.com.evil.example/link/x",
    "https://evil.example/map.kakao.com/link",
    "https://evil.example/?u=https://map.kakao.com/link",
    "https://map.kakao.com:8443/link/x",
    "map.kakao.com/link/x",
    "javascript:alert(1)",
    "",
    "not a url",
  ]) {
    assert.equal(kakaoMapHref(bad), null, bad);
  }
});

test("비용 점수 근거: 예산이 있으면 '예산의 89%', 없으면(최저가 × 1.25) '기준액의 80%'", () => {
  assert.equal(costScoreReason(0.889, false), "예산의 89%");
  assert.equal(costScoreReason(0.8, true), "기준액의 80%");
});

test("비용 내역: '월 주거 비용 127.5만 + 월 이동 비용 5.9만 = 월 총비용 133.4만'(기획서 5.4절 표)", () => {
  assert.equal(
    costBreakdownLine({ housingWan: 127.5, commuteWon: 58500, totalWon: 1333500 }),
    "월 주거 비용 127.5만 + 월 이동 비용 5.9만 = 월 총비용 133.4만",
  );
  assert.equal(
    costBreakdownLine({ housingWan: 88.75, commuteWon: 72800, totalWon: 960300 }),
    "월 주거 비용 88.8만 + 월 이동 비용 7.3만 = 월 총비용 96.0만",
  );
  assert.equal(
    costBreakdownLine({ housingWan: 83, commuteWon: 75833.3333333333, totalWon: 905833.3333333334 }),
    "월 주거 비용 83.0만 + 월 이동 비용 7.6만 = 월 총비용 90.6만",
  );
});

test("기준 예산 안내: 예산은 '예산 150.0만', 없으면 '최저가 × 1.25 = 113.2만'", () => {
  assert.equal(budgetLabel({ budgetWan: 150, budgetIsDefault: false }), "예산 150.0만");
  assert.equal(budgetLabel({ budgetWan: 113.22916666666667, budgetIsDefault: true }), "최저가 × 1.25 = 113.2만");
  assert.equal(budgetLabel({ budgetWan: null, budgetIsDefault: true }), "예산 없음");
});

test("자차 예측 거리는 km 소수 1자리 — 24200m → 24.2km, 900m → 0.9km, 0m → 0km", () => {
  assert.equal(formatKilometers(24200), "24.2km");
  assert.equal(formatKilometers(900), "0.9km");
  assert.equal(formatKilometers(0), "0km");
});

test("구간 칸 글자: 통상 '22±2분', 임시값 '측정 중(참고값) 21분', 자차 '예측 24분', 없으면 '미측정'", () => {
  assert.equal(legTimeLabel({ kind: "typical", minutes: 22, errorMinutes: 2 }), "22±2분");
  assert.equal(legTimeLabel({ kind: "typical", minutes: 41.5, errorMinutes: null }), "41.5분");
  assert.equal(legTimeLabel({ kind: "temp", minutes: 21 }), "측정 중(참고값) 21분");
  assert.equal(legTimeLabel({ kind: "prediction", minutes: 24 }), "예측 24분");
  assert.equal(legTimeLabel({ kind: "missing" }), "미측정");
});

test("임시값 구간의 상세 제목에는 측정 시각을 함께 쓴다 — '측정 중(참고값) 21분 (12/12 토 11:12 · 참고)'", () => {
  assert.equal(tempLegLabel(21, "2026-12-12T02:12:00Z"), "측정 중(참고값) 21분 (12/12 토 11:12 · 참고)");
  assert.equal(tempLegLabel(21.5, "2026-12-12T02:12:00.123456Z"), "측정 중(참고값) 21.5분 (12/12 토 11:12 · 참고)");
  // 측정 시각이 없거나 읽을 수 없으면 괄호를 붙이지 않는다
  assert.equal(tempLegLabel(21, null), "측정 중(참고값) 21분");
  assert.equal(tempLegLabel(21, "invalid"), "측정 중(참고값) 21분");
});

test("구간 경고: 도착 시각 초과와 한계 초과를 글자로 알린다(둘 다이면 둘 다)", () => {
  const leg = { kind: "typical", arrivalOver: false, limitExceeded: false, destination: { max_minutes: 60 } };
  assert.deepEqual(legWarnings(leg), []);
  assert.deepEqual(legWarnings({ ...leg, arrivalOver: true }), ["도착 시각 초과"]);
  assert.deepEqual(legWarnings({ ...leg, limitExceeded: true }), ["한계 초과(60분)"]);
  assert.deepEqual(
    legWarnings({ ...leg, arrivalOver: true, limitExceeded: true }),
    ["도착 시각 초과", "한계 초과(60분)"],
  );
});
