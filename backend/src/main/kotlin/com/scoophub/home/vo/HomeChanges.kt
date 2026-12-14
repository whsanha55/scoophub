package com.scoophub.home.vo

import com.scoophub.home.entity.HomeCandidateEntity
import com.scoophub.home.entity.HomeDestinationEntity

/**
 * 목적지 변경에서 무엇이 달라졌는지 — 위치·수단이 바뀌면 표본을 지우고, 위치·시각·수단이 바뀌면 그 구간을 다시 잰다.
 * [legsStale] 에 도착 시각이 들어 있는 것은 자차 예측이 출발 시각(도착 시각 − 소요 시간)을 쓰기 때문이다
 */
data class HomeDestinationChanges(val location: Boolean, val mode: Boolean, val arriveTime: Boolean) {
    val legsStale: Boolean
        get() = location || mode || arriveTime
}

/**
 * 목적지 등록·변경 결과.
 * [refreshNeeded] 면 이 목적지의 구간(모든 후보지 × 이 목적지)을 다시 잰다 — 트랜잭션 밖에서 (HomeNoteFacade)
 */
data class HomeDestinationChange(val destination: HomeDestinationEntity, val refreshNeeded: Boolean)

/** 후보지 등록·변경 결과. [refreshNeeded] 면 이 후보지의 구간(이 후보지 × 노트의 켜진 목적지)을 다시 잰다 */
data class HomeCandidateChange(val candidate: HomeCandidateEntity, val refreshNeeded: Boolean)
