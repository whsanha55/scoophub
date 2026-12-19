package com.scoophub.suto

import com.scoophub.TestcontainersConfiguration
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.context.annotation.Import
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.transaction.support.TransactionTemplate

/** V58__suto_boards.sql 계약: suto_writer 권한, 이력 트리거 2개, 공개 뷰, 이슈의 쓰기 패턴 */
@SpringBootTest
@Import(TestcontainersConfiguration::class)
class SutoSchemaTest @Autowired constructor(private val jdbcClient: JdbcClient, private val tx: TransactionTemplate) {
    private val fixtures = SutoTestFixtures(jdbcClient)

    @BeforeEach
    fun setUp() = fixtures.clean()

    /** 맥미니 스크립트처럼 suto_writer 로 접속한 세션(session_user = suto_writer)에서 실행한다 */
    private fun <T> asWriter(block: () -> T): T? = tx.execute {
        jdbcClient.sql("SET LOCAL SESSION AUTHORIZATION suto_writer").update()
        block()
    }

    private fun sqlAsWriter(sql: String): Int = requireNotNull(asWriter { jdbcClient.sql(sql).update() })

    @Test
    fun `보드 5개가 시드되고 응모 장부만 비공개다`() {
        val boards = jdbcClient.sql("SELECT board, is_public FROM suto_board ORDER BY sort").query().listOfRows()

        assertThat(boards.map { it["board"] }).containsExactly("suto", "date", "travel", "line2", "housing")
        assertThat(boards.filter { it["is_public"] == false }.map { it["board"] }).containsExactly("suto")
    }

    @Test
    fun `suto_writer 는 suto_ 표가 아닌 표를 읽거나 쓸 수 없다`() {
        assertThatThrownBy { asWriter { jdbcClient.sql("SELECT COUNT(*) FROM users").query().singleValue() } }
            .rootCause().hasMessageContaining("permission denied")
        assertThatThrownBy { sqlAsWriter("UPDATE crawl_config SET params = params") }
            .rootCause().hasMessageContaining("permission denied")
        assertThatThrownBy { sqlAsWriter("DELETE FROM crawl_config") }
            .rootCause().hasMessageContaining("permission denied")
    }

    @Test
    fun `suto_writer 는 suto_ 표 전부를 읽고 쓰고 지울 수 있고 공개 뷰를 읽을 수 있다`() {
        // given
        val id = fixtures.saveItem("line2", "a")

        // when
        sqlAsWriter("INSERT INTO suto_item_history (item_id, before, after, changed_by) VALUES ($id, '{}', '{}', 'x')")
        sqlAsWriter("INSERT INTO suto_setting_history (board, key, after, changed_by) VALUES ('line2', 'k', '1', 'x')")
        sqlAsWriter("INSERT INTO suto_board_error (board, message) VALUES ('line2', 'e')")
        sqlAsWriter("DELETE FROM suto_item_history WHERE item_id = $id")
        sqlAsWriter("DELETE FROM suto_item WHERE id = $id")
        val visible =
            asWriter { jdbcClient.sql("SELECT COUNT(*) FROM suto_item_public").query(Long::class.java).single() }

        // then
        assertThat(visible).isZero()
        assertThat(jdbcClient.sql("SELECT COUNT(*) FROM suto_item").query(Long::class.java).single()).isZero()
    }

    @Test
    fun `항목 UPDATE 는 바뀐 키만 before after 로 남기고 접속 롤을 기록한다`() {
        // given
        val id = fixtures.saveItem("line2", "a", title = "옛 제목", data = """{"place": "잠실", "fee": 0}""")

        // when
        sqlAsWriter(
            "UPDATE suto_item SET title = '새 제목', data = data || '{\"fee\": 5000, \"note\": \"x\"}' WHERE id = $id",
        )

        // then
        val history = fixtures.historyOf(id).single()
        assertThat(history["before"]).isEqualTo("""{"fee": 0, "note": null, "_title": "옛 제목"}""")
        assertThat(history["after"]).isEqualTo("""{"fee": 5000, "note": "x", "_title": "새 제목"}""")
        assertThat(history["changed_by"]).isEqualTo("suto_writer")
    }

    @Test
    fun `ext_key 를 옮기면 _ext_key 로 before after 가 남는다`() {
        // given — 2호선 대표 id 옮김
        val id = fixtures.saveItem("line2", "old-id")

        // when
        sqlAsWriter("UPDATE suto_item SET ext_key = 'new-id' WHERE id = $id")

        // then
        val history = fixtures.historyOf(id).single()
        assertThat(history["before"]).isEqualTo("""{"_ext_key": "old-id"}""")
        assertThat(history["after"]).isEqualTo("""{"_ext_key": "new-id"}""")
    }

