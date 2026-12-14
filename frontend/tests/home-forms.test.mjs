import assert from "node:assert/strict";
import { test } from "node:test";
import "./helpers/alias-hooks.mjs";

// 별칭·확장자 없는 import 는 alias-hooks 가 훅에 연결한 뒤 동적으로 가져온다.
const {
  candidateFormFrom,
  candidateInputFrom,
  candidatePatchFrom,
  emptyCandidateForm,
  emptyDestinationForm,
  destinationFormFrom,
  destinationInputFrom,
  destinationPatchFrom,
  submitBlockedReason,
  validateCandidateForm,
  validateDestinationForm,
} = await import("../src/domains/home/lib/forms.ts");

// 목적지·후보지 입력 폼: 문자열 입력의 검증과 API 입력 변환.

const place = {
  place_name: "판교테크노밸리",
  address_name: "경기 성남시 분당구 삼평동 690",
  road_address_name: "경기 성남시 분당구 판교로 242",
  category_group_name: null,
  lng: 127.1,
  lat: 37.4,
};

test("빈 목적지 폼의 기본값: 주 5회 · 08:30 도착 · 대중교통 · 측정·점수에 포함", () => {
  const form = emptyDestinationForm();
  assert.equal(form.visits_per_week, "5");
  assert.equal(form.arrive_time, "08:30");
  assert.equal(form.mode, "TRANSIT");
  assert.equal(form.max_minutes, "");
  assert.equal(form.parking_won, "");
  assert.equal(form.enabled, true);
});

test("저장 막힘 이유: 지도로 고른 위치의 주소를 찾는 동안에만 이유가 있고, 아니면 없다(null)", () => {
  // 주소가 채워지기 전에 저장하면 빈 주소가 남므로, 그동안은 저장 버튼을 막는다.
  assert.equal(submitBlockedReason(true), "주소를 찾는 중…");
  assert.equal(submitBlockedReason(false), null);
});

test("목적지 폼 검증: 이름·장소는 필수, 주 횟수는 1~7 정수, 최대 허용 시간은 비워도 된다", () => {
  const valid = { ...emptyDestinationForm(), name: "회사", place };
  assert.equal(validateDestinationForm(valid), null);
  assert.match(validateDestinationForm(emptyDestinationForm()), /이름/);
  assert.match(validateDestinationForm({ ...valid, name: "  " }), /이름/);
  assert.match(validateDestinationForm({ ...valid, place: null }), /장소/);
  assert.match(validateDestinationForm({ ...valid, visits_per_week: "" }), /주 횟수/);
  assert.match(validateDestinationForm({ ...valid, visits_per_week: "0" }), /주 횟수/);
  assert.match(validateDestinationForm({ ...valid, visits_per_week: "8" }), /주 횟수/);
  assert.match(validateDestinationForm({ ...valid, visits_per_week: "4.5" }), /주 횟수/);
  assert.match(validateDestinationForm({ ...valid, arrive_time: "" }), /도착 시각/);
  assert.match(validateDestinationForm({ ...valid, max_minutes: "-1" }), /최대 허용 시간/);
  assert.match(validateDestinationForm({ ...valid, max_minutes: "0" }), /최대 허용 시간/);
  assert.match(validateDestinationForm({ ...valid, max_minutes: "1.5" }), /최대 허용 시간/);
});

test("목적지 폼 검증: 자차일 때만 주차비를 검사한다(0 이상의 정수, 비워도 된다)", () => {
  const car = { ...emptyDestinationForm(), name: "회사", place, mode: "CAR" };
  assert.equal(validateDestinationForm(car), null);
  assert.equal(validateDestinationForm({ ...car, parking_won: "5000" }), null);
  assert.equal(validateDestinationForm({ ...car, parking_won: "0" }), null);
  assert.match(validateDestinationForm({ ...car, parking_won: "-100" }), /주차비/);
  assert.match(validateDestinationForm({ ...car, parking_won: "5천원" }), /주차비/);
  // 대중교통에는 주차비 칸이 없으므로 값이 남아 있어도 틀리지 않다
  assert.equal(validateDestinationForm({ ...car, mode: "TRANSIT", parking_won: "5천원" }), null);
});

