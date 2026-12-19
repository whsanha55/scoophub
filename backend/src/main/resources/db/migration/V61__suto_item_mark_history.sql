-- V61: 오너 표시(suto_item_mark) 변경도 항목 이력(suto_item_history)에 남긴다
--   장부 행을 펼쳐 "오너가 봇이 해 줘를 누름 → 자동화가 처리함" 을 항목 변경과 한 줄기로 보이게.
--   바뀐 표시 칸만 _mark 키 안에: before {"_mark": {"status": null}} after {"_mark": {"status": "bot", "req_state": "대기"}}
--   빈 메모('')·빈 data('{}')는 없음(null)과 같게 본다. marked_at·processed_at 은 changed_at 과 겹쳐 뺀다.
CREATE FUNCTION suto_item_mark_history_fn() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    o JSONB := '{}'; n JSONB; b JSONB; a JSONB;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        o := jsonb_strip_nulls(jsonb_build_object('status', OLD.status, 'memo', NULLIF(OLD.memo, ''),
                 'req_state', OLD.req_state, 'req_result', OLD.req_result, 'data', NULLIF(OLD.data, '{}'::jsonb)));
    END IF;
    n := jsonb_strip_nulls(jsonb_build_object('status', NEW.status, 'memo', NULLIF(NEW.memo, ''),
             'req_state', NEW.req_state, 'req_result', NEW.req_result, 'data', NULLIF(NEW.data, '{}'::jsonb)));
    SELECT jsonb_object_agg(k, o -> k), jsonb_object_agg(k, n -> k) INTO b, a
    FROM (SELECT jsonb_object_keys(o) UNION SELECT jsonb_object_keys(n)) t (k)
    WHERE o -> k IS DISTINCT FROM n -> k;
    IF b IS NOT NULL THEN
        INSERT INTO suto_item_history (item_id, before, after, changed_by)
        VALUES (NEW.item_id, jsonb_build_object('_mark', b), jsonb_build_object('_mark', a), session_user);
    END IF;
    RETURN NULL;
END
$$;
CREATE TRIGGER trg_suto_item_mark_history AFTER INSERT OR UPDATE ON suto_item_mark
    FOR EACH ROW EXECUTE FUNCTION suto_item_mark_history_fn();
