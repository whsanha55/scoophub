import assert from "node:assert/strict";
import { test } from "node:test";
import { recentFirst } from "../src/domains/home/lib/notes.ts";

// 비교 노트 목록 순서. 노트를 열 때 last_opened_at 이 갱신되므로 최근에 연 노트가 위로 온다.

const note = (id, last_opened_at, updated_at) => ({
  id,
  title: `노트${id}`,
  destination_count: 0,
  candidate_count: 0,
  last_opened_at,
  updated_at,
});

test("노트 목록은 최근에 연 순서로 놓고, 한 번도 안 연 노트는 수정 시각으로 세며 입력 배열은 바꾸지 않는다", () => {
  const notes = [
    note(1, "2026-12-10T01:00:00Z", "2026-12-12T01:00:00Z"),
    note(2, null, "2026-12-13T01:00:00Z"),
    note(3, "2026-12-14T01:00:00Z", "2026-12-09T01:00:00Z"),
    note(4, "2026-12-10T01:00:00Z", "2026-12-11T01:00:00Z"),
  ];
  assert.deepEqual(recentFirst(notes).map((n) => n.id), [3, 2, 1, 4]);
  assert.deepEqual(notes.map((n) => n.id), [1, 2, 3, 4]);
  // 시각을 읽을 수 없는 노트는 맨 아래로
  const broken = [note(5, "invalid", "invalid"), note(6, null, "2026-01-01T00:00:00Z")];
  assert.deepEqual(recentFirst(broken).map((n) => n.id), [6, 5]);
});