test("목적지 입력: 장소 검색 결과로 이름·주소·좌표를 채우고, 주차비는 자차일 때만 보낸다", () => {
  const form = {
    ...emptyDestinationForm(),
    name: " 회사 A ",
    place,
    visits_per_week: "4",
    arrive_time: "09:00",
    max_minutes: "60",
    parking_won: "5000",
  };
  const transit = destinationInputFrom(form);
  assert.deepEqual(transit, {
    name: "회사 A",
    place_name: "판교테크노밸리",
    address: "경기 성남시 분당구 판교로 242",
    lat: 37.4,
    lng: 127.1,
    visits_per_week: 4,
    arrive_time: "09:00",
    max_minutes: 60,
    mode: "TRANSIT",
    enabled: true,
  });
  // '측정·점수에 포함'을 끄면 enabled: false 로 보낸다
  assert.equal(destinationInputFrom({ ...form, enabled: false }).enabled, false);
  assert.equal("parking_won" in transit, false);
  assert.equal(destinationInputFrom({ ...form, mode: "CAR" }).parking_won, 5000);
  // 비운 선택 항목은 null(없음)이다 — 추가에서는 기본값과 같고, 수정에서는 저장된 값을 지운다
  assert.equal(destinationInputFrom({ ...form, max_minutes: "" }).max_minutes, null);
  assert.equal(destinationInputFrom({ ...form, mode: "CAR", parking_won: "" }).parking_won, null);
  // 도로명 주소가 없는 장소는 지번 주소를 쓴다
  const noRoad = { ...place, road_address_name: null };
  assert.equal(destinationInputFrom({ ...form, place: noRoad }).address, "경기 성남시 분당구 삼평동 690");
});

test("선택 값(최대 허용 시간·주차비·주거 평점)은 비워도 된다 — 빈칸은 서버에 null 로 보내 지운다", () => {
  const form = { ...emptyDestinationForm(), name: "회사", place, max_minutes: "" };
  assert.equal(validateDestinationForm(form), null);
  const car = { ...form, mode: "CAR", parking_won: "" };
  assert.equal(validateDestinationForm(car), null);
  // 대중교통에는 주차비 칸이 없다
  assert.equal(validateDestinationForm({ ...car, mode: "TRANSIT", parking_won: "" }), null);

  const candidate = {
    ...emptyCandidateForm(), kind: "APARTMENT", name: "판교 백현동 아파트", place, deposit_wan: "30000", rent_wan: "0", home_score: "",
  };
  assert.equal(validateCandidateForm(candidate), null);
  assert.equal(validateCandidateForm({ ...candidate, home_score: "4.5" }), null);
});

test("목적지 수정 요청: 저장된 값과 다른 키만 보내고, 비운 선택 값은 null 로 보내 지운다", () => {
  const saved = {
    id: 3,
    note_id: 7,
    name: "본사",
    place_name: "강남역",
    address: "서울특별시 강남구 역삼동 826",
    lat: 37.0,
    lng: 127.0,
    visits_per_week: 1,
    arrive_time: "09:00",
    max_minutes: 60,
    mode: "CAR",
    parking_won: 5000,
    enabled: true,
    sort_order: 0,
  };
  // 바뀐 것이 없으면 빈 본문이다
  assert.deepEqual(destinationPatchFrom(saved, destinationInputFrom(destinationFormFrom(saved))), {});
  // 이름·주 횟수를 바꾸고 최대 허용 시간·주차비를 비웠다 → 둘은 null(지우기)
  const edited = {
    ...destinationFormFrom(saved),
    name: "본사(신사)",
    visits_per_week: "2",
    max_minutes: "",
    parking_won: "",
  };
  assert.deepEqual(destinationPatchFrom(saved, destinationInputFrom(edited)), {
    name: "본사(신사)",
    visits_per_week: 2,
    max_minutes: null,
    parking_won: null,
  });
  // 대중교통으로 바꾸면 주차비 칸이 없어 주차비는 보내지 않는다(서버에 남는다)
  assert.deepEqual(destinationPatchFrom(saved, destinationInputFrom({ ...edited, mode: "TRANSIT" })), {
    name: "본사(신사)",
    visits_per_week: 2,
    max_minutes: null,
    mode: "TRANSIT",
  });
  // 처음부터 없던 값을 비워 두면 값이 같아 보내지 않는다
  const unset = { ...saved, max_minutes: null, parking_won: null };
  assert.deepEqual(destinationPatchFrom(unset, destinationInputFrom(destinationFormFrom(unset))), {});
  // 값을 넣는 방향도 보낸다
  const filled = destinationInputFrom({ ...destinationFormFrom(unset), max_minutes: "45", parking_won: "3000" });
  assert.deepEqual(destinationPatchFrom(unset, filled), { max_minutes: 45, parking_won: 3000 });
  // '측정·점수에 포함'을 끄면 enabled 만 보낸다
  assert.deepEqual(destinationPatchFrom(saved, destinationInputFrom({ ...destinationFormFrom(saved), enabled: false })), {
    enabled: false,
  });
});

