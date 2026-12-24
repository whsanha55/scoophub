package com.scoophub.toneforge.repository

import com.scoophub.toneforge.vo.ToneforgeCandidateRow
import com.scoophub.toneforge.vo.ToneforgeRoundRow
import com.scoophub.toneforge.vo.ToneforgeSituationRow
import com.scoophub.toneforge.vo.ToneforgeVersionRow
import org.springframework.jdbc.core.RowMapper
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Repository
import java.sql.Timestamp
import java.time.Instant

/** toneforge_ 표 접근. 버전·카드·후보를 만드는 것은 자동화(toneforge_writer)이고, 웹은 상황(v1 포함)과 답만 쓴다 */
@Repository
class ToneforgeQueryRepository(private val jdbcClient: JdbcClient) {

    fun findAllSituations(): List<ToneforgeSituationRow> =
        jdbcClient.sql("$SITUATION_SELECT ORDER BY s.id").query(situationMapper).list()

    fun findSituation(id: Long): ToneforgeSituationRow? = jdbcClient.sql("$SITUATION_SELECT WHERE s.id = :id")
        .param("id", id)
        .query(situationMapper)
        .optional()
        .orElse(null)

    fun insertSituation(name: String, description: String): Long = jdbcClient.sql(
        """
        INSERT INTO toneforge_situation (name, description)
        VALUES (:name, :description)
        RETURNING id
        """,
    ).param("name", name).param("description", description).query(Long::class.java).single()

    fun insertVersion(situationId: Long, versionNo: Int, body: String, changeNote: String): Int = jdbcClient.sql(
        """
        INSERT INTO toneforge_version (situation_id, version_no, body, change_note)
        VALUES (:situationId, :versionNo, :body, :changeNote)
        """,
    ).param("situationId", situationId)
        .param("versionNo", versionNo)
        .param("body", body)
        .param("changeNote", changeNote)
        .update()

    /** null 은 바꾸지 않음 */
    fun updateSituation(id: Long, name: String?, description: String?): Int = jdbcClient.sql(
        """
        UPDATE toneforge_situation
        SET name        = COALESCE(CAST(:name AS text), name),
            description = COALESCE(CAST(:description AS text), description)
        WHERE id = :id
        """,
    ).param("id", id).param("name", name).param("description", description).update()

    /** 최신 버전부터. 숫자는 체크한 카드만 센다 */
    fun findVersions(situationId: Long): List<ToneforgeVersionRow> = jdbcClient.sql(
        """
        SELECT v.id, v.version_no, v.body, v.change_note, v.created_at,
               COUNT(a.id) AS answered_count,
               COALESCE(SUM(a.picked), 0) AS picked_count,
               COUNT(a.custom_text) AS custom_count,
               COUNT(*) FILTER (WHERE a.picked = 0 AND a.custom_text IS NULL) AS rejected_count
        FROM toneforge_version v
        LEFT JOIN (
            SELECT r.id, r.version_id, r.custom_text, COUNT(c.id) FILTER (WHERE c.is_picked) AS picked
            FROM toneforge_round r
            LEFT JOIN toneforge_candidate c ON c.round_id = r.id
            WHERE r.answered_at IS NOT NULL
            GROUP BY r.id
        ) a ON a.version_id = v.id
        WHERE v.situation_id = :situationId
        GROUP BY v.id
        ORDER BY v.version_no DESC
        """,
    ).param("situationId", situationId).query { rs, _ ->
        ToneforgeVersionRow(
            id = rs.getLong("id"),
            versionNo = rs.getInt("version_no"),
            body = rs.getString("body"),
            changeNote = rs.getString("change_note"),
            createdAt = rs.getTimestamp("created_at").toInstant(),
            answeredCount = rs.getInt("answered_count"),
            pickedCount = rs.getInt("picked_count"),
            customCount = rs.getInt("custom_count"),
            rejectedCount = rs.getInt("rejected_count"),
        )
    }.list()

