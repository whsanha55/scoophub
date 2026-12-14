package com.scoophub.home.vo

import com.scoophub.home.entity.HomeCandidateEntity
import com.scoophub.home.entity.HomeDestinationEntity
import com.scoophub.home.entity.HomeNoteEntity
import java.time.Instant
import java.time.LocalDate

/** 이동 구간 — 후보지에서 목적지까지. 측정은 노트의 설정(연비·유류비)과 양 끝의 좌표·이름·도착 시각을 쓴다 */
data class HomeLeg(
    val note: HomeNoteEntity,
    val candidate: HomeCandidateEntity,
    val destination: HomeDestinationEntity,
)

/** 저장할 표본 한 행 — 같은 구간·수단·슬롯·날짜면 덮어쓴다 */
data class HomeSampleUpsert(
    val candidateId: Long,
    val destinationId: Long,
    /** TRANSIT | CAR */
    val mode: String,
    /** 출근 슬롯(0730 등) | NOW | PRED */
    val slot: String,
    /** 측정일 (KST) */
    val measuredDate: LocalDate,
    val minutes: Int,
    val fareWon: Int?,
    val distanceM: Int?,
    val transfers: Int?,
    val summary: String,
    val landingUrl: String,
    val measuredAt: Instant,
)

/** 구간 하나를 잰 결과 — 실패 이유는 예외 종류·HTTP 상태 코드뿐이다(이름·좌표·주소·응답 본문은 넣지 않는다) */
sealed interface HomeMeasureResult {
    data class Success(val sample: HomeSampleUpsert) : HomeMeasureResult

    data class Failure(val candidateId: Long, val destinationId: Long, val reason: String) : HomeMeasureResult
}

/** "지금 측정" 한 번의 결과 */
data class HomeMeasureNowReport(val requested: Int, val succeeded: Int, val failed: List<HomeMeasureResult.Failure>)

/**
 * 출근 슬롯 하나를 돈 결과.
 * [capReached] 면 일일 상한에 닿아 남은 구간을 재지 않고 멈췄다 — 재지 않은 구간 수는 legCount − succeeded − failed.size 다
 */
data class HomeSlotRunReport(
    val slot: String,
    val legCount: Int,
    val succeeded: Int,
    val failed: List<HomeMeasureResult.Failure>,
    val capReached: Boolean,
)
