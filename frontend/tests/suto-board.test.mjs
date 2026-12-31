import assert from "node:assert/strict";
import { test } from "node:test";
import "./helpers/alias-hooks.mjs";

// 별칭·확장자 없는 import 는 alias-hooks 가 훅에 연결한 뒤 동적으로 가져온다.
const { BOARD_STATUSES, TONE, formatDay, formatPeriod, nextMonths, noteRows, statToneOf, statusesOf, textLines, toneOf } = await import("../src/domains/suto/lib/board.ts");
const housing = await import("../src/domains/suto/lib/housing.ts");
const line2 = await import("../src/domains/suto/lib/line2.ts");
const date = await import("../src/domains/suto/lib/date.ts");
const travel = await import("../src/domains/suto/lib/travel.ts");
const ledger = await import("../src/domains/suto/lib/ledger.ts");
const history = await import("../src/domains/suto/lib/history.ts");

const TODAY = "2026-12-18"; // 금요일
const item = (over) => ({
  id: 1, ext_key: "k", is_manual: false, title: "t", url: null, category: null, area: null,
  start_date: null, end_date: null, first_seen_at: "", data: {}, mark: null, ...over,
});
const mark = (status, extra = {}) => ({ status, memo: "", req_state: null, req_result: null, marked_at: "", processed_at: null, data: {}, ...extra });

test("날짜는 요일과 함께, 기간은 시작~끝으로 표시하고 빈 값은 빈 문자열", () => {
  assert.equal(formatDay("2027-01-09"), "1/9(토)");
  assert.equal(formatPeriod("2027-01-09", "2027-01-10"), "1/9(토) ~ 1/10(일)");
  assert.equal(formatPeriod(null, "2027-01-10"), "1/10(일)");
  assert.equal(formatDay(null), "");
});

test("여행 월 칩은 이번 달부터 다섯 달, 해를 넘긴다", () => {
  assert.deepEqual(nextMonths(new Date(2026, 11, 18)), ["2026-12", "2027-01", "2027-02", "2027-03", "2027-04"]);
});

test("상태값은 보드마다 다르고 모르는 보드는 없음", () => {
  assert.deepEqual(statusesOf("line2"), ["가볼래", "다녀옴", "패스"]);
  assert.deepEqual(statusesOf("housing"), []);
  assert.deepEqual(statusesOf("nope"), []);
});

test("태그 색: 장부 상태·확인 필요 갈래·보드 표시는 모두 표에 있고, 모르는 값은 회색", () => {
  const all = [...ledger.LEDGER_STATUSES, "당첨 확인", "의심", "미발표", ...Object.values(BOARD_STATUSES).flat()];
  assert.deepEqual(all.filter((s) => !(s in TONE)), []);
  assert.equal(toneOf("당첨"), "green");
  assert.equal(toneOf("낙첨"), "pink");
  assert.equal(toneOf("넘김"), "orange");
  assert.equal(toneOf("관심"), "purple");
  assert.equal(toneOf("후보"), "blue");
  assert.equal(toneOf("패스"), "gray");
  assert.equal(toneOf("전시"), "gray");
  assert.equal(statToneOf("7일 안 신청 마감"), "orange");
  assert.equal(statToneOf("새 숫자"), "gray");
});

test("청약: 무순위 기본은 수도권, 접수 날짜 칸은 D-n·접수 중·오늘 마감·공고", () => {
  const rows = [
    item({ id: 1, category: "apt", area: "서울", start_date: "2026-12-20", end_date: "2026-12-20" }),
    item({ id: 2, category: "apt", area: "부산", start_date: "2026-12-18", end_date: "2026-12-18" }),
    item({ id: 3, category: "pub", area: "서울", end_date: "2026-12-30", data: { notice: "2026-12-10", type: "행복주택(신혼희망)" } }),
  ].map(housing.toHousingRow);
  const f = housing.housingDefault("apt");
  assert.deepEqual(rows.filter((r) => r.sec === "apt" && housing.housingPass(r, "apt", f, TODAY)).map((r) => r.item.id), [1]);
  assert.deepEqual(housing.housingStub(rows[0], TODAY), { big: "D-2", small: "12/20(일)", hot: false });
  assert.deepEqual(housing.housingStub(rows[1], TODAY), { big: "접수 중", small: "오늘 마감", hot: true });
  assert.deepEqual(housing.housingStub(rows[2], TODAY), { big: "공고", small: "12/10(목)" });
  assert.equal(housing.pubKind(rows[2]), "신혼희망");
  assert.equal(housing.eok("44,831"), "4.48억");
});

test("청약: 공고문에서 읽은 전세금·요약, 예비입주자 모집은 단지 전체 세대수와 구분해 보인다", () => {
  const [a, b, c] = [
    item({ id: 1, category: "pub", data: { units: 823, rent: "전세금 2.55억 ~ 13.88억 (p.11)", lines: ["자격 (p.14)", 3] } }),
    item({ id: 2, category: "pub", data: { units: 1024, wait: 228 } }),
    item({ id: 3, category: "pub" }),
  ].map(housing.toHousingRow);
  assert.equal(housing.supplyText(a), "823세대");
  assert.equal(a.rent, "전세금 2.55억 ~ 13.88억 (p.11)");
  assert.deepEqual(a.lines, ["자격 (p.14)"]);
  assert.equal(housing.supplyText(b), "예비입주자 228명 모집 (단지 전체 1024세대)");
  assert.equal(housing.supplyText(c), "");
  assert.deepEqual([c.rent, c.lines], ["", []]);
});

