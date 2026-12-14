package com.scoophub.home.vo

import com.scoophub.home.entity.HomeCandidateEntity
import com.scoophub.home.entity.HomeDestinationEntity

/** 목적지 변경에서 무엇이 달라졌는지 — 위치·수단이 바뀌면 표본을 지우고, 위치·시각·수단이 바뀌면 자차 예측을 다시 받는다 */
data class HomeDestinationChanges(val location: Boolean, val mode: Boolean, val arriveTime: Boolean) {
    val predictionStale: Boolean
        get() = location || mode || arriveTime
}

/**
 * 목적지 등록·변경 결과.
 * [carPredictionStale] 면 이 목적지의 자차 구간(모든 후보지 × 이 목적지) 예측을 다시 받아야 한다 — 트랜잭션 밖에서
 */
data class HomeDestinationChange(val destination: HomeDestinationEntity, val carPredictionStale: Boolean)

/** 후보지 등록·변경 결과. [carPredictionStale] 면 이 후보지의 자차 구간(이 후보지 × 자차 목적지) 예측을 다시 받아야 한다 */
data class HomeCandidateChange(val candidate: HomeCandidateEntity, val carPredictionStale: Boolean)
