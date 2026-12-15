import assert from "node:assert/strict";
import { test } from "node:test";
import "./helpers/alias-hooks.mjs";

// 별칭·확장자 없는 import 는 alias-hooks 가 훅에 연결한 뒤 동적으로 가져온다.
const {
  accessMethodLabel,
  formatAggregateMinutes,
  formatDistance,
  formatKstShort,
  formatMinutes,
  kakaoTransitUrl,
  routeSummary,
  transfersLabel,
} = await import("../src/domains/home/lib/format.ts");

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