test("청약: 알림 기준만은 ok 로 거른다(공개 조회에는 ok 가 없어 오너만 쓴다)", () => {
  const [a, b] = [item({ id: 1, category: "sale", data: { ok: true } }), item({ id: 2, category: "sale" })].map(housing.toHousingRow);
  const f = { ...housing.housingDefault("sale"), ok: true };
  assert.equal(housing.housingPass(a, "sale", f, TODAY), true);
  assert.equal(housing.housingPass(b, "sale", f, TODAY), false);
});

test("2호선: 기본은 등급 상·중, 상 먼저(같으면 끝나는 순), 내가 표시한 것을 보는 보기는 등급으로 숨기지 않음", () => {
  // 패스는 서버 기본 보기(패스 빼고)가 이미 뺀다
  const rows = [
    item({ id: 1, end_date: "2027-01-10", data: { lv: "중" } }),
    item({ id: 2, end_date: "2027-01-20", data: { lv: "상" } }),
    item({ id: 3, end_date: "2027-01-05", data: { lv: "하" } }),
    item({ id: 5, end_date: "2027-01-02", data: { lv: "상" } }),
  ].map(line2.toLine2Row);
  assert.deepEqual(line2.line2View(rows, line2.LINE2_DEFAULT, TODAY).map((r) => r.item.id), [5, 2, 1]);
  const liked = [item({ id: 4, data: { lv: "하" }, mark: mark("가볼래") })].map(line2.toLine2Row);
  assert.deepEqual(line2.line2View(liked, line2.LINE2_DEFAULT, TODAY, "", "가볼래").map((r) => r.item.id), [4]);
  assert.deepEqual(line2.line2View(rows, { ...line2.LINE2_DEFAULT, sort: "e", level: "전체" }, TODAY).map((r) => r.item.id), [5, 3, 1, 2]);
});

test("2호선: 오늘(금) 저녁은 평일 저녁 여는 곳, 이번 주말은 토·일에 하는 주말 행사", () => {
  const tabs = line2.line2Tabs(TODAY);
  const [eve, wkend, past] = [
    item({ data: { wkEve: true } }),
    item({ start_date: "2026-12-20", data: { wkend: true } }),
    item({ end_date: "2026-12-18", data: { wkend: true } }),
  ].map(line2.toLine2Row);
  assert.equal(tabs.tonight(eve), true);
  assert.equal(tabs.tonight(wkend), false);
  assert.equal(tabs.weekend(wkend), true);
  assert.equal(tabs.weekend(past), false);
});

test("2호선: 일요일의 이번 주말은 어제(토)와 오늘", () => {
  const tabs = line2.line2Tabs("2026-12-20");
  const [today, nextSat] = [
    item({ end_date: "2026-12-20", data: { wkend: true } }),
    item({ start_date: "2026-12-26", data: { wkend: true } }),
  ].map(line2.toLine2Row);
  assert.equal(tabs.weekend(today), true);
  assert.equal(tabs.weekend(nextSat), false);
});

