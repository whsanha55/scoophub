import assert from "node:assert/strict";
import { test } from "node:test";
import { formatDay, formatPeriod, groupTravel, nextMonths, statusesOf } from "../src/domains/suto/lib/board.ts";

const dep = (id, ext_key, price1) => ({ id, ext_key, title: ext_key.split("|")[0], url: null, data: { price1 }, start_date: ext_key.split("|")[1] });

test("여행 항목은 ext_key 의 마지막 | 앞 상품키로 묶고 가장 싼 상품부터", () => {
  const products = groupTravel([dep(1, "a|2027-01-02", 300000), dep(2, "b|2027-01-03", 250000), dep(3, "a|2027-01-09", 280000)]);
  assert.deepEqual(products.map((p) => [p.key, p.min, p.deps.map((d) => d.id)]), [
    ["b", 250000, [2]],
    ["a", 280000, [1, 3]],
  ]);
});

test("날짜는 요일과 함께, 기간은 시작~끝으로 표시하고 빈 값은 빈 문자열", () => {
  assert.equal(formatDay("2027-01-09"), "1/9(토)");
  assert.equal(formatPeriod("2027-01-09", "2027-01-10"), "1/9(토) ~ 1/10(일)");
  assert.equal(formatPeriod(null, "2027-01-10"), "1/10(일)");
  assert.equal(formatDay(null), "");
});

test("월 필터는 이번 달부터 다섯 달, 해를 넘긴다", () => {
  assert.deepEqual(nextMonths(new Date(2026, 11, 18)), ["2026-12", "2027-01", "2027-02", "2027-03", "2027-04"]);
});

test("상태값은 보드마다 다르고 모르는 보드는 없음", () => {
  assert.deepEqual(statusesOf("suto"), ["did", "skip", "bot"]);
  assert.deepEqual(statusesOf("housing"), []);
  assert.deepEqual(statusesOf("nope"), []);
});
