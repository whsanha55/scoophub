import assert from "node:assert/strict";
import { test } from "node:test";
import { affectsStats } from "../src/domains/home/lib/stats-refresh.ts";

// 저장한 변경이 구간 통계와 관련이 있는가. 메모만 바꾼 변경은 통계를 다시 읽을 필요가 없다
// (훅의 타이머·요청은 node:test 로 돌릴 수 없어서 판단만 여기서 본다).

test("메모만 담은 변경은 구간 통계에 영향을 주지 않는다", () => {
  assert.equal(affectsStats({ memo: "남향" }), false);
  assert.equal(affectsStats({ memo: "" }), false);
});

test("메모 외의 키가 하나라도 있으면 통계를 다시 읽는다(빈 본문도 다시 읽는다)", () => {
  assert.equal(affectsStats({ memo: "남향", name: "판교 백현동 아파트" }), true);
  assert.equal(affectsStats({ home_score: null }), true);
  assert.equal(affectsStats({ enabled: false }), true);
  assert.equal(affectsStats({}), true);
});
