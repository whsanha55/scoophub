package com.scoophub.suto.repository

import com.scoophub.suto.vo.SutoActionCountRow
import com.scoophub.suto.vo.SutoActionEventRow
import com.scoophub.suto.vo.SutoActionPlatformRow
import com.scoophub.suto.vo.SutoActionQuery
import com.scoophub.suto.vo.SutoActionRow
import com.scoophub.suto.vo.SutoActionTypeRow
import org.springframework.jdbc.core.RowMapper
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Repository
import java.sql.Date
import java.sql.Timestamp
import java.time.Instant
import java.time.LocalDate

/** 응모 행동 기록(suto_action) 조회. 쓰는 쪽은 suto-event 뿐이다 */
@Repository
class SutoActionQueryRepository(private val jdbcClient: JdbcClient) {

    /** 행동한 시각 최신부터. beforeId 는 앞 쪽의 마지막 행동(그보다 앞선 것만) */
    fun findActions(query: SutoActionQuery, limit: Int): List<SutoActionRow> {
        val conditions = mutableListOf<String>()
        val params = mutableMapOf<String, Any>("limit" to limit)
        fun filter(name: String, value: Any?, condition: String) {
            if (value == null) return
            conditions += condition
            params[name] = value
        }
        filter("itemId", query.itemId, "a.item_id = :itemId")
        filter("platform", query.platform, "a.platform = :platform")
        filter("action", query.action, "a.action = :action")
        filter("result", query.result, "a.result = :result")
        filter("since", query.since?.let(Timestamp::from), "a.acted_at >= :since")
        filter("until", query.until?.let(Timestamp::from), "a.acted_at < :until")
        filter(
            "beforeId",
            query.beforeId,
            "(a.acted_at, a.id) < (SELECT b.acted_at, b.id FROM suto_action b WHERE b.id = :beforeId)",
        )
        val where = if (conditions.isEmpty()) "" else conditions.joinToString(" AND ", "WHERE ")
        return jdbcClient.sql(
            """
            SELECT a.id, a.item_id, i.title AS item_title, a.acted_at, a.platform, a.action, a.result, a.source,
                   a.detail::text AS detail
            FROM suto_action a
            LEFT JOIN suto_item i ON i.id = a.item_id
            $where
            ORDER BY a.acted_at DESC, a.id DESC
            LIMIT :limit
            """,
        ).params(params).query(actionMapper).list()
    }

    /** 이 항목들에서 한 행동 전부, 한 순서대로 */
    fun findActionsOf(itemIds: List<Long>): List<SutoActionRow> = if (itemIds.isEmpty()) {
        emptyList()
    } else {
        jdbcClient.sql(
            """
            SELECT a.id, a.item_id, i.title AS item_title, a.acted_at, a.platform, a.action, a.result, a.source,
                   a.detail::text AS detail
            FROM suto_action a
            JOIN suto_item i ON i.id = a.item_id
            WHERE a.item_id IN (:itemIds)
            ORDER BY a.acted_at, a.id
            """,
        ).param("itemIds", itemIds).query(actionMapper).list()
    }

    /** 응모한 이벤트, 최신부터. 날짜별 건수가 맞게 날짜 단위로 자른다: before 앞의 최근 days 일치(응모한 날만 셈) */
    fun findEvents(
        platform: String?,
        from: LocalDate,
        to: LocalDate,
        before: LocalDate,
        days: Int,
    ): List<SutoActionEventRow> = jdbcClient.sql(
        """
        $EVENT_CTE
        SELECT r.*
        FROM (
            SELECT e.*, DENSE_RANK() OVER (ORDER BY e.day DESC) AS day_rank
            FROM event e
            WHERE e.day BETWEEN :from AND :to
                AND e.day < :before
                AND (CAST(:platform AS text) IS NULL OR e.platform = :platform)
        ) r
        WHERE r.day_rank <= :days
        ORDER BY r.at DESC, r.id DESC
        """,
    ).param("platform", platform)
        .param("from", Date.valueOf(from))
        .param("to", Date.valueOf(to))
        .param("before", Date.valueOf(before))
        .param("days", days)
        .query { rs, _ ->
            SutoActionEventRow(
                itemId = rs.getLong("id"),
                itemTitle = rs.getString("title"),
                day = rs.getDate("day").toLocalDate(),
                at = rs.getTimestamp("at").toInstant(),
                completed = rs.getBoolean("completed"),
                platform = rs.getString("platform"),
                appliedBy = rs.getString("applied_by"),
            )
        }.list()