test("후보지 수정 요청: 비운 주거 평점은 null 로 보내 지우고, 메모는 건드리지 않는다", () => {
  const saved = {
    id: 9,
    note_id: 7,
    name: "용인 수지 다세대",
    kind: "VILLA",
    place_name: "수지구청",
    address: "용인시 수지구 수지로 117",
    lat: 37.3,
    lng: 127.1,
    deposit_wan: 20000,
    rent_wan: 0,
    fee_wan: 8,
    home_score: 4.5,
    memo: "남향",
    sort_order: 0,
  };
  assert.deepEqual(candidatePatchFrom(saved, candidateInputFrom(candidateFormFrom(saved))), {});
  const cleared = candidatePatchFrom(saved, candidateInputFrom({ ...candidateFormFrom(saved), home_score: "" }));
  assert.deepEqual(cleared, { home_score: null });
  assert.equal("memo" in cleared, false);
  // 처음부터 없던 주거 평점을 비워 두면 보내지 않는다
  const unset = { ...saved, home_score: null };
  assert.deepEqual(candidatePatchFrom(unset, candidateInputFrom(candidateFormFrom(unset))), {});
  assert.deepEqual(
    candidatePatchFrom(unset, candidateInputFrom({ ...candidateFormFrom(unset), home_score: "4" })),
    { home_score: 4 },
  );
  // 장소를 다시 고르면 그 장소의 이름·주소·좌표 중 바뀐 것만 보낸다(같은 경도는 보내지 않는다)
  const moved = { ...place, place_name: "수지구청사", lat: 37.31 };
  assert.deepEqual(
    candidatePatchFrom(saved, candidateInputFrom({ ...candidateFormFrom(saved), place: moved })),
    { place_name: "수지구청사", address: "경기 성남시 분당구 판교로 242", lat: 37.31 },
  );
});

test("목적지 수정 폼: 저장된 목적지 값으로 채운다(장소는 저장된 이름·주소·좌표)", () => {
  const destination = {
    id: 3,
    name: "본사",
    place_name: "강남역",
    address: "서울특별시 강남구 역삼동 826",
    lat: 37.0,
    lng: 127.0,
    visits_per_week: 1,
    arrive_time: "09:00",
    max_minutes: null,
    mode: "CAR",
    parking_won: 5000,
    enabled: false,
    sort_order: 0,
  };
  const form = destinationFormFrom(destination);
  assert.equal(form.name, "본사");
  assert.equal(form.visits_per_week, "1");
  assert.equal(form.arrive_time, "09:00");
  assert.equal(form.max_minutes, "");
  assert.equal(form.mode, "CAR");
  assert.equal(form.parking_won, "5000");
  assert.equal(form.enabled, false);
  // 저장된 목적지에는 카테고리·전화번호가 없어서 비워 둔다
  assert.deepEqual(form.place, {
    place_name: "강남역",
    address_name: "서울특별시 강남구 역삼동 826",
    road_address_name: null,
    category_name: null,
    category_group_name: null,
    phone: null,
    lat: 37.0,
    lng: 127.0,
  });
  // 다시 검색하지 않고 저장해도 주소·좌표가 그대로 남는다(포함 여부도 그대로)
  assert.deepEqual(destinationInputFrom(form), {
    name: "본사",
    place_name: "강남역",
    address: "서울특별시 강남구 역삼동 826",
    lat: 37.0,
    lng: 127.0,
    visits_per_week: 1,
    arrive_time: "09:00",
    max_minutes: null,
    mode: "CAR",
    parking_won: 5000,
    enabled: false,
  });
});

