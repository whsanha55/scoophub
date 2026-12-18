-- V59: 공개 뷰에서 오너 성격 data 키를 뺀다 (#416 후속)
--   date.cal  = 선착순 캘린더 등록 기록(오너 캘린더)
--   housing.ok = 오너 알림 기준에 맞음
--   오너 조회는 suto_item 을 직접 읽어 그대로 남는다. 다른 보드에는 이 키가 없다.
CREATE OR REPLACE VIEW suto_item_public AS
SELECT i.id, i.board, i.ext_key, i.title, i.url, i.category, i.area,
       i.start_date, i.end_date, i.first_seen_at, i.data - 'cal' - 'ok' AS data
FROM suto_item i
JOIN suto_board b ON b.board = i.board AND b.is_public AND NOT b.hidden
WHERE i.removed_at IS NULL;
