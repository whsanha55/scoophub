package com.scoophub.home.repository

import com.scoophub.home.enums.HomeConfidenceEnum
import com.scoophub.home.vo.HomeLegPredictionRow
import com.scoophub.home.vo.HomeLegStatRow
import com.scoophub.home.vo.HomePredictionRow
import org.springframework.jdbc.core.RowMapper
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Repository
import java.time.LocalDate

/** 대중교통 구간의 통상 시간 집계 — 기획서 5.7절 규칙 전부를 이곳에서 계산한다 (DB 뷰 없음, ADR-0005) */
@Repository
class HomeLegStatQueryRepository(private val jdbcClient: JdbcClient) {

    /** 노트의 구간(후보지 × 켜진 목적지)마다 한 행. 표본이 없어도 행은 만든다(통상 시간은 null). 후보지·목적지 id 순.
     *  today 는 KST 기준 날짜다 — 호출자가 Clock 을 Asia/Seoul 로 바꿔 넘긴다(기획서 5.7절). */
    fun findTransitStats(noteId: Long, today: LocalDate): List<HomeLegStatRow> = jdbcClient.sql(transitStatsSql)
        .param("noteId", noteId)
        .param("transitMode", MODE_TRANSIT)
        .param("commuteSlots", COMMUTE_SLOTS)
        .param("nowSlot", SLOT_NOW)
        .param("fromDate", today.minusDays(WINDOW_DAYS))
        .param("toDate", today)
        .param("minError", MIN_ERROR_MINUTES)
        .query(statRowMapper)
        .list()

    /**
     * 노트의 자차 예측 — 켜진 목적지와 이루는 구간마다 가장 최근 PRED 표본 하나. 없는 구간은 행이 없다.
     * 노트를 열 때 구간 수만큼 부르지 않고 이 한 번으로 다 받는다. 후보지·목적지 id 순
     */
    fun findLatestPredictions(noteId: Long): List<HomeLegPredictionRow> = jdbcClient.sql(
        """
        SELECT DISTINCT ON (s.candidate_id, s.destination_id)
               s.candidate_id, s.destination_id, s.minutes, s.fare_won, s.distance_m,
               s.summary, s.landing_url, s.measured_at, s.measured_date
        FROM home_leg_sample s
        JOIN home_candidate c ON c.id = s.candidate_id
        JOIN home_destination d ON d.id = s.destination_id
        WHERE c.note_id = :noteId
            AND d.enabled
            AND s.mode = :carMode
            AND s.slot = :predSlot
        ORDER BY s.candidate_id, s.destination_id, s.measured_at DESC, s.id DESC
        """.trimIndent(),
    )
        .param("noteId", noteId)
        .param("carMode", MODE_CAR)
        .param("predSlot", SLOT_PRED)
        .query(legPredictionRowMapper)
        .list()

