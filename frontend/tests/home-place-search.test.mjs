import assert from "node:assert/strict";
import { test } from "node:test";
import { outcomeFor } from "../src/domains/home/lib/place-search.ts";

// 장소 검색 결과는 요청할 때의 검색어에 묶여 있다. 훅의 효과·상태는 node:test 로 돌릴 수 없어서(R DOM 없음),
// 늦은 응답을 거르는 판단만 lib/place-search.ts 에 두고 여기서 본다.

const place = (place_name) => ({
  place_name,
  address_name: "경기 성남시 분당구 판교역로 166",
  road_address_name: null,
  category_name: null,
  category_group_name: null,
  phone: null,
  lng: 127.11,
  lat: 37.39,
});

test("검색 결과는 요청한 검색어와 지금 입력칸의 검색어가 같을 때만 보인다", () => {
  const found = { query: "판교", places: [place("판교역"), place("판교테크노밸리")], error: null };
  assert.deepEqual(outcomeFor(found, "판교"), found);
  // 앞뒤 공백은 같은 검색어다(검색어는 공백을 잘라 보낸다)
  assert.deepEqual(outcomeFor(found, " 판교 "), found);
  // "판교" 로 찾은 결과가 늦게 도착했는데 입력칸이 이미 바뀌었다 → 보이지 않는다
  assert.equal(outcomeFor(found, "판교역"), null);
  assert.equal(outcomeFor(found, "판"), null);
  assert.equal(outcomeFor(found, ""), null);
  assert.equal(outcomeFor(null, "판교"), null);
});

test("옛 검색어의 오류도 새 검색어 아래에 보이지 않고, 같은 검색어면 그대로 보인다", () => {
  const failure = { query: "판교", places: [], error: "장소 검색에 실패했습니다" };
  assert.deepEqual(outcomeFor(failure, "판교"), failure);
  assert.equal(outcomeFor(failure, "판교역"), null);
});
