package com.scoophub.toneforge

import org.springframework.jdbc.core.simple.JdbcClient

/** toneforge_ 표를 V63 직후 상태(상황 2개와 v1)로 되돌리고 버전·카드를 넣는다 */
class ToneforgeTestFixtures(private val jdbcClient: JdbcClient) {

    fun clean() {
        listOf(
            "DELETE FROM toneforge_candidate",
            "DELETE FROM toneforge_round",
            "DELETE FROM toneforge_version WHERE version_no > 1",
            "DELETE FROM toneforge_version WHERE situation_id NOT IN ($SEEDED)",
            "DELETE FROM toneforge_situation WHERE id NOT IN ($SEEDED)",
        ).forEach { jdbcClient.sql(it).update() }
    }

    fun situationId(name: String = "이벤트 댓글"): Long =
        jdbcClient.sql("SELECT id FROM toneforge_situation WHERE name = :name").param("name", name)
            .query(Long::class.java).single()

    fun saveVersion(situationId: Long, versionNo: Int): Long = jdbcClient.sql(
        """
        INSERT INTO toneforge_version (situation_id, version_no, body, change_note)
        VALUES (:situationId, :versionNo, '본문', '이유')
        RETURNING id
        """,
    ).param("situationId", situationId).param("versionNo", versionNo).query(Long::class.java).single()

    /** 상황의 지금 버전으로 카드 한 장과 후보 5개를 넣는다 */
    fun saveRound(situationId: Long, prompt: String = "글감"): Long {
        val roundId = jdbcClient.sql(
            """
            INSERT INTO toneforge_round (version_id, prompt)
            SELECT id, :prompt
            FROM toneforge_version
            WHERE situation_id = :situationId
            ORDER BY version_no DESC
            LIMIT 1
            RETURNING id
            """,
        ).param("situationId", situationId).param("prompt", prompt).query(Long::class.java).single()
        jdbcClient.sql(
            """
            INSERT INTO toneforge_candidate (round_id, position, text)
            SELECT :roundId, n, '후보 ' || n
            FROM generate_series(1, 5) n
            """,
        ).param("roundId", roundId).update()
        return roundId
    }

    /** 번호순 후보 id */
    fun candidateIds(roundId: Long): List<Long> =
        jdbcClient.sql("SELECT id FROM toneforge_candidate WHERE round_id = :id ORDER BY position")
            .param("id", roundId).query { rs, _ -> rs.getLong(1) }.list()

    fun pickedPositions(roundId: Long): List<Int> =
        jdbcClient.sql("SELECT position FROM toneforge_candidate WHERE round_id = :id AND is_picked ORDER BY position")
            .param("id", roundId).query { rs, _ -> rs.getInt(1) }.list()

    companion object {
        private const val SEEDED = "SELECT id FROM toneforge_situation WHERE name IN ('이벤트 댓글', '일상 대화')"
    }
}
