package com.scoophub.home.vo

import java.time.Instant
import java.time.LocalDate

/** 자차 구간의 예측 — 미래 운행 길찾기로 받아 한 번만 저장한 값 (스케줄 측정·오차·신뢰도 없음) */
data class HomePredictionRow(
    /** 예측 소요 시간 (분) */
    val minutes: Int,
    /** 유류비+통행료 (원) */
    val fareWon: Int?,
    val distanceM: Int?,
    val summary: String,
    val landingUrl: String,
    val measuredAt: Instant,
    /** 목표 평일 (도착 시각 기준) */
    val measuredDate: LocalDate,
)

/** 노트의 구간(후보지, 목적지) 하나와 그 최신 자차 예측 — HomeLegStatQueryRepository.findLatestPredictions 의 한 행 */
data class HomeLegPredictionRow(val candidateId: Long, val destinationId: Long, val prediction: HomePredictionRow)
