-- 보드 탭 순서: 응모 장부 → 데이트 달력 → 여행 특가 → 2호선 나들이 → 청약 달력
UPDATE suto_board SET sort = CASE board
    WHEN 'suto' THEN 0 WHEN 'date' THEN 1 WHEN 'travel' THEN 2 WHEN 'line2' THEN 3 WHEN 'housing' THEN 4 END;
