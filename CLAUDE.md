<!-- convention:start -->
## Convention

코드를 작성하거나 리뷰하기 전에 `docs/convention/`에서 관련 문서와 `LOCAL.md`를 읽고 따른다. `LOCAL.md`가 우선한다.
`docs/convention/`의 파일은 `LOCAL.md`를 제외하고 직접 수정하지 않는다. 갱신은 `/convention-sync`로만 한다.
컨벤션 자체를 바꿔야 하면 `/convention-sync propose`로 원본 저장소에 PR을 올린다.
<!-- convention:end -->

## suto 보드 경계

scoophub = 이벤트 보드 조회 + 오너가 직접 하는 입력(판정·표시·메모·요청·설정)과 `suto_` 표 구조. suto-event = 수집·응모·판정·알림 자동화로, 오너 지시를 읽어 실행하고 결과를 `scripts/sdb.py` 로만 기록한다.
scoophub 는 슈투·디스코드를 부르지 않고 봇 전용 키(`data.led`, 설정 `suto/state.*`)를 해석하지 않는다. 화면·API·표 구조 이슈는 여기, 수집·응모·판정·알림은 suto-event.
키마다 누가 쓰는지는 `docs/suto-contract.md` 한 곳에만 둔다.

## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues (whsanha55/scoophub) via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Uses the default five labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one root `CONTEXT.md` plus `docs/adr/`. See `docs/agents/domain.md`.