test("후보지 폼 검증: 종류·이름·장소·보증금·월세 필수, 관리비·주거 평점은 선택(메모는 상세 패널에서만 고친다)", () => {
  const valid = {
    ...emptyCandidateForm(),
    kind: "APARTMENT",
    name: "판교 백현동 아파트",
    place,
    deposit_wan: "30000",
    rent_wan: "0",
    fee_wan: "15",
    home_score: "4.5",
  };
  assert.equal(validateCandidateForm(valid), null);
  assert.match(validateCandidateForm(emptyCandidateForm()), /이름/);
  assert.match(validateCandidateForm({ ...valid, place: null }), /장소/);
  assert.match(validateCandidateForm({ ...valid, deposit_wan: "" }), /보증금/);
  assert.match(validateCandidateForm({ ...valid, deposit_wan: "-1" }), /보증금/);
  assert.match(validateCandidateForm({ ...valid, rent_wan: "60.5" }), /월세/);
  assert.match(validateCandidateForm({ ...valid, fee_wan: "만원" }), /관리비/);
  assert.match(validateCandidateForm({ ...valid, home_score: "5.5" }), /주거 평점/);
  assert.match(validateCandidateForm({ ...valid, home_score: "-0.5" }), /주거 평점/);
  assert.equal(validateCandidateForm({ ...valid, fee_wan: "", home_score: "" }), null);
  assert.equal(validateCandidateForm({ ...valid, home_score: "5" }), null);
  assert.equal(validateCandidateForm({ ...valid, home_score: "0" }), null);
});

test("후보지 입력: 만원은 숫자로, 비운 관리비는 0, 비운 주거 평점은 null. 메모는 보내지 않는다(상세 패널이 따로 저장한다)", () => {
  const form = {
    ...emptyCandidateForm(),
    kind: "VILLA",
    name: "서초 반포동 빌라",
    place,
    deposit_wan: "5000",
    rent_wan: "60",
    fee_wan: "10",
    home_score: "3.5",
  };
  assert.deepEqual(candidateInputFrom(form), {
    kind: "VILLA",
    name: "서초 반포동 빌라",
    place_name: "판교테크노밸리",
    address: "경기 성남시 분당구 판교로 242",
    lat: 37.4,
    lng: 127.1,
    deposit_wan: 5000,
    rent_wan: 60,
    fee_wan: 10,
    home_score: 3.5,
  });
  const blank = candidateInputFrom({ ...form, fee_wan: "", home_score: "" });
  assert.equal(blank.fee_wan, 0);
  assert.equal(blank.home_score, null);
  assert.equal("memo" in blank, false);
});

test("후보지 수정 폼: 저장된 후보지 값으로 채운다(메모 칸은 없다 — 상세 패널에서 고친다)", () => {
  const candidate = {
    id: 9,
    name: "용인 수지 다세대",
    kind: "VILLA",
    place_name: "수지구청",
    address: "용인시 수지구 수지로 117",
    lat: 37.3,
    lng: 127.1,
    deposit_wan: 20000,
    rent_wan: 0,
    fee_wan: 8,
    home_score: null,
    memo: "메모",
    sort_order: 0,
  };
  const form = candidateFormFrom(candidate);
  assert.equal(form.kind, "VILLA");
  assert.equal(form.deposit_wan, "20000");
  assert.equal(form.rent_wan, "0");
  assert.equal(form.fee_wan, "8");
  assert.equal(form.home_score, "");
  assert.equal("memo" in form, false);
  assert.deepEqual(candidateInputFrom(form), {
    kind: "VILLA",
    name: "용인 수지 다세대",
    place_name: "수지구청",
    address: "용인시 수지구 수지로 117",
    lat: 37.3,
    lng: 127.1,
    deposit_wan: 20000,
    rent_wan: 0,
    fee_wan: 8,
    home_score: null,
  });
});