    /**
     * 구간별 통상 시간 — 한 번의 집계로 노트의 모든 구간을 만든다.
     *
     * - leg          : 노트의 후보지 × 켜진 목적지
     * - win          : 최근 30일(today−30 ~ today) 출근 슬롯 표본. NOW·PRED 은 제외
     * - slot_med     : 슬롯별 중앙값. 표본 0개 슬롯은 여기 없다 — 판정을 미룬다
     * - judged       : 슬롯 시각 + 중앙값 ≤ 도착 시각이면 합격(같으면 포함)
     * - chosen       : 합격 슬롯 전부. 하나도 없으면 표본이 있는 가장 이른 슬롯
     * - pooled       : 쓰는 슬롯의 표본 — 구간 통계의 재료
     * - missed       : 가장 이른 슬롯으로 대체했는지(도착 시각 초과)
     * - agg          : 중앙값·사분위·표본 수·범위·요금 중앙값
     * - newest_pooled: 통계에 들어간 표본 중 가장 최근 표본(경로 요약·링크)
     * - newest_now   : 가장 최근 지금 측정(NOW) 표본 — 표본 0개 구간의 임시값
     *
     * 오차는 GREATEST 가 null 을 무시하므로 표본이 없을 때만 SQL 에서 null 로 가른다.
     * window 함수 bool_or 는 ORDER BY 없는 파티션 전체 집계여야 한다(넣으면 누적 집계가 된다).
     */
    private val transitStatsSql =
        """
        WITH leg AS (
            SELECT c.id AS candidate_id, d.id AS destination_id, d.arrive_time
            FROM home_candidate c
            JOIN home_destination d ON d.note_id = c.note_id
            WHERE c.note_id = :noteId
                AND d.enabled
        ),
        win AS (
            SELECT s.id, s.candidate_id, s.destination_id, s.slot, s.minutes, s.fare_won,
                   s.summary, s.landing_url, s.measured_at
            FROM home_leg_sample s
            JOIN leg l ON l.candidate_id = s.candidate_id AND l.destination_id = s.destination_id
            WHERE s.mode = :transitMode
                AND s.slot IN (:commuteSlots)
                AND s.measured_date BETWEEN :fromDate AND :toDate
        ),
        slot_med AS (
            SELECT candidate_id, destination_id, slot,
                   percentile_cont(0.5) WITHIN GROUP (ORDER BY minutes) AS median
            FROM win
            GROUP BY candidate_id, destination_id, slot
        ),
        judged AS (
            SELECT x.candidate_id, x.destination_id, x.slot, x.ok,
                   bool_or(x.ok) OVER (PARTITION BY x.candidate_id, x.destination_id) AS any_ok,
                   row_number() OVER (PARTITION BY x.candidate_id, x.destination_id ORDER BY x.slot) AS earliest
            FROM (
                SELECT m.candidate_id, m.destination_id, m.slot,
                       make_time(substr(m.slot, 1, 2)::int, substr(m.slot, 3, 2)::int, 0)
                           + m.median * INTERVAL '1 minute' <= l.arrive_time AS ok
                FROM slot_med m
                JOIN leg l ON l.candidate_id = m.candidate_id AND l.destination_id = m.destination_id
            ) x
        ),
        chosen AS (
            SELECT candidate_id, destination_id, slot, ok
            FROM judged
            WHERE ok
                OR (NOT any_ok AND earliest = 1)
        ),
        pooled AS (
            SELECT w.*
            FROM win w
            JOIN chosen c ON c.candidate_id = w.candidate_id AND c.destination_id = w.destination_id AND c.slot = w.slot
        ),
        missed AS (
            SELECT candidate_id, destination_id, bool_or(NOT ok) AS missed
            FROM chosen
            GROUP BY candidate_id, destination_id
        ),
        agg AS (
            SELECT candidate_id, destination_id,
                   percentile_cont(0.5) WITHIN GROUP (ORDER BY minutes) AS median,
                   percentile_cont(0.25) WITHIN GROUP (ORDER BY minutes) AS p25,
                   percentile_cont(0.75) WITHIN GROUP (ORDER BY minutes) AS p75,
                   count(*) AS n,
                   min(minutes) AS mn,
                   max(minutes) AS mx,
                   round(percentile_cont(0.5) WITHIN GROUP (ORDER BY fare_won))::int AS fare
            FROM pooled
            GROUP BY candidate_id, destination_id
        ),
        newest_pooled AS (
            SELECT DISTINCT ON (candidate_id, destination_id) candidate_id, destination_id, summary, landing_url
            FROM pooled
            ORDER BY candidate_id, destination_id, measured_at DESC, id DESC
        ),
        newest_now AS (
            SELECT DISTINCT ON (s.candidate_id, s.destination_id)
                   s.candidate_id, s.destination_id, s.minutes, s.fare_won, s.summary, s.landing_url, s.measured_at
            FROM home_leg_sample s
            JOIN leg l ON l.candidate_id = s.candidate_id AND l.destination_id = s.destination_id
            WHERE s.mode = :transitMode
                AND s.slot = :nowSlot
            ORDER BY s.candidate_id, s.destination_id, s.measured_at DESC, s.id DESC
        )
        SELECT l.candidate_id, l.destination_id, a.median, a.n, a.mn, a.mx, a.fare,
               CASE WHEN a.n IS NULL THEN NULL ELSE GREATEST(:minError, round((a.p75 - a.p25) / 2)::int) END AS error_minutes,
               p.summary, p.landing_url,
               t.minutes AS temp_minutes, t.fare_won AS temp_fare_won, t.summary AS temp_summary,
               t.landing_url AS temp_landing_url, t.measured_at AS temp_measured_at,
               COALESCE(m.missed, false) AS arrival_over
        FROM leg l
        LEFT JOIN agg a ON a.candidate_id = l.candidate_id AND a.destination_id = l.destination_id
        LEFT JOIN newest_pooled p ON p.candidate_id = l.candidate_id AND p.destination_id = l.destination_id
        LEFT JOIN newest_now t ON t.candidate_id = l.candidate_id AND t.destination_id = l.destination_id
        LEFT JOIN missed m ON m.candidate_id = l.candidate_id AND m.destination_id = l.destination_id
        ORDER BY l.candidate_id, l.destination_id
        """.trimIndent()