    @Test
    fun `표시를 넣고 바꾸면 바뀐 칸만 _mark 안에 남기고 빈 메모·data 는 없음과 같게 본다`() {
        // given — 오너가 웹에서 봇이 해 줘(접속 롤 = 테스트 기본 롤)
        val id = fixtures.saveItem("suto", "100")
        jdbcClient.sql("INSERT INTO suto_item_mark (item_id, status, req_state) VALUES (:id, 'bot', '대기')")
            .param("id", id).update()

        // when — 자동화가 처리. 바뀌지 않는 UPDATE 는 남기지 않음
        sqlAsWriter(
            """
            UPDATE suto_item_mark SET req_state = '처리됨', req_result = 'ok', data = data || '{"from": "넘김"}'
             WHERE item_id = $id
            """,
        )
        sqlAsWriter("UPDATE suto_item_mark SET updated_at = NOW() WHERE item_id = $id")

        // then
        val history = fixtures.historyOf(id)
        assertThat(history).hasSize(2)
        assertThat(history[0]["before"]).isEqualTo("""{"_mark": {"status": null, "req_state": null}}""")
        assertThat(history[0]["after"]).isEqualTo("""{"_mark": {"status": "bot", "req_state": "대기"}}""")
        assertThat(history[0]["changed_by"]).isNotEqualTo("suto_writer")
        assertThat(history[1]["before"])
            .isEqualTo("""{"_mark": {"data": null, "req_state": "대기", "req_result": null}}""")
        assertThat(history[1]["after"])
            .isEqualTo("""{"_mark": {"data": {"from": "넘김"}, "req_state": "처리됨", "req_result": "ok"}}""")
        assertThat(history[1]["changed_by"]).isEqualTo("suto_writer")
    }

    @Test
    fun `history_skip_keys 만 바뀌면 이력을 남기지 않고 안쪽 키는 점 경로로 뺀다, 장부 led 도 뺀다`() {
        // given — 데이트 comp, 장부 win.seen 은 매일 바뀌는 값, 장부 led 는 자동화 원본
        val date = fixtures.saveItem("date", "d", data = """{"comp": 3.1}""")
        val ledger = fixtures.saveItem("suto", "1", data = """{"win": {"seen": "12-17", "result": null}}""")

        // when
        sqlAsWriter("UPDATE suto_item SET data = '{\"comp\": 4.2}' WHERE id = $date")
        sqlAsWriter("UPDATE suto_item SET data = jsonb_set(data, '{win,seen}', '\"12-18\"') WHERE id = $ledger")
        sqlAsWriter(
            "UPDATE suto_item SET data = jsonb_set(data, '{win}', '{\"seen\": \"12-19\", \"result\": \"당첨\"}') WHERE id = $ledger",
        )

        // 장부 원본(led)만 바뀌어도 이력 없음(V62)
        sqlAsWriter("UPDATE suto_item SET data = data || '{\"led\": {\"what\": \"댓글 남김\"}}' WHERE id = $ledger")

        // then
        assertThat(fixtures.historyOf(date)).isEmpty()
        val history = fixtures.historyOf(ledger).single()
        assertThat(history["before"]).isEqualTo("""{"win": {"result": null}}""")
        assertThat(history["after"]).isEqualTo("""{"win": {"result": "당첨"}}""")
    }

    @Test
    fun `설정 이력은 INSERT UPDATE DELETE 를 값 전체로 남기고 keep_history FALSE 는 건너뛴다`() {
        // when
        sqlAsWriter(
            "INSERT INTO suto_board_setting (board, key, value) VALUES ('travel', 'base', '{\"flight\": 300000}')",
        )
        sqlAsWriter(
            "UPDATE suto_board_setting SET value = '{\"flight\": 350000}' WHERE board = 'travel' AND key = 'base'",
        )
        sqlAsWriter("UPDATE suto_board_setting SET updated_at = NOW() WHERE board = 'travel' AND key = 'base'")
        sqlAsWriter("DELETE FROM suto_board_setting WHERE board = 'travel' AND key = 'base'")
        sqlAsWriter(
            "INSERT INTO suto_board_setting (board, key, value, keep_history) VALUES ('suto', 'state.ig_next', '1', FALSE)",
        )
        sqlAsWriter("UPDATE suto_board_setting SET value = '2' WHERE board = 'suto' AND key = 'state.ig_next'")

        // then
        val history = fixtures.settingHistoryOf("travel", "base")
        assertThat(history.map { it["before"] to it["after"] }).containsExactly(
            null to """{"flight": 300000}""",
            """{"flight": 300000}""" to """{"flight": 350000}""",
            """{"flight": 350000}""" to null,
        )
        assertThat(history.map { it["changed_by"] }.toSet()).containsExactly("suto_writer")
        assertThat(fixtures.settingHistoryOf("suto", "state.ig_next")).isEmpty()
    }

