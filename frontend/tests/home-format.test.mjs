import assert from "node:assert/strict";
import { test } from "node:test";
import "./helpers/alias-hooks.mjs";

// 별칭·확장자 없는 import 는 alias-hooks 가 훅에 연결한 뒤 동적으로 가져온다.
const {
  accessMethodLabel,
  conditionsSummary,
  formatAggregateMinutes,
  formatDistance,
  formatKstShort,
  formatMinutes,
  kakaoTransitUrl,
  routeSummary,
  transfersLabel,
} = await import("../src/domains/home/lib/format.ts");
const { DEFAULT_CONDITIONS } = await import("../src/domains/home/lib/timetable.ts");

// 사는곳 비교 표시 규칙.

test("분은 정수면 그대로, 소수는 1자리까지 쓴다", () => {
  assert.equal(formatMinutes(22), "22");
  assert.equal(formatMinutes(41.5), "41.5");
});

test("집계 값은 소수 1자리로 반올림해 '분'을 붙이고, 값이 없으면 '—'", () => {
  assert.equal(formatAggregateMinutes(40), "40분");
  assert.equal(formatAggregateMinutes(35.25), "35.3분");
  assert.equal(formatAggregateMinutes(100 / 3), "33.3분");
  assert.equal(formatAggregateMinutes(null), "—");
});

test("직선거리: 1km 미만은 m, 그 이상은 km 소수 1자리", () => {
  assert.equal(formatDistance(420), "420m");
  assert.equal(formatDistance(999.6), "1000m");
  assert.equal(formatDistance(1000), "1km");
  assert.equal(formatDistance(1340), "1.3km");
});

test("접근 방법은 도보·대중교통·추정으로", () => {
  assert.equal(accessMethodLabel("WALK"), "도보");
  assert.equal(accessMethodLabel("TRANSIT"), "대중교통");
  assert.equal(accessMethodLabel("ESTIMATE"), "추정");
});

test("환승: 0회는 '환승 없음', 그 밖은 '환승 N회', 지하철을 타지 않은 칸은 빈 글자", () => {
  assert.equal(transfersLabel(0), "환승 없음");
  assert.equal(transfersLabel(2), "환승 2회");
  assert.equal(transfersLabel(null), "");
});

test("이력 저장 시각은 KST 로 '12/12 토 11:12'", () => {
  assert.equal(formatKstShort("2026-12-12T02:12:00Z"), "12/12 토 11:12");
  assert.equal(formatKstShort("invalid"), "");
});

test("경로 요약: 접근 → 노선·환승역 → 하차 → 접근, 합계는 도보·버스 / 지하철 / 환승", () => {
  const access = (method, minutes) => ({ station: { id: 1, name: "역", distance_m: 100 }, minutes, method });
  const cell = {
    minutes: 52,
    subway_minutes: 41,
    transfers: 1,
    legs: [
      { line: "2호선", from_station: "신림", to_station: "강남", stops: 8 },
      { line: "신분당선", from_station: "강남", to_station: "판교", stops: 4 },
    ],
    estimated: false,
    start: access("WALK", 4),
    end: access("TRANSIT", 3),
  };
  assert.deepEqual(routeSummary(cell), {
    steps: "도보 4분 → 신림 2호선 → 강남 환승 신분당선 → 판교 하차 → 버스 3분",
    summary: "도보·버스 7분 · 지하철 41분 · 환승 1회",
  });
  // 같은 역이라 타지 않으면 걷기만, 이어지지 않은 칸은 없음
  assert.deepEqual(routeSummary({ ...cell, minutes: 9, legs: [] }), {
    steps: "도보 9분",
    summary: null,
  });
  assert.equal(routeSummary({ ...cell, minutes: null, legs: [] }), null);
});

test("카카오맵 대중교통 링크는 이름·위도·경도 순이고 이름의 쉼표·공백은 인코딩한다", () => {
  assert.equal(
    kakaoTransitUrl({ name: "집 A,1", lat: 37.5, lng: 127.1 }, { name: "회사", lat: 37.4, lng: 127.2 }),
    "https://map.kakao.com/link/by/traffic/%EC%A7%91%20A%2C1,37.5,127.1/%ED%9A%8C%EC%82%AC,37.4,127.2",
  );
});

// 계산 전에 버튼 위에 보이는 조건 요약 한 줄(기본값과 다른 조건만).

