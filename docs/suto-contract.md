# suto 보드 약속 (scoophub ↔ suto-event)

오너 확정 2026-12-19. suto-event 저장소에도 같은 뜻으로 적고, 키마다 누가 쓰는지의 표는 이 문서에만 둡니다.

## 경계

- **scoophub** = 조회 + 오너가 직접 하는 CRUD. 보드 5개(청약·2호선·데이트·여행·응모 장부)를 보여 주고, 오너가 판정·표시·메모·요청(내가 했어요/안 할래요/봇이 해 줘, 봇 신청, 캘린더 등록)·설정 스위치를 직접 넣고 고칩니다. 표 구조(`suto_` 마이그레이션)도 scoophub 만 바꿉니다. 슈투 사이트나 디스코드를 부르지 않고, 봇 전용 키(`data.led`, 설정 `suto/state.*`)는 내용을 해석하지 않습니다.
- **suto-event** = 자동화. 수집·응모·당첨 후보 판정·슈투 응모함 칸 맞추기를 하고, scoophub 에서 오너가 지시한 것(요청 `req_state: 대기`, 봇 신청, `calReq`, 오너 판정 `data.owner`, 설정 스위치)을 읽어 그대로 실행한 뒤 결과를 scoophub DB 에 기록하고, 알림은 디스코드로 보냅니다. DB 는 `scripts/sdb.py` 로만 읽고 쓰며(롤 `suto_writer`), 표 구조를 바꾸거나 오너 입력(`data.owner`, 오너 표시·메모)을 쓰지 않습니다(예외: 오너가 슈투 응모함에서 옮긴 칸을 옮겨 적는 것, 오너가 대화에서 직접 당첨이라고 한 건을 대신 적는 것만).
- 이슈 위치: 화면·API·표 구조 → scoophub, 수집·응모·판정·알림 → suto-event, 둘에 걸치면 scoophub 표 구조 먼저.
- `suto_` 표를 바꾸는 마이그레이션 파일 이름은 `V<번호>__suto_*.sql` 로 합니다 — suto-event `scripts/test_sdb.py` 가 `../scoophub` 의 `V*__suto*.sql` 만 골라 적용합니다(suto-event #38).

## 누가 쓰고 읽는지

웹 = scoophub 화면·`/api/suto/owner/**`(오너만). sdb = suto-event `scripts/sdb.py`. 기준: V58~V62, sdb.py docstring.

| 표 · 키 | 쓰는 쪽 | 읽는 쪽 |
|---|---|---|
| `suto_board` 구조·`is_public`·`hidden`·`sort`·`history_skip_keys` | 마이그레이션 | 웹 |
| `suto_board.updated_at`(마지막 반영) | sdb `replace`·`merge --touch` | 웹 |
| `suto_board_error` | sdb(`--error`·`error`·쓰기 실패) | 웹(오너) |
| `suto_item` 행·공통 컬럼(title·url·category·area·날짜·`removed_at`) | sdb `replace`·`merge`·`hide`, 웹 삭제(`removed_at`) | 웹 · sdb `dump`·`todo` |
| `suto_item.data` 수집 필드(보드마다 `boards/<board>.json` fields) | sdb | 웹 |
| `data.src`(응모 장부, 수집한 곳. 없으면 슈투) | sdb `merge`(run.py ledger) | 웹(표시, 제목 링크를 슈투 글로 할지 원래 주소로 할지) |
| `data.ann`(응모 장부, 발표하는 곳·방법. 응모 전에는 수집 초안, 응모한 뒤에는 원문에서 확인한 것) | sdb `merge`(run.py ledger) | 웹(표시만) |
| `data.how`(응모 장부, 당첨을 어떻게 알게 되는지. `개별 · 수단`·`공개 · 곳`·`모름`, 수단이 여럿이면 `, ` 로 이음. 없으면 모름) | sdb `merge`(run.py ledger) | 웹(발표 구분 배지, "당첨 대기" 보기의 구분 칩. 분류 규칙은 자동화에만 둠) |
| `data.led`(응모 장부 원본: 한 일·남긴 글·처리 주체·`box`·`sync` 등) | sdb `merge --keep-hidden`(run.py `led_write`) | sdb `led`. 웹은 해석하지 않고 `led.sync` 만 오너 판정 반영 대기 표시에 씀(보드 항목 API 는 `led` 에서 `sync` 만 내림) |
| `data.win`(당첨 후보 판정) | sdb `merge`(wins.py·run.py). 웹 판정 "미정"이 지움 | 웹 · sdb `led` |
| `data.owner`(오너 판정 `{win, why, due, at}`) | 웹 `PUT …/items/{id}/verdict`(이때 `data.status` 도 바꿈). 예외: sdb `merge`(run.py ledger)가 오너가 슈투 응모함에서 칸을 옮긴 것을 볼 때만 옮겨 적음(칸 3 → 당첨, 칸 2 → 미정, why "슈투 응모함에서 …으로 옮김", 더 나중 판정이 이김, suto-event #35). 오너가 대화에서 직접 당첨이라고 한 건은 sdb `merge`(wins.py `confirm`, suto-event `suto-prize-won` 스킬)가 화면과 같은 모양으로 `data.owner`·`data.status` 를 씀(오너 2026-12-22). 봇이 스스로 판정을 정해 쓰지는 않음 | sdb `led`(run.py 가 슈투 응모함 칸을 맞춤) |
| `data.cal`(데이트 캘린더 등록 기록) · `data.ok`(청약 알림 기준) | sdb | 웹(오너만 — 공개 뷰 V59 가 뺌) |
| `suto_item_mark.status`·`memo` | 웹 `PUT …/mark` | sdb `todo`·`dump` |
| `suto_item_mark.req_state` | 웹(장부에서 did·skip·bot → `대기`), sdb `result`(→ `처리됨`) | sdb `todo req`, 웹 |
| `suto_item_mark.req_result`·`processed_at` | sdb `result` | 웹 |
| `suto_item_mark.data.calReq` | 웹(데이트 캘린더 등록 버튼) | sdb `todo cal` |
| `suto_item_mark.data.bot`, 데이트 `status`(봇 신청 → 신청함·관심·패스) | sdb `result` | 웹 |
| 설정 `<board>/fields` | sdb(쓸 때마다 `boards/<board>.json`) | 없음(화면은 안 씀) |
| 설정 `suto/req`(장부 스위치 요청) | 웹 | sdb `get suto req`(run.py settings) |
| 설정 `suto/now`(스위치 현재값·`ig_next` 등) | sdb `setting suto now --no-history` | 웹 |
| 설정 `suto/order`(후보를 봇이 응모할 순서의 `ext_key` 배열, 앞이 먼저) | sdb `setting suto order --no-history`(run.py ledger) | 웹(후보 정렬·순번. 순서 규칙은 해석하지 않음) |
| 설정 `suto/state.*`(자동화 상태, 이력 안 남김) | sdb `state-set` | sdb `state`. 웹은 해석하지 않음 |
| 설정 `date/avail`(오너 가능 일정) | 웹 | sdb `get date avail`(데이트 봇 신청) |
| 설정 `line2/seen_upto`(여기까지 봤어요) | 웹 | 웹 |
| 설정 `travel/avg`(공개) | sdb `setting travel avg --public` | 웹 |
| 설정 `travel/base`(공개) | 이관 때 들어간 값. 지금 쓰는 코드 없음 | 웹 |
| `suto_item_history`·`suto_setting_history` | 트리거만(V58·V61). `history_skip_keys` 키는 안 남김(suto: `win.look`·`win.seen`·`led`) | 웹(항목 이력) |
| `suto_phone_notice`(서브폰 알림 기록, V64. 보드가 아님) | sdb `phone-put`·`phone-done`(suto-event phone.py. 넣기·상태만, 지우지 않음) | sdb `phone-todo`, 웹 `/suto/phone`(오너만, 조회만) |
| `suto_action`(응모 행동 기록, V65. 보드가 아님) | sdb `act-put`(suto-event run.py. 넣기만, 고치거나 지우지 않음) | sdb `act-has`, 웹 `/suto/actions`(이벤트별은 장부의 `platform`·`led.status`·`led.at`·`led.by`도 읽음)·장부 행의 "행동 기록"(오너만, 조회만) |
| `suto_action_type`(행동 타입 정의·상세에 넣을 수 있는 키, V65) | 마이그레이션, 늘릴 때는 한 줄 추가 | sdb `act-put`(검사), 웹 |

장부 상태 "폰 대기"는 서브폰 스위치(`suto/req`·`suto/now` 의 `phone_off`)가 꺼져 봇이 못 끝낸 건입니다. 오너 할 일에는 안 넣고, 스위치를 켜면 봇이 이어서 합니다. `phone_off` 는 연결이 끊기면 봇도 끄지만(이유는 `suto/now` 의 `phone_why`), 켜는 것은 오너만 합니다.

장부 상태 "확인 필요"는 화면이 `data.win.state` 로만 나눠 보여 줍니다(상태 값은 그대로): `당첨 확인 요청` → 보기 "당첨 확인", `의심` → "의심", 그 밖(`확인 필요` — 발표를 못 찾음) → "미발표". 보기 "미발표"에는 `응모완료` 중 `data.win.state` 가 없고 발표일(`data.result`, 없으면 마감+14일 추정)이 오늘(KST)보다 앞인 건도 나옵니다.

보기 "당첨 대기"는 `응모완료` 중 `data.win.state` 가 없거나 `DM 발표`(개별 연락 발표라 봇이 찾지 않는 건)인 것입니다. 발표일이 지난 건은 "미발표"에도 함께 나옵니다.

## 참고

- 웹 API 는 오너 항목 추가(`POST …/boards/{board}/items`, `is_manual`)·수정(`PATCH …/items/{id}`, `data || patch`)도 받습니다. 지금 화면은 이 두 API 를 쓰지 않습니다.
