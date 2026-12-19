-- V62: 응모 장부 원본(data.led)은 항목 이력에 남기지 않는다(win.look·win.seen 과 같은 방식)
--   led 는 자동화(suto-event) 전용 키 — 응모할 때마다 쓰고 회차 끝에 겉 칸(what·task 등)으로 옮겨 겉 칸 이력에 이미 남는다.
--   경계·키 표: docs/suto-contract.md. 이미 쌓인 led 이력 행은 화면(history.ts)이 접는다.
UPDATE suto_board
SET history_skip_keys = array_append(history_skip_keys, 'led')
WHERE board = 'suto'
    AND NOT 'led' = ANY (history_skip_keys);
