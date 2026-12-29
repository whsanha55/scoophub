package com.scoophub.suto

import org.springframework.jdbc.core.simple.JdbcClient
import java.sql.Timestamp
import java.time.Instant
import java.time.LocalDate

/** suto_ 표 초기화와 항목 넣기. 시드한 보드 5개는 V58 값으로 되돌린다 */
class SutoTestFixtures(private val jdbcClient: JdbcClient) {

    fun clean() {
        listOf(
            "suto_action",
            "suto_item_history",
            "suto_setting_history",
            "suto_item_mark",
            "suto_item",
            "suto_board_error",
            "suto_board_setting",
            "suto_phone_notice",
        ).forEach { jdbcClient.sql("DELETE FROM $it").update() }
        jdbcClient.sql(
            "UPDATE suto_board SET hidden = FALSE, updated_at = NULL, is_public = (board <> 'suto')",
        ).update()
    }

    fun saveItem(
        board: String,
        extKey: String,
        title: String = extKey,
        category: String? = null,
        startDate: LocalDate? = null,
        endDate: LocalDate? = null,
        data: String = "{}",
    ): Long = jdbcClient.sql(
        """
        INSERT INTO suto_item (board, ext_key, title, category, start_date, end_date, data)
        VALUES (:board, :extKey, :title, :category, :startDate, :endDate, CAST(:data AS jsonb))
        RETURNING id
        """,
    ).param("board", board)
        .param("extKey", extKey)
        .param("title", title)
        .param("category", category)
        .param("startDate", startDate?.let(java.sql.Date::valueOf))
        .param("endDate", endDate?.let(java.sql.Date::valueOf))
        .param("data", data)
        .query(Long::class.java)
        .single()

    fun saveMark(itemId: Long, status: String) {
        jdbcClient.sql("INSERT INTO suto_item_mark (item_id, status) VALUES (:id, :status)")
            .param("id", itemId)
            .param("status", status)
            .update()
    }

    fun saveSetting(board: String, key: String, value: String, isPublic: Boolean) {
        jdbcClient.sql(
            "INSERT INTO suto_board_setting (board, key, value, is_public) VALUES (:board, :key, CAST(:value AS jsonb), :isPublic)",
        ).param("board", board).param("key", key).param("value", value).param("isPublic", isPublic).update()
    }

    fun savePhoneNotice(key: String, app: String, body: String, receivedAt: String, state: String = "대기"): Long =
        jdbcClient.sql(
            """
            INSERT INTO suto_phone_notice (notice_key, app, sender, body, received_at, state)
            VALUES (:key, :app, '보낸이', :body, CAST(:receivedAt AS timestamptz), :state)
            RETURNING id
            """,
        ).param("key", key)
            .param("app", app)
            .param("body", body)
            .param("receivedAt", receivedAt)
            .param("state", state)
            .query(Long::class.java)
            .single()

    fun saveAction(
        action: String,
        actedAt: Instant,
        itemId: Long? = null,
        platform: String = "instagram",
        result: String = "ok",
        detail: String = "{}",
    ): Long = jdbcClient.sql(
        """
        INSERT INTO suto_action (item_id, acted_at, platform, action, result, source, detail)
        VALUES (:itemId, :actedAt, :platform, :action, :result, 'script', CAST(:detail AS jsonb))
        RETURNING id
        """,
    ).param("itemId", itemId)
        .param("actedAt", Timestamp.from(actedAt))
        .param("platform", platform)
        .param("action", action)
        .param("result", result)
        .param("detail", detail)
        .query(Long::class.java)
        .single()

    fun historyOf(itemId: Long): List<Map<String, Any?>> = jdbcClient.sql(
        "SELECT before::text AS before, after::text AS after, changed_by FROM suto_item_history WHERE item_id = :id ORDER BY id",
    ).param("id", itemId).query().listOfRows()

    fun settingHistoryOf(board: String, key: String): List<Map<String, Any?>> = jdbcClient.sql(
        """
        SELECT before::text AS before, after::text AS after, changed_by
        FROM suto_setting_history
        WHERE board = :board AND key = :key
        ORDER BY id
        """,
    ).param("board", board).param("key", key).query().listOfRows()
}