    /** 상황마다 지금 버전의 카드만. 체크한 카드가 체크한 순서로 먼저, 그다음 남은 카드가 만든 순서로 */
    fun findCurrentRounds(situationId: Long?): List<ToneforgeRoundRow> = jdbcClient.sql(
        """
        $ROUND_SELECT
        WHERE v.version_no = $CURRENT_VERSION_NO
            AND (CAST(:situationId AS bigint) IS NULL OR s.id = :situationId)
        ORDER BY r.answered_at NULLS LAST, r.id
        """,
    ).param("situationId", situationId).query(roundMapper).list()

    fun findRound(id: Long): ToneforgeRoundRow? =
        jdbcClient.sql("$ROUND_SELECT WHERE r.id = :id").param("id", id).query(roundMapper).optional().orElse(null)

    fun findCandidates(roundIds: List<Long>): List<ToneforgeCandidateRow> = jdbcClient.sql(
        """
        SELECT id, round_id, position, text, is_picked
        FROM toneforge_candidate
        WHERE round_id = ANY(:roundIds)
        ORDER BY round_id, position
        """,
    ).param("roundIds", roundIds.toTypedArray()).query { rs, _ ->
        ToneforgeCandidateRow(
            id = rs.getLong("id"),
            roundId = rs.getLong("round_id"),
            position = rs.getInt("position"),
            text = rs.getString("text"),
            isPicked = rs.getBoolean("is_picked"),
        )
    }.list()

    fun updateAnswer(roundId: Long, customText: String?, memo: String, answeredAt: Instant): Int = jdbcClient.sql(
        """
        UPDATE toneforge_round
        SET custom_text = :customText,
            memo        = :memo,
            answered_at = :answeredAt
        WHERE id = :id
        """,
    ).param("id", roundId)
        .param("customText", customText)
        .param("memo", memo)
        .param("answeredAt", Timestamp.from(answeredAt))
        .update()

    /** 카드의 후보 중 pickedIds 만 고른 것으로, 나머지는 고르지 않은 것으로 */
    fun updatePicks(roundId: Long, pickedIds: List<Long>): Int = jdbcClient.sql(
        "UPDATE toneforge_candidate SET is_picked = (id = ANY(:pickedIds)) WHERE round_id = :roundId",
    ).param("roundId", roundId).param("pickedIds", pickedIds.toTypedArray()).update()

    private val situationMapper = RowMapper { rs, _ ->
        ToneforgeSituationRow(
            id = rs.getLong("id"),
            name = rs.getString("name"),
            description = rs.getString("description"),
            versionNo = rs.getInt("version_no"),
            remainingCount = rs.getInt("remaining_count"),
            answeredCount = rs.getInt("answered_count"),
        )
    }

    private val roundMapper = RowMapper { rs, _ ->
        ToneforgeRoundRow(
            id = rs.getLong("id"),
            situationId = rs.getLong("situation_id"),
            situationName = rs.getString("situation_name"),
            versionNo = rs.getInt("version_no"),
            prompt = rs.getString("prompt"),
            customText = rs.getString("custom_text"),
            memo = rs.getString("memo"),
            answeredAt = rs.getTimestamp("answered_at")?.toInstant(),
        )
    }

    companion object {
        private const val CURRENT_VERSION_NO =
            "(SELECT MAX(m.version_no) FROM toneforge_version m WHERE m.situation_id = s.id)"

        private const val SITUATION_SELECT = """
            SELECT s.id, s.name, s.description, $CURRENT_VERSION_NO AS version_no,
                   (
                       SELECT COUNT(*)
                       FROM toneforge_round r
                       JOIN toneforge_version v ON v.id = r.version_id
                       WHERE v.situation_id = s.id
                           AND v.version_no = $CURRENT_VERSION_NO
                           AND r.answered_at IS NULL
                   ) AS remaining_count,
                   (
                       SELECT COUNT(r.answered_at)
                       FROM toneforge_round r
                       JOIN toneforge_version v ON v.id = r.version_id
                       WHERE v.situation_id = s.id
                   ) AS answered_count
            FROM toneforge_situation s
        """

        private const val ROUND_SELECT = """
            SELECT r.id, s.id AS situation_id, s.name AS situation_name, v.version_no,
                   r.prompt, r.custom_text, r.memo, r.answered_at
            FROM toneforge_round r
            JOIN toneforge_version v ON v.id = r.version_id
            JOIN toneforge_situation s ON s.id = v.situation_id
        """
    }
}
