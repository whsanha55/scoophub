import assert from "node:assert/strict";
import { test } from "node:test";
import { recentFirst } from "../src/domains/home/lib/notes.ts";

// 비교 노트 목록 순서. 노트를 열 때 last_opened_at 이 갱신되므로 최근에 연 노트가 위로 온다.
// 응답(GET /api/home/notes)에는 수정 시각이 없어서, 한 번도 안 연 노트는 id 순(최신 먼저)으로 맨 위에 둔다.

const note = (id, last_opened_at) => ({
  id,
  title: `노트${id}`,
  weight_time: 0.4,
  weight_cost: 0.4,
  weight_home: 0.2,
  budget_monthly_wan: null,
  settings: { fuel_efficiency: 12, fuel_price: 1750, conversion_rate: 4.5 },
  last_opened_at,
  destination_count: 0,
  candidate_count: 0,
});

test("노트 목록은 한 번도 안 연 노트(id 큰 순), 최근에 연 노트 순으로 놓고 입력 배열은 바꾸지 않는다", () => {
  const notes = [
    note(1, "2026-12-10T01:00:00Z"),
    note(2, null),
    note(3, "2026-12-14T01:00:00Z"),
    note(4, "2026-12-10T01:00:00Z"),
    note(5, null),
  ];
  assert.deepEqual(recentFirst(notes).map((n) => n.id), [5, 2, 3, 4, 1]);
  assert.deepEqual(notes.map((n) => n.id), [1, 2, 3, 4, 5]);
  // 시각을 읽을 수 없는 노트는 맨 아래로
  const broken = [note(6, "invalid"), note(7, "2026-01-01T00:00:00Z")];
  assert.deepEqual(recentFirst(broken).map((n) => n.id), [7, 6]);
});
