import assert from "node:assert/strict";
import { test } from "node:test";
import "./helpers/alias-hooks.mjs";

// 별칭·확장자 없는 import 는 alias-hooks 가 훅에 연결한 뒤 동적으로 가져온다.
const { hasMeasuringLeg } = await import("../src/domains/home/components/ranking-shared.ts");

// 후보지 표의 "측정 중" 표시. 표·카드 컴포넌트는 node:test 로 돌릴 수 없어서 판단만 여기서 본다.

const typical = (over) => ({ kind: "typical", confidence: "NORMAL", sampleCount: 8, ...over });

test("'측정 중' 표시: 임시값 구간이 있거나 통상 시간 구간의 신뢰도가 측정 중(n<4)이면 붙인다", () => {
  assert.equal(hasMeasuringLeg([]), false);
  assert.equal(hasMeasuringLeg([typical({})]), false);
  assert.equal(hasMeasuringLeg([typical({ confidence: "STABLE", sampleCount: 10 })]), false);
  assert.equal(hasMeasuringLeg([typical({ confidence: "MEASURING", sampleCount: 2 })]), true);
  // 서버가 신뢰도를 비워 두면 표본 수로 정한다(3개 이하가 측정 중)
  assert.equal(hasMeasuringLeg([typical({ confidence: null, sampleCount: 3 })]), true);
  assert.equal(hasMeasuringLeg([typical({ confidence: null, sampleCount: 4 })]), false);
  assert.equal(hasMeasuringLeg([{ kind: "temp" }]), true);
  // 자차 예측은 표본·신뢰도가 없지만 측정 중이 아니다
  assert.equal(hasMeasuringLeg([{ kind: "prediction", confidence: null, sampleCount: 0 }]), false);
  // 구간 하나만 해당해도 붙인다
  assert.equal(hasMeasuringLeg([{ kind: "prediction", confidence: null, sampleCount: 0 }, typical({ confidence: "MEASURING" })]), true);
});
