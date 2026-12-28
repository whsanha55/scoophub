package com.scoophub.suto.repository

import com.scoophub.suto.vo.SutoPhoneNoticeRow
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Repository

/** 서브폰 알림 기록(suto_phone_notice) 조회. 쓰는 쪽은 suto-event 뿐이다 */
@Repository
class SutoPhoneQueryRepository(private val jdbcClient: JdbcClient) {

    /** 받은 시각 최신부터. beforeId 는 앞 쪽의 마지막 알림(그보다 앞선 것만), q 는 앱·보낸 사람·방·본문에서 대소문자 없이 찾는다 */
    fun findNotices(state: String?, q: String?, beforeId: Long?, limit: Int): List<SutoPhoneNoticeRow> {
        val sql = StringBuilder(
            "SELECT n.id, n.app, n.sender, n.room, n.body, n.received_at, n.state, n.reason FROM suto_phone_notice n WHERE TRUE",
        )
        if (state != null) sql.append(" AND n.state = :state")
        if (q != null) {
            sql.append(" AND POSITION(LOWER(:q) IN LOWER(CONCAT_WS(' ', n.app, n.sender, n.room, n.body))) > 0")
        }
        if (beforeId != null) {
            sql.append(
                " AND (n.received_at, n.id) < (SELECT b.received_at, b.id FROM suto_phone_notice b WHERE b.id = :beforeId)",
            )
        }
        sql.append(" ORDER BY n.received_at DESC, n.id DESC LIMIT :limit")

        var spec = jdbcClient.sql(sql.toString()).param("limit", limit)
        if (state != null) spec = spec.param("state", state)
        if (q != null) spec = spec.param("q", q)
        if (beforeId != null) spec = spec.param("beforeId", beforeId)
        return spec.query { rs, _ ->
            SutoPhoneNoticeRow(
                id = rs.getLong("id"),
                app = rs.getString("app"),
                sender = rs.getString("sender"),
                room = rs.getString("room"),
                body = rs.getString("body"),
                receivedAt = rs.getTimestamp("received_at").toInstant(),
                state = rs.getString("state"),
                reason = rs.getString("reason"),
            )
        }.list()
    }
}
