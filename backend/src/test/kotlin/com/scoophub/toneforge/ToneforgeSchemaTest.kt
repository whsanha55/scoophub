package com.scoophub.toneforge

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

/** V63__toneforge.sql 계약: 시작 상황과 v1, toneforge_writer 는 버전·카드·후보를 추가만 한다 */
@SpringBootTest
@Import(TestcontainersConfiguration::class)
class ToneforgeSchemaTest @Autowired constructor(
    private val jdbcClient: JdbcClient,
    private val tx: TransactionTemplate,
) {
    private val fixtures = ToneforgeTestFixtures(jdbcClient)

    @BeforeEach
    fun setUp() = fixtures.clean()

    /** 자동화처럼 toneforge_writer 로 접속한 세션에서 실행한다 */
    private fun <T> asWriter(block: () -> T): T = requireNotNull(
        tx.execute {
            jdbcClient.sql("SET LOCAL SESSION AUTHORIZATION toneforge_writer").update()
            block()
        },
    )

    private fun assertDenied(sql: String) {
        assertThatThrownBy { asWriter { jdbcClient.sql(sql).update() } }
            .describedAs(sql)
            .rootCause().hasMessageContaining("permission denied")
    }

    @Test
    fun `상황 2개와 v1 로 시작한다`() {
        val rows = jdbcClient.sql(
            """
            SELECT s.name, v.version_no
            FROM toneforge_situation s
            JOIN toneforge_version v ON v.situation_id = s.id
            ORDER BY s.id
            """,
        ).query().listOfRows()

        assertThat(rows.map { it["name"] to it["version_no"] }).containsExactly("이벤트 댓글" to 1, "일상 대화" to 1)
    }

    @Test
    fun `toneforge_writer 는 버전·카드·후보를 추가하고 읽을 수 있다`() {
        // given
        val situationId = fixtures.situationId()

        // when
        val roundId = asWriter {
            fixtures.saveVersion(situationId, 2)
            fixtures.saveRound(situationId)
        }

        // then
        val candidates = asWriter { fixtures.candidateIds(roundId) }
        assertThat(candidates).hasSize(5)
        assertThat(fixtures.pickedPositions(roundId)).isEmpty()
    }

    @Test
    fun `toneforge_writer 는 후보를 고르거나 답을 쓸 수 없다`() {
        // given
        val roundId = fixtures.saveRound(fixtures.situationId())

        // when / then
        assertDenied("UPDATE toneforge_candidate SET is_picked = TRUE WHERE round_id = $roundId")
        assertDenied("UPDATE toneforge_round SET custom_text = 'x' WHERE id = $roundId")
        assertDenied("UPDATE toneforge_round SET memo = 'x', answered_at = NOW() WHERE id = $roundId")
        assertDenied(
            "INSERT INTO toneforge_round (version_id, prompt, custom_text) SELECT version_id, 'p', 'x' FROM toneforge_round",
        )
        assertDenied(
            "INSERT INTO toneforge_candidate (round_id, position, text, is_picked) VALUES ($roundId, 1, 'x', TRUE)",
        )
    }

    @Test
    fun `toneforge_writer 는 지난 버전과 상황을 고치거나 지울 수 없다`() {
        assertDenied("UPDATE toneforge_version SET body = 'x'")
        assertDenied("DELETE FROM toneforge_version")
        assertDenied("DELETE FROM toneforge_round")
        assertDenied("DELETE FROM toneforge_candidate")
        assertDenied("INSERT INTO toneforge_situation (name) VALUES ('x')")
        assertDenied("UPDATE toneforge_situation SET name = 'x'")
    }

    @Test
    fun `toneforge_writer 는 toneforge_ 표가 아닌 표를 읽을 수 없다`() {
        assertThatThrownBy { asWriter { jdbcClient.sql("SELECT COUNT(*) FROM users").query().singleValue() } }
            .rootCause().hasMessageContaining("permission denied")
    }
}