test("데이트: 마감순은 신청 마감 → 방문 시작 → 방문 끝, 신청 마감 지난 것과 패스는 숨김", () => {
  const rows = [
    item({ id: 1, data: { visitEnd: "2026-12-31" } }),
    item({ id: 2, data: { applyEnd: "2026-12-25", visitEnd: "2027-01-10" } }),
    item({ id: 3, start_date: "2026-12-22", data: { visitEnd: "2027-02-01" } }),
    item({ id: 4, data: { applyEnd: "2026-12-10", visitEnd: "2027-01-10" } }),
    item({ id: 5, data: { applyEnd: "2026-12-10", visitEnd: "2027-01-10" }, mark: mark("신청함") }),
    item({ id: 6, data: { applyEnd: "2026-12-20" }, mark: mark("패스") }),
  ].map(date.toDateRow);
  assert.deepEqual(date.dateView(rows, date.DATE_DEFAULT, TODAY).map((r) => r.item.id), [3, 2, 1, 5]);
  // 칩 건수도 같은 행으로 센다. 숨김을 끄면 전부, 패스 보기는 패스를 가리지 않는다
  const shown = (hideGone, view) => date.dateShown(rows, hideGone, TODAY, view).map((r) => r.item.id);
  assert.deepEqual(shown(true), [1, 2, 3, 5]);
  assert.deepEqual(shown(false), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(shown(true, "패스"), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(date.dateStub(rows[1], TODAY), { big: "D-7", small: "신청 마감", sub: "12/25(금)", hot: false });
  assert.equal(date.dateStub(date.toDateRow(item({ data: { applyEnd: "2026-12-24" } })), TODAY).hot, true); // D-6 = 7일 안
  assert.deepEqual(date.dateStub(rows[0], TODAY), { big: "진행 중", small: "끝", sub: "12/31(목)" });
  assert.deepEqual(date.dateStub(date.toDateRow(item({})), TODAY), { big: "상시" });
});

test("데이트: 표시 안 함 보기는 표시를 고르면 바로 빼고 메모만 있으면 남긴다", () => {
  const rows = [
    item({ id: 1 }),
    item({ id: 2, mark: mark(null, { memo: "토요일" }) }),
    ...["관심", "봇 신청", "신청함", "확정", "다녀옴", "패스"].map((s, i) => item({ id: 3 + i, mark: mark(s) })),
  ].map(date.toDateRow);
  const ids = (view, f = {}) => date.dateView(rows, { ...date.DATE_DEFAULT, ...f }, TODAY, view).map((r) => r.item.id);
  assert.deepEqual(ids("unmarked"), [1, 2]);
  assert.deepEqual(ids("unmarked", { hideGone: false }), [1, 2]);
  assert.deepEqual(ids("all"), [1, 2, 3, 4, 5, 6, 7]);
});

test("여행: 상품을 묶어 최저가 출발을 대표로, 가격순 기본, 연차로 거른다(패스 출발은 서버 보기가 뺀다)", () => {
  const dep = (id, key, dep, price1, leave) =>
    item({ id, ext_key: `${key}|${dep}`, start_date: dep, category: "에어텔", area: "오사카", data: { price1, leave, days: 3, nation: "일본" } });
  const products = travel.groupTravel([
    dep(1, "a", "2027-01-02", 300000, 1), dep(3, "a", "2027-01-09", 280000, 2), dep(4, "b", "2027-01-10", 260000, 1),
    item({ id: 9, ext_key: "mn-1", title: "가격 없음" }),
  ]);
  assert.equal(products.length, 2);
  const view = travel.travelView(products, travel.TRAVEL_DEFAULT, { flight: 300000, room: 100000 });
  assert.deepEqual(view.map((p) => [p.key, p.best.item.id]), [["b", 4], ["a", 3]]);
  const leave1 = travel.travelView(products, { ...travel.TRAVEL_DEFAULT, leave: "1" }, null);
  assert.deepEqual(leave1.map((p) => [p.key, p.best.item.id]), [["b", 4], ["a", 1]]);
  assert.equal(travel.discountOf({ flight: 300000, room: 100000 }, products[0], products[0].deps[0]), 25); // 3일 기준 40만(항공 30만 + 1박 5만 × 2박) 대비 30만
});

test("장부: 처음 정렬은 오너 할 일 보기의 마감 가까운 순(마감 없음은 뒤), 상태 없는 행은 표에서 뺀다", () => {
  const row = (id, status, end) => item({ id, ext_key: String(id), data: { status, end } });
  const rows = [row(1, "넘김", "2026-12-30"), row(2, "넘김", "2026-12-20"), row(3, "보류", ""), row(4, "", "2026-12-19")].map(ledger.toLedgerRow);
  assert.deepEqual(ledger.ledgerView(rows, ledger.LEDGER_DEFAULT, TODAY).map((r) => r.item.id), [2, 1, 3]);
  assert.deepEqual(ledger.LEDGER_VIEW_SORTS.todo, [ledger.LEDGER_DEFAULT.sortKey, ledger.LEDGER_DEFAULT.sortDir]);
});

test("장부: 제목은 슈투에서 모은 건만 슈투 글로, 그 밖은 원래 주소로 열고 수집한 곳·발표 방법을 읽는다", () => {
  const row = (url, data) => ledger.toLedgerRow(item({ ext_key: "1", url, data: { status: "후보", ...data } }));
  const suto = row("https://a.kr/1", {});
  assert.deepEqual([suto.src, suto.announce, ledger.titleUrl(suto)], ["슈투", "", "https://www.suto.co.kr/cpevent/1"]);
  const other = row("https://a.kr/1", { src: "한푼줍줍", ann: "2027-01-08 고정 댓글" });
  assert.deepEqual([other.src, other.announce, ledger.titleUrl(other)], ["한푼줍줍", "2027-01-08 고정 댓글", "https://a.kr/1"]);
  assert.equal(ledger.titleUrl(row(null, { src: "한푼줍줍" })), "");
  assert.equal(ledger.titleUrl(row("javascript:alert(1)", { src: "한푼줍줍" })), "");
});

test("장부: 결정 버튼은 넘김·보류·폰 대기·후보·다시 볼 버림에만, 후보는 내가 했어요·제외", () => {
  const row = (status, extra = {}, m = null) => ledger.toLedgerRow(item({ data: { status, ...extra }, mark: m }));
  const keys = (r) => ledger.decisionsFor(r, TODAY)?.map(([k, label]) => `${k}:${label}`) ?? null;
  assert.deepEqual(keys(row("넘김")), ["did:내가 했어요", "skip:안 할래요", "bot:봇이 해 줘"]);
  assert.deepEqual(keys(row("폰 대기")), ["did:내가 했어요", "skip:안 할래요"]);
  assert.deepEqual(keys(row("후보")), ["did:내가 했어요", "skip:제외"]);
  assert.deepEqual(keys(row("버림", { end: "2026-12-30", what: "봇 규칙" })), ["did:내가 했어요", "bot:봇이 해 줘", "skip:안 볼래요"]);
  assert.equal(keys(row("버림", { end: "2026-12-30", what: "오너가 버림" })), null);
  assert.equal(keys(row("응모완료")), null);
  assert.equal(keys(row("당첨")), null);
});

test("장부: 오너 판정은 응모한 행에만, 반영 여부는 data.led.sync 와 비교", () => {
  const row = (data) => ledger.toLedgerRow(item({ data }));
  const o = { win: "당첨", why: "DM", due: "", at: "2026-12-19 10:00:00" };
  assert.equal(ledger.canJudge(row({ status: "응모완료" })), true);
  assert.equal(ledger.canJudge(row({ status: "확인 필요" })), true);
  assert.equal(ledger.canJudge(row({ status: "넘김" })), false);
  assert.equal(row({ status: "당첨", owner: o }).synced, false);
  assert.equal(row({ status: "당첨", owner: o, led: { sync: o.at } }).synced, true);
  assert.equal(row({ status: "응모완료" }).synced, true);
  assert.equal(row({ status: "당첨", owner: o, src: "한푼줍줍" }).synced, true); // 슈투 응모함이 없는 건
  assert.deepEqual(row({ status: "당첨", owner: o, win: { state: "당첨", due: "12/20" } }).owner, o);
  assert.equal(row({ status: "당첨", win: { state: "당첨", due: "12/20" } }).winDue, "12/20");
});

test("장부 확인 필요를 봇 판정으로 나눠 보임: 당첨 확인 요청 → 당첨 확인, 의심 → 의심, 그 밖 → 미발표(상태는 그대로)", () => {
  const rows = [
    { status: "확인 필요", win: { state: "당첨 확인 요청", why: "DM" } }, { status: "확인 필요", win: { state: "의심" } },
    { status: "확인 필요", win: { state: "확인 필요" } }, { status: "확인 필요" },
  ].map((d, i) => ledger.toLedgerRow(item({ id: i, data: d })));
  assert.deepEqual(rows.map(ledger.askKind), ["당첨 확인", "의심", "미발표", "미발표"]);
  assert.deepEqual(rows.map((r) => r.status), ["확인 필요", "확인 필요", "확인 필요", "확인 필요"]);
});

test("미발표 행의 발표일 N일 지남: 오늘 − 발표일, 발표일이 없으면 마감+14일 추정, 미발표 보기는 오래된 것 먼저", () => {
  const rows = [
    { status: "확인 필요", result: "2026-12-10" }, // 8일 지남
    { status: "확인 필요", end: "2026-11-30" }, // 추정 12-14 → 4일
    { status: "확인 필요", result: "2026-12-20" }, // 아직
    { status: "확인 필요", result: "2026-12-01", win: { state: "의심" } }, // 미발표 아님
    { status: "확인 필요" }, // 날짜 없음
  ].map((d, i) => ledger.toLedgerRow(item({ id: i, data: d })));
  assert.deepEqual(rows.map((r) => ledger.overdue(r, TODAY)), [8, 4, null, null, null]);
  assert.deepEqual(rows.map((r) => r.annEst), [false, true, false, false, false]);
  // 미발표 보기(서버가 미발표만 보냄)의 정렬
  const [sortKey, sortDir] = ledger.LEDGER_VIEW_SORTS.unseen;
  const unseen = rows.filter((r) => ledger.askKind(r) === "미발표");
  assert.deepEqual(ledger.ledgerView(unseen, { ...ledger.LEDGER_DEFAULT, sortKey, sortDir }, TODAY).map((r) => r.item.id), [0, 1, 2, 4]);
});

test("응모완료도 봇 판정이 없고 발표일(없으면 마감+14일)이 지났으면 N일 지남, 확인한 날도 읽음", () => {
  const rows = [
    { status: "응모완료", result: "2026-12-17", win: { state: "", look: "인스타", seen: "2026-12-16" } }, // 1일 지남
    { status: "응모완료", result: "2026-12-18" }, // 오늘
    { status: "응모완료", result: "2026-12-10", win: { state: "DM 발표" } }, // 봇 판정 있음
    { status: "응모완료", end: "2026-12-03" }, // 추정 12-17 → 1일
    { status: "응모완료", end: "2026-12-04" }, // 추정 오늘
    { status: "응모완료", end: "2026-11-01", result: "2026-12-20" }, // 발표일이 추정일보다 먼저
    { status: "응모완료" }, // 날짜 없음
    { status: "낙첨", result: "2026-12-10" },
  ].map((d, i) => ledger.toLedgerRow(item({ id: i, data: d })));
  assert.deepEqual(rows.map((r) => ledger.overdue(r, TODAY)), [1, null, null, 1, null, null, null, null]);
  assert.deepEqual([rows[0].winLook, rows[0].winSeen], ["인스타", "2026-12-16"]);
});

test("당첨 대기 구분 칩: 수단이 둘이면 문자·DM 양쪽, 문자도 DM 도 없는 개별은 그 밖, 값이 없으면 모름", () => {
  const rows = ["개별 · 문자", "개별 · 문자, DM", "개별 · DM, 카톡", "개별 · 연락", "공개 · 홈페이지, 문자", "모름", undefined]
    .map((how, i) => ledger.toLedgerRow(item({ id: i, data: { status: "응모완료", how } })));
  assert.equal(rows[6].how, "모름");
  const ids = (how) => ledger.ledgerView(rows, { ...ledger.LEDGER_DEFAULT, how }, TODAY).map((r) => r.item.id).sort();
  assert.deepEqual(Object.fromEntries(ledger.HOW_CATS.map((c) => [c, ids(c)])), {
    "개별 문자": [0, 1], "개별 DM": [1, 2], "개별 그 밖": [3], 공개: [4], 모름: [5, 6],
  });
  assert.equal(ids("").length, 7);
});

test("당첨 대기 보기는 발표일 빠른 순, 발표일이 없으면 마감+14일, 날짜가 없으면 맨 뒤", () => {
  const rows = [{}, { result: "2026-12-20" }, { end: "2026-12-05" }, { result: "2026-12-10" }] // 추정 12-19
    .map((d, i) => ledger.toLedgerRow(item({ id: i, data: { status: "응모완료", ...d } })));
  const [sortKey, sortDir] = ledger.LEDGER_VIEW_SORTS.wait;
  assert.deepEqual(ledger.ledgerView(rows, { ...ledger.LEDGER_DEFAULT, sortKey, sortDir }, TODAY).map((r) => r.item.id), [3, 2, 1, 0]);
});

test("장부 후보: 봇 순서(설정 order)대로, 목록에 없는 후보는 맨 뒤. 설정이 없거나 배열이 아니면 가치 큰 순", () => {
  const rows = [["a", 100], ["b", 300], ["c", null], ["d", 200]]
    .map(([ext_key, value], i) => ledger.toLedgerRow(item({ id: i, ext_key, data: { status: "후보", value } })));
  const [sortKey, sortDir] = ledger.LEDGER_VIEW_SORTS.cand;
  const keys = (order, dir = sortDir) =>
    ledger.ledgerView(ledger.withBotOrder(rows, order), { ...ledger.LEDGER_DEFAULT, sortKey, sortDir: dir }, TODAY).map((r) => r.wrId);
  assert.deepEqual(keys(["c", "gone", "a", "d"]), ["c", "a", "d", "b"]);
  assert.deepEqual(keys(["c", "gone", "a", "d"], -1), ["d", "a", "c", "b"]);
  for (const none of [undefined, null, {}, "a", []]) assert.deepEqual(keys(none), ["b", "d", "a", "c"]);
  // 순번은 목록의 위치 그대로, 후보에만
  assert.deepEqual(ledger.withBotOrder(rows, ["c", "gone", "a"]).map((r) => r.order), [3, null, 1, null]);
  const done = ledger.toLedgerRow(item({ ext_key: "a", data: { status: "응모완료" } }));
  assert.equal(ledger.withBotOrder([done], ["a"])[0].order, null);
});

test("장부 플랫폼 필터: 인스타 / 인스타 외(빈 값 포함) / 플랫폼 하나", () => {
  const rows = ["인스타그램", "유튜브", "", "네이버 블로그"]
    .map((platform, i) => ledger.toLedgerRow(item({ id: i, data: { status: "응모완료", platform } })));
  const ids = (platform) => ledger.ledgerView(rows, { ...ledger.LEDGER_DEFAULT, platform }, TODAY).map((r) => r.item.id).sort();
  assert.deepEqual(ids(""), [0, 1, 2, 3]);
  assert.deepEqual(ids(ledger.INSTA), [0]);
  assert.deepEqual(ids(ledger.NOT_INSTA), [1, 2, 3]);
  assert.deepEqual(ids("유튜브"), [1]);
});

test("장부 수집한 곳 필터: 값이 없으면 슈투, 플랫폼과 함께 걸린다", () => {
  const rows = [{}, { src: "한푼줍줍", platform: "유튜브" }, { src: "한푼줍줍" }, { src: "피넛pick" }]
    .map((d, i) => ledger.toLedgerRow(item({ id: i, data: { status: "응모완료", platform: "인스타그램", ...d } })));
  const ids = (f) => ledger.ledgerView(rows, { ...ledger.LEDGER_DEFAULT, ...f }, TODAY).map((r) => r.item.id).sort();
  assert.deepEqual(ids({}), [0, 1, 2, 3]);
  assert.deepEqual(ids({ src: ledger.SUTO_SRC }), [0]);
  assert.deepEqual(ids({ src: "한푼줍줍" }), [1, 2]);
  assert.deepEqual(ids({ src: "한푼줍줍", platform: ledger.INSTA }), [2]);
});

test("장부 검색: 서버가 찾아 온 행은 할 일 종류·기간·플랫폼과 상관없이 다 보인다", () => {
  const rows = [
    { status: "낙첨", prize: "치킨" }, { status: "응모완료", prize: "치킨", platform: "유튜브" },
    { status: "", prize: "치킨" }, // 상태 없는 행은 표 아래 카드로만
  ].map((d, i) => ledger.toLedgerRow(item({ id: i, data: d })));
  const f = { ...ledger.LEDGER_DEFAULT, q: "치킨", cat: "앱 설치", when: "a1", platform: "인스타그램" };
  assert.deepEqual(ledger.ledgerView(rows, f, TODAY).map((r) => r.item.id).sort(), [0, 1]);
});

test("데이트 가능 일정: 없거나 모양이 다르면 기본값(평일 19시·주말 종일), 저장할 때 지난 예외는 지운다", () => {
  assert.deepEqual(date.availOf(undefined), date.AVAIL_DEFAULT);
  assert.deepEqual(date.availOf({ week: ["19:00"] }), date.AVAIL_DEFAULT);
  const a = date.availOf({ week: ["", "19:00", "19:00", "19:00", "19:00", "00:00", "10:00"], exc: { "2026-12-17": "", "2026-12-24": "", bad: "" } });
  assert.deepEqual(date.availToSave(a, TODAY), { week: a.week, exc: { "2026-12-24": "" } });
  assert.equal(date.availSummary(a, TODAY), "월 ✕ · 화 19시~ · 수 19시~ · 목 19시~ · 금 19시~ · 토 종일 · 일 10시~ · 예외 1일");
  assert.equal(date.availLabel(""), "안 됨");
});

test("2호선 봤음·신규: seen_upto 까지 들어온 것은 봤음, 그 뒤에 들어온 표시 안 한 것은 신규, 안 본 것만 필터", () => {
  const rows = [
    item({ id: 1, data: { first: "2026-12-16", lv: "상" } }),
    item({ id: 2, data: { first: "2026-12-18", lv: "상" } }),
    item({ id: 3, data: { first: "2026-12-18", lv: "상" }, mark: mark("가볼래") }),
    item({ id: 4, data: { first: "2026-12-19", lv: "하" } }),
  ].map(line2.toLine2Row);
  const upto = "2026-12-17";
  assert.deepEqual(rows.map((r) => line2.line2Seen(r, upto)), [true, false, false, false]);
  assert.deepEqual(rows.map((r) => line2.line2New(r, upto)), [false, true, false, true]);
  assert.equal(line2.line2Seen(rows[0], ""), false); // 기록이 없으면 봤음 없음
  assert.equal(line2.seenUptoAfter(rows, upto), "2026-12-19");
  assert.equal(line2.seenUptoAfter([], upto), upto);
  const unseen = line2.line2View(rows, { ...line2.LINE2_DEFAULT, unseen: true }, TODAY, upto);
  assert.deepEqual(unseen.map((r) => r.item.id), [2]); // 4 는 등급 하라 빠진다
  assert.equal(line2.seenUptoOf(null), "");
});

test("장부 스위치: 반영 안 된 요청이면 요청값으로 '다음 회차', 반영됐거나 현재값과 같으면 현재값", () => {
  const now = { tag_off: false, ig_paused: false, applied: { tag_off: "t1" }, ig_next: 1000 };
  assert.deepEqual(ledger.switchState("tag_off", now, {}), { on: true, pending: false });
  assert.deepEqual(ledger.switchState("tag_off", now, { tag_off: { v: true, at: "t2" } }), { on: false, pending: true });
  assert.deepEqual(ledger.switchState("tag_off", now, { tag_off: { v: true, at: "t1" } }), { on: true, pending: false });
  assert.deepEqual(ledger.switchState("ig_paused", now, { ig_paused: { v: false, at: "t3" } }), { on: true, pending: false });
  // 연결이 끊겨 저절로 꺼진 서브폰: 옛 요청(반영됨)은 무시하고 꺼짐, 새로 켜면 반영 대기
  const cut = { phone_off: true, applied: { phone_off: "p1" } };
  assert.deepEqual(ledger.switchState("phone_off", cut, { phone_off: { v: false, at: "p1" } }), { on: false, pending: false });
  assert.deepEqual(ledger.switchState("phone_off", cut, { phone_off: { v: false, at: "p2" } }), { on: true, pending: true });
});

test("장부 다음 인스타 묶음: 30분씩 쌓이고, 지난 시각이면 지금부터, 지났으면 '곧'", () => {
  const now = { ig_next: 10_000, applied: {} };
  assert.equal(ledger.igShifted(now, {}, 5_000, 1800), 11_800);
  assert.equal(ledger.igShifted(now, { ig_next: { v: 11_800, at: "a" } }, 5_000, 1800), 13_600);
  assert.equal(ledger.igShifted(now, {}, 20_000, -1800), 18_200);
  assert.equal(ledger.igPending({ ...now, applied: { ig_next: "a" } }, { ig_next: { v: 11_800, at: "a" } }), null);
  assert.equal(ledger.igNextText(now, new Date(20_000 * 1000)), " · 다음 묶음 곧");
  assert.equal(ledger.igNextText({ ig_open: true }, new Date()), " · 마지막 지금 진행 중");
});

test("ledger owner todo groups by reason, 보류 last, and filters the table by kind", () => {
  // 오너 할 일 보기로 받은 행(서버가 마감 전 넘김·보류만 보냄)
  const rows = [
    { status: "넘김", what: "앱 설치 필요", end: "2099-01-02" },
    { status: "넘김", what: "로그인 필요", end: "2099-01-01" },
    { status: "넘김", what: "앱 다운로드", end: "2099-01-01" },
    { status: "보류", what: "" },
  ].map((d, i) => ledger.toLedgerRow(item({ id: i, data: d })));
  const g = ledger.todoGroups(rows);
  assert.deepEqual(g.map(([k, rs]) => [k, rs.map((r) => r.item.id).sort()]), [["앱 설치", [0, 2]], ["사이트 로그인", [1]], ["보류", [3]]]);
  // 마감 가까운 순(같으면 나중에 들어온 것, 마감 없음은 뒤). 종류를 고르면 그 종류만
  assert.deepEqual(ledger.ledgerView(rows, ledger.LEDGER_DEFAULT, TODAY).map((r) => r.item.id), [2, 1, 0, 3]);
  assert.deepEqual(ledger.ledgerView(rows, { ...ledger.LEDGER_DEFAULT, cat: "앱 설치" }, TODAY).map((r) => r.item.id), [2, 0]);
});

test("항목 이력: 바뀐 키를 열 이름으로, 날짜·가치·당첨 판정·오너 결정은 읽기 쉽게, 긴 글은 상자로", () => {
  const changes = history.historyChanges({
    changed_at: "2026-12-18T09:07:00Z", by: "auto",
    before: { status: "응모완료", end: "2026-12-15", value: null, what: null, win: null, _removed_at: null },
    after: {
      status: "당첨", end: "2026-12-18", value: 30000, what: "가".repeat(41),
      win: { state: "당첨", why: "당첨 목록 대조" }, _removed_at: "2026-12-18T16:04:37.44+09:00",
    },
  });
  assert.deepEqual(changes.map((c) => [c.label, c.before, c.after, c.long]), [
    ["상태", "응모완료", "당첨", ""],
    ["마감", "12.15", "12.18", ""],
    ["추정 가치", "없음", "30,000원", ""],
    ["남긴 글", "없음", "", "가".repeat(41)],
    ["당첨 판정", "없음", "당첨", "당첨 목록 대조"],
    ["목록에서 빠짐", "없음", "12.18 16:04", ""],
  ]);
  const mark = history.historyChanges({
    changed_at: "", by: "owner",
    before: { _mark: { status: null, req_state: null } }, after: { _mark: { status: "bot", req_state: "대기" } },
  });
  assert.deepEqual(mark.map((c) => [c.label, c.before, c.after]), [["오너 결정", "없음", "봇이 해 줘"], ["요청", "없음", "대기"]]);
  assert.equal(history.historyTime("2026-12-18T11:17:00Z"), "12/18 20:17");
  // 자동화 장부 원본(led)은 줄로 안 보이고, led 만 바뀐 회차는 접어서 센다
  const led = { box: { status: "응모완료" }, at: "2026-12-19 12:13" };
  const view = history.historyView([
    { changed_at: "", by: "auto", before: { led: null }, after: { led } },
    { changed_at: "", by: "auto", before: { led: null, what: null }, after: { led, what: "댓글 남김" } },
  ]);
  assert.equal(view.ledOnly, 1);
  assert.deepEqual(view.shown.map((x) => x.changes.map((c) => c.label)), [["남긴 글"]]);
  // 날짜로 시작하는 글은 자르지 않고, UTC 로 적힌 시각은 KST 로
  const misc = history.historyChanges({
    changed_at: "", by: "owner",
    before: { _removed_at: null, _mark: { memo: null } },
    after: { _removed_at: "2026-12-18T07:04:37+00:00", _mark: { memo: "2026-12-20 방문 예정" } },
  });
  assert.deepEqual(misc.map((c) => [c.label, c.after]), [["목록에서 빠짐", "12.18 16:04"], ["메모", "2026-12-20 방문 예정"]]);
  const verdict = history.historyChanges({
    changed_at: "", by: "owner",
    before: { owner: null }, after: { owner: { win: "당첨", why: "인스타 DM", due: "12/21", at: "2026-12-19 12:38:58" } },
  });
  assert.deepEqual(verdict.map((c) => [c.label, c.before, c.after, c.long]), [["오너 판정", "없음", "당첨", "인스타 DM · 기한 12/21"]]);
  const how = history.historyChanges({ id: 6, action: "update", changed_by: "suto_writer", changed_at: "", before: { how: null }, after: { how: "개별 · 문자" } });
  assert.deepEqual(how.map((c) => [c.label, c.before, c.after]), [["발표 구분", "없음", "개별 · 문자"]]);
  assert.equal(history.historyStart(item({ first_seen_at: "2026-12-18T04:04:27Z" })), "DB로 옮김 — 이 전의 변경은 기록이 없어요");
  assert.equal(history.historyStart(item({ first_seen_at: "2026-12-19T01:00:00Z" })), "처음 수집");
});

const actions = await import("../src/domains/suto/lib/actions.ts");

test("행동 상세: 계정·문구를 앞에, 빈 값은 빼고 한 줄로", () => {
  assert.equal(actions.actionDetail({ url: "https://a.b/p", account: "brand" }, []), "@brand · https://a.b/p");
  assert.equal(actions.actionDetail({ fields: ["이름", "전화"], consent: true, files: [] }, []), "항목: 이름, 전화 · 수집 동의");
  assert.equal(actions.actionDetail({ text: "", photo: false }, []), "");
  assert.equal(actions.actionDetail({ after: "follow", message: "잠시 후" }, [{ action: "follow", title: "팔로우", description: "" }]), "잠시 후 · 직전 행동: 팔로우");
});

test("행동 숫자: 팔로우는 새로 누른 것만, 댓글은 확인 안 된 것도, 플랫폼으로 거름", () => {
  const c = (platform, action, result, count) => ({ platform, action, result, count });
  const counts = [
    c("instagram", "follow", "ok", 3), c("instagram", "follow", "already", 5), c("youtube", "follow", "ok", 2),
    c("instagram", "comment", "ok", 4), c("instagram", "comment", "unsure", 1), c("instagram", "comment", "fail", 9), c("instagram", "blocked", "fail", 1),
  ];
  assert.deepEqual(actions.actionTotals(counts, "").map((t) => t.value), [5, 0, 5, 1]);
  assert.deepEqual(actions.actionTotals(counts, "youtube").map((t) => t.value), [2, 0, 0, 0]);
});

test("행동 기록 날짜: 시작일을 고르면 그 하루, 종료일을 고르면 기간, 뒤집히면 그 하루", () => {
  assert.deepEqual(actions.pickFrom("2026-12-30"), { from: "2026-12-30", to: "2026-12-30" });
  assert.deepEqual(actions.pickTo({ from: "2026-12-29", to: "2026-12-29" }, "2026-12-31"), { from: "2026-12-29", to: "2026-12-31" });
  assert.deepEqual(actions.pickTo({ from: "2026-12-29", to: "2026-12-29" }, "2026-12-01"), { from: "2026-12-01", to: "2026-12-01" });
  assert.deepEqual(actions.pickTo({ from: "2026-12-29", to: "2026-12-29" }, ""), { from: "2026-12-29", to: "" });
  assert.deepEqual(actions.periods("2027-01-01").map((p) => [p.label, p.period.from, p.period.to]), [
    ["오늘", "2027-01-01", "2027-01-01"], ["어제", "2026-12-31", "2026-12-31"], ["최근 7일", "2026-12-26", "2027-01-01"], ["전체", "", ""],
  ]);
});

test("플랫폼별 건수: 응모완료만, 많은 것부터", () => {
  const e = (platform, completed = true) => ({ platform, completed });
  assert.deepEqual(actions.platformCounts([e("유튜브"), e("인스타그램"), e("인스타그램"), e("유튜브", false)]), [
    { platform: "인스타그램", count: 2 }, { platform: "유튜브", count: 1 },
  ]);
});

test("이벤트별: 날짜로 묶고 응모 건수는 응모완료만, 기록 없는 건은 따로 센다", () => {
  const e = (item_id, day, completed, n) => ({ item_id, day, completed, actions: Array(n).fill({}) });
  const days = actions.eventDays([e(4, "2026-12-29", true, 0), e(3, "2026-12-29", false, 1), e(2, "2026-12-29", true, 3), e(1, "2026-12-28", true, 2)]);
  assert.deepEqual(days.map((d) => [d.day, d.events.length, d.applied, d.actions, d.missing]), [["2026-12-29", 3, 2, 4, 1], ["2026-12-28", 1, 1, 2, 0]]);
  const types = [{ action: "follow", title: "팔로우", description: "" }, { action: "blocked", title: "제한 화면", description: "" }];
  const step = (action, result) => actions.stepLabel(types, { action, result });
  assert.deepEqual([step("follow", "ok"), step("follow", "already"), step("follow", "unsure"), step("blocked", "fail")], ["팔로우", "팔로우 이미", "팔로우 확인 안 됨", "제한 화면"]);
});

test("장부 버림 사유: 괄호 안 부연이 아니라 주된 사유로 나누고, 사유를 고르면 그것만", () => {
  const row = (what, i) => ledger.toLedgerRow(item({ id: i, ext_key: `${i}`, data: { status: "버림", what } }));
  const cases = [
    ["버림(같은 이벤트로 보임(#758065))", "중복"],
    ["버림(회원가입 필요(회원만 참여 — 앞서 #130141과 같은 이벤트))", "회원가입·본인확인"],
    ["버림(인스타 게시물 삭제됨(참여 불가))", "종료·참여 불가"],
    ["버림(앱 설치 필요(올원뱅크 앱에서만 열림))", "앱 설치"],
    ["버림(재학생·교직원 전용)", "참여 자격"],
    ["버림(인스타 경품 총액 4만 원 미만)", "경품 총액 미달"],
    ["버림(경품(굿즈·뷰티))", "굿즈·뷰티"],
    ["버림(현장 방문 인증샷 필요)", "구매·방문·촬영"],
    ["버림(데이트 달력으로 옮김)", "기타"],
    ["", "기타"],
  ];
  const rows = cases.map(([what], i) => row(what, i));
  assert.deepEqual(rows.map(ledger.catOf), cases.map(([, cat]) => cat));
  assert.deepEqual(ledger.ledgerView(rows, { ...ledger.LEDGER_DEFAULT, cat: "앱 설치" }, TODAY).map((r) => r.wrId), ["3"]);
});

test("남긴 글은 문장·메모마다 줄을 나누고 주소만 링크로 뗀다", () => {
  assert.deepEqual(textLines("폼 제출(https://forms.gle/aB1, 정답 4글자). 유지 — 확인 안 됨"), [
    [{ text: "폼 제출(" }, { text: "forms.gle/aB1", href: "https://forms.gle/aB1" }, { text: ", 정답 4글자)." }],
    [{ text: "유지" }],
    [{ text: "확인 안 됨" }],
  ]);
  assert.deepEqual(textLines("할 일: 댓글\n이유: AI 제외"), [[{ text: "할 일: 댓글" }], [{ text: "이유: AI 제외" }]]);
  const lines = (s) => textLines(s).map((l) => l.map((p) => p.text).join(""));
  assert.deepEqual(lines("① 팔로우 ② 댓글"), ["① 팔로우", "② 댓글"]);
  assert.deepEqual(lines('이웃추가 + 공유(글 + 사진) + 댓글 "정답 2번 + 링크" + 폼'), ["이웃추가", "공유(글 + 사진)", '댓글 "정답 2번 + 링크"', "폼"]);
  assert.deepEqual(noteRows("할 일: 댓글\n이유: AI 제외", "남긴 글"), [{ label: "할 일", text: "댓글" }, { label: "이유", text: "AI 제외" }]);
  assert.deepEqual(noteRows("스트로베리퀸", "남긴 글"), [{ label: "남긴 글", text: "스트로베리퀸" }]);
  assert.deepEqual(noteRows("", "남긴 글"), []);
  const hrefs = (s) => textLines(s).flat().filter((p) => p.href).map((p) => p.href);
  assert.deepEqual(hrefs("https://blog.naver.com/a·공식 https://www.youtube.com/@미스터사운드 https://naver.me/x에서 https://a.kr/b."), [
    "https://blog.naver.com/a", "https://www.youtube.com/@미스터사운드", "https://naver.me/x", "https://a.kr/b",
  ]);
  assert.deepEqual(hrefs("javascript:alert(1) shots/1.png"), []);
  assert.ok(textLines(`https://a.kr/${"x".repeat(80)}`)[0][0].text.length <= 36);
});

test("발표 방법: 발표 칸과 같은 맨 앞 날짜는 빼고, 날짜뿐이면 비운다", () => {
  const t = ledger.announceText;
  for (const a of ["2027년 1월 8일 (금)", "2027. 1. 8.(금)", "27.1.8.(금)", "1/8", "당첨자 발표 : 1/8(금)", "발표: 2027. 01. 08(금)"]) assert.equal(t(a, "2027-01-08"), "", a);
  assert.equal(t("2027-01-08 개별 SMS", "2027-01-08"), "개별 SMS");
  assert.equal(t("발표: 1월 4일(월) 당첨 댓글에 답글로 안내", "2027-01-04"), "당첨 댓글에 답글로 안내");
  for (const a of ["1월 8일 이내 개별 DM", "2027.1.8(금) 이후 개별 DM", "1월 9일(토) DM", "미정 원문에 없음", "12/1 ~ 1/8 발표"]) assert.equal(t(a, "2027-01-08"), a, a);
  assert.equal(t("2027-01-08 중랑구 SNS", "2027-01-08"), "중랑구 SNS");
  assert.equal(t("미정 개별 DM", ""), "개별 DM");
  assert.equal(t("1월 8일 DM", ""), "1월 8일 DM");
});