    @Test
    fun `공개 뷰는 공개·켜진 보드의 숨기지 않은 항목만 보인다`() {
        // given
        fixtures.saveItem("line2", "shown")
        fixtures.saveItem("suto", "ledger")
        fixtures.saveItem("date", "hidden-board")
        val removed = fixtures.saveItem("line2", "removed")
        jdbcClient.sql("UPDATE suto_item SET removed_at = NOW() WHERE id = :id").param("id", removed).update()
        jdbcClient.sql("UPDATE suto_board SET hidden = TRUE WHERE board = 'date'").update()

        // when
        val keys = jdbcClient.sql("SELECT ext_key FROM suto_item_public").query(String::class.java).list()

        // then
        assertThat(keys).containsExactly("shown")
    }

    @Test
    fun `이슈의 목록 교체 쓰기는 suto_writer 로 돌고 빠진 자동 항목만 숨긴다`() {
        // given
        val manual = fixtures.saveItem("line2", "mn-1")
        jdbcClient.sql("UPDATE suto_item SET is_manual = TRUE WHERE id = :id").param("id", manual).update()
        sqlAsWriter(
            replaceLine2(
                """[{"ext_key": "a", "title": "A", "data": {}}, {"ext_key": "b", "title": "B", "data": {}}]""",
            ),
        )

        // when
        sqlAsWriter(replaceLine2("""[{"ext_key": "a", "title": "A2", "data": {"x": 1}}]"""))

        // then
        val rows = jdbcClient.sql(
            "SELECT ext_key, title, removed_at IS NOT NULL AS removed FROM suto_item ORDER BY ext_key",
        )
            .query()
            .listOfRows()
        assertThat(rows.map { Triple(it["ext_key"], it["title"], it["removed"]) }).containsExactly(
            Triple("a", "A2", false),
            Triple("b", "B", true),
            Triple("mn-1", "mn-1", false),
        )
    }

    @Test
    fun `이슈의 키 병합과 처리 결과 쓰기는 suto_writer 로 돈다`() {
        // given
        val id = fixtures.saveItem("suto", "100", data = """{"status": "후보"}""")
        fixtures.saveMark(id, "did")
        jdbcClient.sql("UPDATE suto_item_mark SET req_state = '대기' WHERE item_id = :id").param("id", id).update()

        // when
        sqlAsWriter(
            """
            INSERT INTO suto_item AS i (board, ext_key, data) VALUES ('suto', '100', '{"status": "응모함"}'::jsonb)
            ON CONFLICT (board, ext_key) DO UPDATE
               SET data = i.data || EXCLUDED.data, updated_at = NOW()
             WHERE NOT i.data @> EXCLUDED.data
            """,
        )
        val processed = sqlAsWriter(
            """
            UPDATE suto_item_mark
               SET req_state = '처리됨', req_result = 'ok', processed_at = NOW(), updated_at = NOW()
             WHERE item_id = $id AND req_state = '대기' AND marked_at = (SELECT marked_at FROM suto_item_mark WHERE item_id = $id)
            """,
        )

        // then
        assertThat(processed).isEqualTo(1)
        assertThat(
            jdbcClient.sql(
                "SELECT data ->> 'status' FROM suto_item WHERE id = :id",
            ).param("id", id).query(String::class.java).single(),
        )
            .isEqualTo("응모함")
    }

    private fun replaceLine2(payload: String) = """
        WITH src AS (
          SELECT * FROM jsonb_to_recordset(${'$'}t9f3${'$'}$payload${'$'}t9f3${'$'}::jsonb)
            AS r (ext_key text, title text, url text, category text, area text,
                  start_date date, end_date date, data jsonb)
        ), up AS (
          INSERT INTO suto_item AS i (board, ext_key, title, url, category, area, start_date, end_date, data)
          SELECT 'line2', ext_key, title, url, category, area, start_date, end_date, data FROM src ORDER BY ext_key
          ON CONFLICT (board, ext_key) DO UPDATE
            SET title = EXCLUDED.title, url = EXCLUDED.url, category = EXCLUDED.category, area = EXCLUDED.area,
                start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date, data = EXCLUDED.data,
                removed_at = NULL, updated_at = NOW()
            WHERE (i.title, i.url, i.category, i.area, i.start_date, i.end_date, i.data, i.removed_at)
                  IS DISTINCT FROM
                  (EXCLUDED.title, EXCLUDED.url, EXCLUDED.category, EXCLUDED.area,
                   EXCLUDED.start_date, EXCLUDED.end_date, EXCLUDED.data, NULL::timestamptz)
        )
        UPDATE suto_item i SET removed_at = NOW(), updated_at = NOW()
        WHERE i.board = 'line2' AND i.removed_at IS NULL AND NOT i.is_manual
          AND NOT EXISTS (SELECT 1 FROM src WHERE src.ext_key = i.ext_key)
    """
}
