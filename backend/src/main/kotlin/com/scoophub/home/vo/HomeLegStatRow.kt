package com.scoophub.home.vo

import com.scoophub.home.enums.HomeConfidenceEnum
import java.time.Instant

/** 대중교통 구간(후보지 → 목적지)의 통상 시간 집계 — 후보지 × 켜진 목적지마다 한 행 */
data class HomeLegStatRow(
    val candidateId: Long,
    val destinationId: Long,
    /** 통상 시간(분) = 쓰는 슬롯 표본의 중앙값. 표본이 없으면 null */
    val minutes: Double?,
    /** 오차 = ±(75백분위 − 25백분위) ÷ 2, 최소 ±2분. 표본이 없으면 null */
    val errorMinutes: Int?,
    /** 통계에 들어간 표본 수 */
    val sampleCount: Int,
    val confidence: HomeConfidenceEnum?,
    /** 맞는 슬롯이 없어 가장 이른 슬롯을 썼다면 true (도착 시각 초과) */
    val arrivalOver: Boolean,
    val minMinutes: Int?,
    val maxMinutes: Int?,
    /** 편도 요금 = 표본 요금의 중앙값(반올림) */
    val fareWon: Int?,
    /** 통계에 들어간 표본 중 가장 최근 표본의 경로 요약·카카오맵 열기 주소 */
    val summary: String?,
    val landingUrl: String?,
    /** 표본 0개 구간의 임시값 — 가장 최근 "지금 측정"(NOW) 표본 */
    val tempMinutes: Int?,
    val tempFareWon: Int?,
    val tempSummary: String?,
    val tempLandingUrl: String?,
    val tempMeasuredAt: Instant?,
)
