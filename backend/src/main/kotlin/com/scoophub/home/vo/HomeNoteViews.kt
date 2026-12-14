package com.scoophub.home.vo

import com.scoophub.home.entity.HomeCandidateEntity
import com.scoophub.home.entity.HomeDestinationEntity
import com.scoophub.home.entity.HomeNoteEntity
import java.time.Clock
import java.time.LocalDate
import java.time.ZoneId

/** 사는곳 비교의 달력 계산(슬롯 판정·측정일·공휴일·최근 30일)은 모두 KST 다 — 앱 Clock 은 UTC 라서 명시적으로 바꾼다 (기획서 5.7절) */
object HomeKst {
    val ZONE: ZoneId = ZoneId.of("Asia/Seoul")

    fun today(clock: Clock): LocalDate = clock.instant().atZone(ZONE).toLocalDate()
}

/** 노트 목록 한 행 — 노트와 목적지·후보지 수 */
data class HomeNoteSummary(val note: HomeNoteEntity, val destinationCount: Int, val candidateCount: Int)

/** 노트 상세 — 노트와 목적지·후보지·구간별 통계 */
data class HomeNoteDetail(
    val note: HomeNoteEntity,
    val destinations: List<HomeDestinationEntity>,
    val candidates: List<HomeCandidateEntity>,
    val stats: List<HomeLegStatView>,
)

/**
 * 구간 하나의 통계 뷰 — 후보지 × 켜진 목적지.
 * 대중교통 구간은 [transit] 에 통상 시간이 있고, 자차 구간은 [transit] 이 비어 있고 [prediction] 에 최신 예측이 있다(없으면 null)
 */
data class HomeLegStatView(
    val candidateId: Long,
    val destinationId: Long,
    /** TRANSIT | CAR */
    val mode: String,
    val transit: HomeLegStatRow,
    val prediction: HomePredictionRow?,
)
