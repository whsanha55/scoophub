import assert from "node:assert/strict";
import { test } from "node:test";
import { RequestSequence } from "../src/domains/home/lib/request-sequence.ts";

// 응답 순서 가르기. 훅의 fetch 는 node:test 로 돌릴 수 없어서(DOM 없음) 판단만 여기서 본다.

test("요청 번호: 마지막에 시작한 요청만 '현재'다 — 먼저 보낸 요청의 늦은 응답은 버린다", () => {
  const sequence = new RequestSequence();
  const first = sequence.next();
  const second = sequence.next();
  assert.equal(sequence.isCurrent(first), false);
  assert.equal(sequence.isCurrent(second), true);
  assert.equal(sequence.isCurrent(0), false);
  // 번호는 요청 묶음마다 따로 센다
  const other = new RequestSequence();
  assert.equal(other.isCurrent(second), false);
  assert.equal(other.isCurrent(other.next()), true);
});
