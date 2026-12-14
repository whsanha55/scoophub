package com.scoophub.home.repository

import com.scoophub.home.repository.HomeLegStatQueryRepository.Companion.MODE_CAR
import com.scoophub.home.repository.HomeLegStatQueryRepository.Companion.SLOT_PRED
import com.scoophub.home.vo.HomeSampleUpsert
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Repository
import java.sql.Timestamp

/** 표본 쓰기 — 측정값 저장(덮어쓰기)과 위치·수단 변경 때 지우기, 자차 예측(PRED) 갱신 때 먼저 지우기 */
@Repository
class HomeLegSampleCommandRepository(private val jdbcClient: JdbcClient) {

    /** 같은 구간·수단·슬롯·날짜의 행이 있으면 값만 바꾼다 (ux_home_leg_sample_slot) */
    fun upsert(sample: HomeSampleUpsert): Int = jdbcClient.sql(
        """
        INSERT INTO home_leg_sample
            (candidate_id, destination_id, mode, slot, measured_date, minutes, fare_won, distance_m,
             transfers, summary, landing_url, provider, measured_at)
        VALUES (:candidateId, :destinationId, :mode, :slot, :measuredDate, :minutes, :fareWon, :distanceM,
                :transfers, :summary, :landingUrl, :provider, :measuredAt)
        ON CONFLICT (candidate_id, destination_id, mode, slot, measured_date)
        DO UPDATE SET minutes     = EXCLUDED.minutes,
                      fare_won    = EXCLUDED.fare_won,
                      distance_m  = EXCLUDED.distance_m,
                      transfers   = EXCLUDED.transfers,
                      summary     = EXCLUDED.summary,
                      landing_url = EXCLUDED.landing_url,
                      provider    = EXCLUDED.provider,
                      measured_at = EXCLUDED.measured_at
        """,
    )
        .param("candidateId", sample.candidateId)
        .param("destinationId", sample.destinationId)
        .param("mode", sample.mode)
        .param("slot", sample.slot)
        .param("measuredDate", sample.measuredDate)
        .param("minutes", sample.minutes)
        .param("fareWon", sample.fareWon)
        .param("distanceM", sample.distanceM)
        .param("transfers", sample.transfers)
        .param("summary", sample.summary)
        .param("landingUrl", sample.landingUrl)
        .param("provider", PROVIDER)
        // pgjdbc 는 Instant 를 바인딩하지 못한다 — 기존 저장소처럼 Timestamp 로 바꾼다
        .param("measuredAt", Timestamp.from(sample.measuredAt))
        .update()

    /**
     * 구간의 자차 예측(PRED) 행을 지운다 — 예측을 다시 받기 직전에 불러 구간마다 PRED 행이 하나만 남게 한다.
     * 예측의 measured_date 는 첫 목표 평일이라 다른 날 다시 받으면 UPSERT 가 아니라 새 행이 생긴다
     */
    fun deletePredictions(candidateId: Long, destinationId: Long): Int = jdbcClient.sql(
        """
        DELETE FROM home_leg_sample
        WHERE candidate_id = :candidateId
            AND destination_id = :destinationId
            AND mode = :carMode
            AND slot = :predSlot
        """.trimIndent(),
    )
        .param("candidateId", candidateId)
        .param("destinationId", destinationId)
        .param("carMode", MODE_CAR)
        .param("predSlot", SLOT_PRED)
        .update()

    /** 후보지의 모든 구간 표본을 지운다 — 좌표가 바뀌면 다른 장소의 값이 된다 */
    fun deleteByCandidateId(candidateId: Long): Int =
        jdbcClient.sql("DELETE FROM home_leg_sample WHERE candidate_id = :candidateId")
            .param("candidateId", candidateId)
            .update()

    /** 목적지의 모든 구간 표본(대중교통·자차 모두)을 지운다 */
    fun deleteByDestinationId(destinationId: Long): Int =
        jdbcClient.sql("DELETE FROM home_leg_sample WHERE destination_id = :destinationId")
            .param("destinationId", destinationId)
            .update()

    companion object {
        const val PROVIDER = "kakao"
    }
}
