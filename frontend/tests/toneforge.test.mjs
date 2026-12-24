import assert from "node:assert/strict";
import { test } from "node:test";
import {
  answerOf,
  draftOf,
  firstUnanswered,
  saveLabel,
  togglePick,
  writeCustom,
} from "../src/domains/toneforge/lib/answer.ts";

const round = (over = {}) => ({
  id: 1,
  candidates: [1, 2, 3, 4, 5].map((n) => ({ id: 10 + n, position: n, text: `후보 ${n}`, is_picked: false })),
  custom_text: null,
  memo: "",
  answered_at: null,
  ...over,
});

test("후보는 여러 개 고를 수 있고 다시 누르면 풀린다", () => {
  let draft = togglePick(togglePick(draftOf(round()), 11), 13);
  assert.deepEqual(answerOf(draft).candidate_ids, [11, 13]);
  draft = togglePick(draft, 11);
  assert.deepEqual(answerOf(draft).candidate_ids, [13]);
});

test("6번은 글을 쓰면 체크되고 지우거나 공백만 남으면 풀린다", () => {
  const written = writeCustom(draftOf(round()), " 직접 쓴 글 ");
  assert.equal(written.customPicked, true);
  assert.equal(answerOf(written).custom_text, "직접 쓴 글");
  assert.equal(writeCustom(written, "").customPicked, false);
  assert.equal(answerOf(writeCustom(written, "  ")).custom_text, null);
});

test("6번 체크만 풀면 글은 화면에 남고 저장은 null 이다", () => {
  const draft = { ...writeCustom(draftOf(round()), "글"), customPicked: false };
  assert.equal(draft.customText, "글");
  assert.equal(answerOf(draft).custom_text, null);
});

test("하나도 고르지 않으면 저장 버튼은 전부 별로다", () => {
  const empty = draftOf(round());
  assert.equal(saveLabel(empty), "전부 별로, 다음");
  assert.equal(saveLabel({ ...empty, memo: "메모만" }), "전부 별로, 다음");
  assert.equal(saveLabel(togglePick(empty, 11)), "저장하고 다음");
  assert.equal(saveLabel(writeCustom(empty, "글")), "저장하고 다음");
});

test("답한 카드로 돌아가면 저장한 답이 그대로 채워진다", () => {
  const saved = round({ custom_text: "글", memo: "메모" });
  saved.candidates[1].is_picked = true;
  assert.deepEqual(answerOf(draftOf(saved)), { candidate_ids: [12], custom_text: "글", memo: "메모" });
});

test("체크하지 않은 첫 카드부터, 다 봤으면 맨 끝", () => {
  const done = round({ answered_at: "2026-12-24T00:00:00Z" });
  assert.equal(firstUnanswered([done, round()]), 1);
  assert.equal(firstUnanswered([done, done]), 2);
  assert.equal(firstUnanswered([]), 0);
});
