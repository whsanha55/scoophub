-- V49: 미사용 기술 트렌드 크롤러 6종과 아침 브리핑 제거 (2026-11-30 담당자 결정)
-- Hermes 크론(HN 데일리·GH 트렌딩 주간·뉴스)이 대체하고 알림 라우트도 없어 LLM enrich 비용만 발생하던 크롤러.
-- 크롤러·브리핑 코드는 같은 커밋에서 삭제. 과거 마이그레이션은 불변으로 둔다(V26 reddit 정리와 같은 방식).
-- stock_sync·hotdeal_zod 행은 비활성이지만 StockSyncJob·ZodCrawler 빈이 기동 등록에 필요하므로 남긴다.

DELETE FROM crawl_schedule WHERE job_id IN (
    'hacker_news_crawler', 'github_trending_crawler', 'arxiv_crawler', 'youtube_trending_crawler',
    'devto_hashnode_crawler', 'tech_newsletter_crawler', 'morning_briefing'
);

DELETE FROM crawl_config WHERE crawler IN (
    'hacker_news', 'github_trending', 'arxiv', 'youtube_trending',
    'devto_hashnode', 'tech_newsletter', 'morning_briefing'
);

DELETE FROM notify_routes WHERE category IN (
    'community', 'feed', 'hacker_news', 'github_trending', 'devto_hashnode',
    'tech_newsletter', 'arxiv', 'youtube_trending', 'morning_briefing'
);

-- community/feed crawl_data 는 제거된 크롤러의 것만 있다. crawl_logs 는 운영 이력이라 data_retention 잡에 맡긴다.
DELETE FROM crawl_data WHERE category IN ('community', 'feed');