    /** 장부의 플랫폼별 응모완료 건수, 많은 것부터 */
    fun countEventPlatforms(from: LocalDate, to: LocalDate): List<SutoActionPlatformRow> = jdbcClient.sql(
        """
        $EVENT_CTE
        SELECT e.platform, COUNT(*) AS count
        FROM event e
        WHERE e.completed AND e.day BETWEEN :from AND :to
        GROUP BY e.platform
        ORDER BY count DESC, e.platform
        """,
    ).param("from", Date.valueOf(from)).param("to", Date.valueOf(to)).query { rs, _ ->
        SutoActionPlatformRow(rs.getString("platform"), rs.getInt("count"))
    }.list()

    fun findTypes(): List<SutoActionTypeRow> = jdbcClient.sql(
        "SELECT t.action, t.title, t.description FROM suto_action_type t ORDER BY t.sort, t.action",
    ).query { rs, _ ->
        SutoActionTypeRow(rs.getString("action"), rs.getString("title"), rs.getString("description"))
    }.list()

    fun findPlatforms(): List<String> = jdbcClient.sql(
        "SELECT DISTINCT a.platform FROM suto_action a ORDER BY a.platform",
    ).query { rs, _ -> rs.getString("platform") }.list()

    /** 플랫폼·타입·결과별 행동 건수. since 이상 until 미만, 없으면 그쪽은 제한 없음 */
    fun countActions(since: Instant?, until: Instant?): List<SutoActionCountRow> = jdbcClient.sql(
        """
        SELECT a.platform, a.action, a.result, COUNT(*) AS count
        FROM suto_action a
        WHERE (CAST(:since AS timestamptz) IS NULL OR a.acted_at >= :since)
            AND (CAST(:until AS timestamptz) IS NULL OR a.acted_at < :until)
        GROUP BY a.platform, a.action, a.result
        ORDER BY a.platform, a.action, a.result
        """,
    ).param("since", since?.let(Timestamp::from)).param("until", until?.let(Timestamp::from)).query { rs, _ ->
        SutoActionCountRow(rs.getString("platform"), rs.getString("action"), rs.getString("result"), rs.getInt("count"))
    }.list()

    private val actionMapper = RowMapper { rs, _ ->
        SutoActionRow(
            id = rs.getLong("id"),
            itemId = rs.getLong("item_id").takeUnless { rs.wasNull() },
            itemTitle = rs.getString("item_title"),
            actedAt = rs.getTimestamp("acted_at").toInstant(),
            platform = rs.getString("platform"),
            action = rs.getString("action"),
            result = rs.getString("result"),
            source = rs.getString("source"),
            detail = rs.getString("detail"),
        )
    }

    companion object {
        // 응모한 이벤트 = 행동 기록이 있는 장부 항목 + 응모완료인데 기록이 없는 항목(기록을 시작한 V65 전에 응모한 것 포함).
        // led.at 은 run.py 가 쓰는 한국 시각 글('YYYY-MM-DD HH:MM')이라, 모양이 다르면 완료 시각이 없는 것으로 본다
        private const val EVENT_CTE = """
            WITH acted AS (
                SELECT a.item_id, MAX(a.acted_at) AS last_at FROM suto_action a GROUP BY a.item_id
            ),
            done AS (
                SELECT i.id, i.title, COALESCE(NULLIF(i.data ->> 'platform', ''), '기타') AS platform,
                       i.data -> 'led' ->> 'by' AS applied_by, i.data -> 'led' ->> 'status' = '응모완료' AS completed,
                       CASE WHEN i.data -> 'led' ->> 'status' = '응모완료'
                                 AND i.data -> 'led' ->> 'at' ~ '^20[0-9]{2}-[01][0-9]-[0-3][0-9] [0-2][0-9]:[0-5][0-9]$'
                            THEN (i.data -> 'led' ->> 'at')::timestamp AT TIME ZONE 'Asia/Seoul' END AS done_at,
                       acted.last_at
                FROM suto_item i
                LEFT JOIN acted ON acted.item_id = i.id
                WHERE i.board = 'suto'
            ),
            event AS (
                SELECT d.id, d.title, d.platform, d.applied_by, COALESCE(d.completed, FALSE) AS completed,
                       COALESCE(d.done_at, d.last_at) AS at,
                       (COALESCE(d.done_at, d.last_at) AT TIME ZONE 'Asia/Seoul')::date AS day
                FROM done d
                WHERE COALESCE(d.done_at, d.last_at) IS NOT NULL
            )
        """
    }
}
