-- V51: 뉴스(Alpaca WebSocket → news_article → LLM 중요도 → Discord '📡 시장 뉴스') 기능 제거
-- (2026-12-09 담당자 결정: 헤르메스 크론이 국내/국제 뉴스를 직접 보내므로 중복이고 LLM 비용만 발생)
-- 코드는 같은 커밋에서 삭제. 과거 마이그레이션은 불변으로 둔다(V49 와 같은 방식).
-- notify_log 의 해당 라우트 행은 FK ON DELETE CASCADE 로 같이 사라진다(발송 이력 1,104건 중 뉴스 라우트 몇 건).
-- news_article 은 UI 페이지와 함께 제거되므로 테이블째 내린다(80,716행·126MB, 배포 전 덤프에 보존).

DELETE FROM crawl_schedule WHERE crawler = 'news';
DELETE FROM crawl_config WHERE crawler = 'news';
DELETE FROM notify_routes WHERE category IN ('news', 'alpaca');

UPDATE crawl_schedule
SET description = '90일 경과 crawl_logs·notify_log 정리 + VACUUM ANALYZE (매일 04:00)'
WHERE crawler = 'system' AND job_id = 'data_retention';

DROP TABLE IF EXISTS news_article;
