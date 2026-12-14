package com.scoophub.home.repository

import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Repository

/** 노트 목록용 집계 — 노트별 목적지·후보지 수를 한 번씩에 센다 (노트마다 세지 않는다) */
@Repository
class HomeNoteQueryRepository(private val jdbcClient: JdbcClient) {

    fun countDestinationsByNoteId(noteIds: Collection<Long>): Map<Long, Int> {
        if (noteIds.isEmpty()) {
            return emptyMap()
        }
        return jdbcClient.sql(
            """
            SELECT note_id, COUNT(*) AS count
            FROM home_destination
            WHERE note_id IN (:noteIds)
            GROUP BY note_id
            """,
        )
            .param("noteIds", noteIds)
            .query { rs, _ -> rs.getLong("note_id") to rs.getInt("count") }
            .list()
            .toMap()
    }

    fun countCandidatesByNoteId(noteIds: Collection<Long>): Map<Long, Int> {
        if (noteIds.isEmpty()) {
            return emptyMap()
        }
        return jdbcClient.sql(
            """
            SELECT note_id, COUNT(*) AS count
            FROM home_candidate
            WHERE note_id IN (:noteIds)
            GROUP BY note_id
            """,
        )
            .param("noteIds", noteIds)
            .query { rs, _ -> rs.getLong("note_id") to rs.getInt("count") }
            .list()
            .toMap()
    }
}
