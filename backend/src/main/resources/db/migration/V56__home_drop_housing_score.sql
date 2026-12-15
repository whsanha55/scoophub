-- V56: 사는곳 비교 v1.1 (#381) — 주거 비용·평점을 뺀다. 후보지는 위치만 남고, 노트에서 평점 가중치·예산·전월세 전환율을 지운다.
-- 지운 값의 계산 규칙은 V54 와 그 커밋 기록에 있다.
ALTER TABLE home_note
    DROP COLUMN weight_time,
    DROP COLUMN weight_cost,
    DROP COLUMN weight_home,
    DROP COLUMN budget_monthly_wan;

UPDATE home_note SET settings = settings - 'conversion_rate' WHERE settings ? 'conversion_rate';

ALTER TABLE home_candidate
    DROP COLUMN kind,
    DROP COLUMN deposit_wan,
    DROP COLUMN rent_wan,
    DROP COLUMN fee_wan,
    DROP COLUMN home_score;