test("조건 요약: 기본값이면 보이지 않는다", () => {
  assert.equal(conditionsSummary(DEFAULT_CONDITIONS), null);
  assert.equal(conditionsSummary(DEFAULT_CONDITIONS, []), null);
  // 걸지 않는 조건(대상·분 중 하나만 있음)은 기본값과 같다
  assert.equal(conditionsSummary({ ...DEFAULT_CONDITIONS, targetIndex: 1 }), null);
  assert.equal(conditionsSummary({ ...DEFAULT_CONDITIONS, targetWithin: 30 }), null);
});

test("조건 요약: 기본값과 다른 조건만 패널의 말로 한 줄에 잇는다", () => {
  assert.equal(
    conditionsSummary({ ...DEFAULT_CONDITIONS, axis: "destinations", allWithin: 60, maxTransfers: 1, sortBy: "avg" }),
    "목적지 순위 · 모두 60분 이내 · 환승 1회 이하 · 평균 순",
  );
  // 축(핀 순위)·정렬(최대)이 기본값이면 쓰지 않는다
  assert.equal(conditionsSummary({ ...DEFAULT_CONDITIONS, diffWithin: 10 }), "서로 차이 10분 이내");
  assert.equal(conditionsSummary({ ...DEFAULT_CONDITIONS, sortBy: "sum" }), "합계 순");
  assert.equal(conditionsSummary({ ...DEFAULT_CONDITIONS, axis: "destinations" }), "목적지 순위");
  // 0도 걸린 조건이다(비워 둔 것과 다르다)
  assert.equal(conditionsSummary({ ...DEFAULT_CONDITIONS, maxTransfers: 0 }), "환승 0회 이하");
  assert.equal(conditionsSummary({ ...DEFAULT_CONDITIONS, allWithin: 1.5 }), "모두 1.5분 이내");
});

// 특정 대상 조건은 대상과 분이 모두 있고 그 대상이 다른 축의 입력 목록에 있어야 건다(rankItems 의 passes).
// 목록에서 지워졌거나 옛 이력·링크의 번호라 목록 밖이면 순위에 걸리지 않으므로 요약에도 쓰지 않는다.
const destinations = [{ name: "집 앞" }, { name: "회사" }, { name: "모임 장소" }];

test("조건 요약: 특정 대상은 입력 목록에서 이름을 읽어 쓴다", () => {
  const target = { ...DEFAULT_CONDITIONS, targetIndex: 1, targetWithin: 30 };
  assert.equal(conditionsSummary(target, destinations), "회사 30분 이내");
  // 첫 번째 대상(0)도 대상이다
  assert.equal(conditionsSummary({ ...target, targetIndex: 0 }, destinations), "집 앞 30분 이내");
  // 대상·분이 모두 있어야 한다
  assert.equal(conditionsSummary({ ...target, targetWithin: null }, destinations), null);
  assert.equal(conditionsSummary({ ...target, targetIndex: null }, destinations), null);
});

test("조건 요약: 특정 대상이 목록 밖이면(지워짐·옛 번호) 그 조건을 쓰지 않는다", () => {
  const target = { ...DEFAULT_CONDITIONS, targetIndex: 3, targetWithin: 30 };
  // 목록에 없는 번호
  assert.equal(conditionsSummary(target, destinations), null);
  // 목록을 모르면(기본값) 어느 대상인지 알 수 없어 쓰지 않는다
  assert.equal(conditionsSummary({ ...target, targetIndex: 1 }), null);
  // 다른 조건이 있으면 그것만 쓴다
  assert.equal(conditionsSummary({ ...target, allWithin: 60 }, destinations), "모두 60분 이내");
});

test("조건 요약: 목적지 순위면 특정 대상은 핀 목록에서 읽고, 여러 조건은 패널 순서(축 → 거르기 → 정렬)로 잇는다", () => {
  const pins = [{ name: "판교" }, { name: "강남" }];
  assert.equal(conditionsSummary({ ...DEFAULT_CONDITIONS, axis: "destinations", targetIndex: 1, targetWithin: 30 }, pins), "목적지 순위 · 강남 30분 이내");
  assert.equal(
    conditionsSummary(
      { ...DEFAULT_CONDITIONS, axis: "destinations", allWithin: 60, targetIndex: 0, targetWithin: 30, diffWithin: 10, maxTransfers: 1, sortBy: "avg" },
      pins,
    ),
    "목적지 순위 · 모두 60분 이내 · 판교 30분 이내 · 서로 차이 10분 이내 · 환승 1회 이하 · 평균 순",
  );
});
