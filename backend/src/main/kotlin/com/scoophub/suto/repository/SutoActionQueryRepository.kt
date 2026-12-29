package com.scoophub.suto.repository

import com.scoophub.suto.vo.SutoActionCountRow
import com.scoophub.suto.vo.SutoActionQuery
import com.scoophub.suto.vo.SutoActionRow
import com.scoophub.suto.vo.SutoActionTypeRow
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Repository
import java.sql.Timestamp
import java.time.Instant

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
        ).params(params).query { rs, _ ->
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
        }.list()
    }

    fun findTypes(): List<SutoActionTypeRow> = jdbcClient.sql(
        "SELECT t.action, t.title, t.description FROM suto_action_type t ORDER BY t.sort, t.action",
    ).query { rs, _ ->
        SutoActionTypeRow(rs.getString("action"), rs.getString("title"), rs.getString("description"))
    }.list()

    fun findPlatforms(): List<String> = jdbcClient.sql(
        "SELECT DISTINCT a.platform FROM suto_action a ORDER BY a.platform",
    ).query { rs, _ -> rs.getString("platform") }.list()

    fun countSince(since: Instant): List<SutoActionCountRow> = jdbcClient.sql(
        """
        SELECT a.platform, a.action, a.result, COUNT(*) AS count
        FROM suto_action a
        WHERE a.acted_at >= :since
        GROUP BY a.platform, a.action, a.result
        ORDER BY a.platform, a.action, a.result
        """,
    ).param("since", Timestamp.from(since)).query { rs, _ ->
        SutoActionCountRow(rs.getString("platform"), rs.getString("action"), rs.getString("result"), rs.getInt("count"))
    }.list()
}