    private val statRowMapper = RowMapper { rs, _ ->
        val sampleCount = rs.getInt("n")
        HomeLegStatRow(
            candidateId = rs.getLong("candidate_id"),
            destinationId = rs.getLong("destination_id"),
            minutes = rs.getObject("median") as Double?,
            // 오차 = ±(75백분위 − 25백분위) ÷ 2, 최소 ±2분. 계산은 SQL 이 하고 표본이 없으면 null 이다
            errorMinutes = rs.getObject("error_minutes") as Int?,
            sampleCount = sampleCount,
            confidence = confidenceOf(sampleCount),
            // 도착 시각 초과 = 합격 슬롯이 없어 가장 이른 슬롯을 쓴 경우
            arrivalOver = rs.getBoolean("arrival_over"),
            minMinutes = rs.getObject("mn") as Int?,
            maxMinutes = rs.getObject("mx") as Int?,
            fareWon = rs.getObject("fare") as Int?,
            summary = rs.getObject("summary") as String?,
            landingUrl = rs.getObject("landing_url") as String?,
            tempMinutes = rs.getObject("temp_minutes") as Int?,
            tempFareWon = rs.getObject("temp_fare_won") as Int?,
            tempSummary = rs.getObject("temp_summary") as String?,
            tempLandingUrl = rs.getObject("temp_landing_url") as String?,
            tempMeasuredAt = rs.getTimestamp("temp_measured_at")?.toInstant(),
        )
    }

    private val predictionRowMapper = RowMapper { rs, _ ->
        HomePredictionRow(
            minutes = rs.getInt("minutes"),
            fareWon = rs.getObject("fare_won") as Int?,
            distanceM = rs.getObject("distance_m") as Int?,
            summary = rs.getString("summary"),
            landingUrl = rs.getString("landing_url"),
            measuredAt = rs.getTimestamp("measured_at").toInstant(),
            measuredDate = rs.getDate("measured_date").toLocalDate(),
        )
    }

    /** 구간 id 와 예측값 — 예측값 열은 [predictionRowMapper] 와 같다 */
    private val legPredictionRowMapper = RowMapper { rs, _ ->
        HomeLegPredictionRow(
            candidateId = rs.getLong("candidate_id"),
            destinationId = rs.getLong("destination_id"),
            prediction = predictionRowMapper.mapRow(rs, 0),
        )
    }

    /** 신뢰도 — n ≥ 10 "안정", 4 ≤ n < 10 "보통", n < 4 "측정 중". 표본이 없으면 표시할 게 없다 */
    private fun confidenceOf(sampleCount: Int): HomeConfidenceEnum? = when {
        sampleCount == 0 -> null
        sampleCount >= STABLE_MIN_SAMPLES -> HomeConfidenceEnum.STABLE
        sampleCount >= NORMAL_MIN_SAMPLES -> HomeConfidenceEnum.NORMAL
        else -> HomeConfidenceEnum.MEASURING
    }

    companion object {
        const val MODE_TRANSIT = "TRANSIT"
        const val MODE_CAR = "CAR"

        /** 출근 슬롯 — 전역 고정(노트별 설정 없음), KST */
        val COMMUTE_SLOTS: List<String> = listOf("0730", "0800", "0830", "0900")
        const val SLOT_NOW = "NOW"
        const val SLOT_PRED = "PRED"

        /** "최근 30일" — measured_date 기준, today−30 ~ today (양끝 포함) */
        const val WINDOW_DAYS = 30L
        const val NORMAL_MIN_SAMPLES = 4
        const val STABLE_MIN_SAMPLES = 10
        const val MIN_ERROR_MINUTES = 2
    }
}
