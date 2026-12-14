package com.scoophub.home.repository

import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Repository

/** 표본 쓰기 — 위치·수단 변경 때 지우기. 측정값 저장(덮어쓰기)은 HomeLegMeasureService 가 맡는다 */
@Repository
class HomeLegSampleCommandRepository(private val jdbcClient: JdbcClient) {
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
}
