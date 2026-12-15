package com.scoophub.home

import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.transaction.support.TransactionTemplate
import java.sql.Timestamp
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId

/** 사는곳 비교 통합 테스트 공용 데이터 준비 — JdbcClient 로 필요한 행만 넣는다 */
class HomeTestFixtures(private val jdbcClient: JdbcClient, private val transactionTemplate: TransactionTemplate) {
    /** 구간(후보지 → 목적지)의 식별자. 노트·후보지·목적지를 하나씩만 둔 기본형 */
    data class Leg(val noteId: Long, val candidateId: Long, val destinationId: Long)

    fun clean() {
        jdbcClient.sql("DELETE FROM home_leg_sample").update()
        jdbcClient.sql("DELETE FROM home_candidate").update()
        jdbcClient.sql("DELETE FROM home_destination").update()
        jdbcClient.sql("DELETE FROM home_note").update()
        jdbcClient.sql("DELETE FROM home_api_usage").update()
    }

    fun insertNote(title: String = "2026년 겨울 이사", lastOpenedAt: Instant? = null): Long {
        val noteId = jdbcClient.sql("INSERT INTO home_note (title) VALUES (:title) RETURNING id")
            .param("title", title)
            .query(Long::class.java)
            .single()
        if (lastOpenedAt != null) {
            // pgjdbc 는 Instant 를 바인딩하지 못한다 — Timestamp 로 바꾼다
            jdbcClient.sql("UPDATE home_note SET last_opened_at = :at WHERE id = :id")
                .param("at", Timestamp.from(lastOpenedAt))
                .param("id", noteId)
                .update()
        }
        return noteId
    }

    fun insertDestination(
        noteId: Long,
        name: String = "회사",
        arriveTime: LocalTime = DEFAULT_ARRIVE_TIME,
        enabled: Boolean = true,
        mode: String = "TRANSIT",
        placeName: String = "",
        lat: Double = 37.3948,
        lng: Double = 127.1116,
    ): Long = jdbcClient.sql(
        """
        INSERT INTO home_destination (note_id, name, place_name, lat, lng, arrive_time, mode, enabled)
        VALUES (:noteId, :name, :placeName, :lat, :lng, :arriveTime, :mode, :enabled)
        RETURNING id
        """.trimIndent(),
    )
        .param("noteId", noteId)
        .param("name", name)
        .param("placeName", placeName)
        .param("lat", lat)
        .param("lng", lng)
        .param("arriveTime", arriveTime)
        .param("mode", mode)
        .param("enabled", enabled)
        .query(Long::class.java)
        .single()

    fun insertCandidate(
        noteId: Long,
        name: String = "판교 백현동 아파트",
        placeName: String = "",
        lat: Double = 37.4012,
        lng: Double = 127.1082,
    ): Long = jdbcClient.sql(
        """
        INSERT INTO home_candidate (note_id, name, place_name, lat, lng)
        VALUES (:noteId, :name, :placeName, :lat, :lng)
        RETURNING id
        """.trimIndent(),
    )
        .param("noteId", noteId)
        .param("name", name)
        .param("placeName", placeName)
        .param("lat", lat)
        .param("lng", lng)
        .query(Long::class.java)
        .single()

    /** 노트 1개 · 후보지 1개 · 목적지 1개(도착 시각만 바꾼다) */
    fun insertLeg(arriveTime: LocalTime = DEFAULT_ARRIVE_TIME): Leg {
        val noteId = insertNote()
        return Leg(
            noteId = noteId,
            candidateId = insertCandidate(noteId),
            destinationId = insertDestination(noteId, arriveTime = arriveTime),
        )
    }

    fun insertSample(
        candidateId: Long,
        destinationId: Long,
        slot: String,
        date: LocalDate,
        minutes: Int,
        fareWon: Int? = null,
        mode: String = "TRANSIT",
        summary: String = "",
        landingUrl: String = "",
        measuredAt: Instant? = null,
        distanceM: Int? = null,
    ) {
        jdbcClient.sql(
            """
            INSERT INTO home_leg_sample
                (candidate_id, destination_id, mode, slot, measured_date, minutes, fare_won, distance_m, summary, landing_url, measured_at)
            VALUES (:candidateId, :destinationId, :mode, :slot, :date, :minutes, :fareWon, :distanceM, :summary, :landingUrl, :measuredAt)
            """.trimIndent(),
        )
            .param("candidateId", candidateId)
            .param("destinationId", destinationId)
            .param("mode", mode)
            .param("slot", slot)
            .param("date", date)
            .param("minutes", minutes)
            .param("fareWon", fareWon)
            .param("distanceM", distanceM)
            .param("summary", summary)
            .param("landingUrl", landingUrl)
            // pgjdbc 는 Instant 를 바인딩하지 못한다 — 기존 저장소처럼 Timestamp 로 바꾼다
            .param("measuredAt", Timestamp.from(measuredAt ?: slotInstant(slot, date)))
            .update()
    }

    /** 출근 슬롯 표본 — 앞의 값부터 today 에, 하루씩 과거 순서로 하루 한 행 */
    fun insertSlotSamples(
        candidateId: Long,
        destinationId: Long,
        slot: String,
        minutes: List<Int>,
        fares: List<Int?>? = null,
    ) = transactionTemplate.executeWithoutResult {
        minutes.forEachIndexed { index, value ->
            insertSample(
                candidateId,
                destinationId,
                slot = slot,
                date = TODAY.minusDays(index.toLong()),
                minutes = value,
                fareWon = fares?.get(index),
            )
        }
    }

    fun countSamples(): Long = jdbcClient.sql("SELECT count(*) FROM home_leg_sample").query(Long::class.java).single()

    fun countCandidates(): Long = jdbcClient.sql("SELECT count(*) FROM home_candidate").query(Long::class.java).single()

    fun countDestinations(): Long =
        jdbcClient.sql("SELECT count(*) FROM home_destination").query(Long::class.java).single()

    fun countNotes(): Long = jdbcClient.sql("SELECT count(*) FROM home_note").query(Long::class.java).single()

    /** 측정 시각 기본값 — 출근 슬롯(4자리 시각)이면 그 시각(KST), NOW·PRED 은 정오 */
    private fun slotInstant(slot: String, date: LocalDate): Instant {
        val time = if (slot == "NOW" || slot == "PRED") {
            LocalTime.NOON
        } else {
            LocalTime.of(slot.substring(0, 2).toInt(), slot.substring(2, 4).toInt())
        }
        return date.atTime(time).atZone(KST).toInstant()
    }

    companion object {
        val TODAY: LocalDate = LocalDate.of(2026, 12, 14)
        val DEFAULT_ARRIVE_TIME: LocalTime = LocalTime.of(8, 30)
        val KST: ZoneId = ZoneId.of("Asia/Seoul")
    }
}
