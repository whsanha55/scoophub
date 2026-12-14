package com.scoophub.home.dto

import com.scoophub.external.kakao.dto.KakaoPlace
import com.scoophub.home.enums.HomeConfidenceEnum
import com.scoophub.home.vo.HomeLegStatView
import com.scoophub.home.vo.HomeMeasureNowReport
import com.scoophub.home.vo.HomePredictionRow
import io.swagger.v3.oas.annotations.media.Schema
import java.time.Instant
import java.time.LocalDate

/** 자차 구간의 최신 예측 한 건 */
data class HomePredictionResponse(
    @field:Schema(description = "예측 소요 시간 (분) — 다음 평일 5일의 중앙값", example = "25")
    val minutes: Int,
    @field:Schema(description = "유류비 + 통행료 (원). 연비·유류비는 노트 설정", example = "2804")
    val fareWon: Int?,
    @field:Schema(description = "예상 이동 거리 (m)", example = "15800")
    val distanceM: Int?,
    @field:Schema(description = "거리와 유료도로 포함 여부, 며칠의 중앙값인지", example = "15.8km, 유료도로 없음 · 5일 예측 중앙값")
    val summary: String,
    @field:Schema(description = "예측을 받은 시각", example = "2026-12-14T23:30:00Z")
    val measuredAt: Instant,
    @field:Schema(description = "목표 평일 중 첫째 날 (KST)", example = "2026-12-16")
    val measuredDate: LocalDate,
) {
    companion object {
        fun from(prediction: HomePredictionRow) = HomePredictionResponse(
            minutes = prediction.minutes,
            fareWon = prediction.fareWon,
            distanceM = prediction.distanceM,
            summary = prediction.summary,
            measuredAt = prediction.measuredAt,
            measuredDate = prediction.measuredDate,
        )
    }
}

/**
 * 구간 하나의 통계 — 후보지 × 켜진 목적지.
 * 대중교통 구간은 통상 시간이고, 자차 구간은 통상 시간이 비어 있고 [prediction] 만 있다
 */
data class HomeLegStatResponse(
    @field:Schema(description = "후보지 ID", example = "1")
    val candidateId: Long,
    @field:Schema(description = "목적지 ID", example = "1")
    val destinationId: Long,
    @field:Schema(description = "이동 수단 — TRANSIT | CAR", example = "TRANSIT")
    val mode: String,
    @field:Schema(description = "통상 시간 (분) = 쓰는 출근 슬롯 표본(최근 30일)의 중앙값. 표본이 없으면 비어 있다", example = "22.0")
    val minutes: Double?,
    @field:Schema(description = "오차 = ±(75백분위 − 25백분위) ÷ 2, 최소 ±2분", example = "2")
    val errorMinutes: Int?,
    @field:Schema(description = "통계에 들어간 표본 수", example = "3")
    val sampleCount: Int,
    @field:Schema(description = "측정 신뢰도 — 10개 이상 STABLE, 4~9개 NORMAL, 3개 이하 MEASURING", example = "MEASURING")
    val confidence: HomeConfidenceEnum?,
    @field:Schema(description = "맞는 슬롯이 없어 가장 이른 슬롯을 썼는지 (도착 시각 초과)", example = "false")
    val arrivalOver: Boolean,
    @field:Schema(description = "가장 빠른 표본 (분)", example = "22")
    val minMinutes: Int?,
    @field:Schema(description = "가장 늦은 표본 (분)", example = "24")
    val maxMinutes: Int?,
    @field:Schema(description = "편도 요금 = 표본 요금의 중앙값 (원)", example = "1250")
    val fareWon: Int?,
    @field:Schema(description = "통계에 들어간 표본 중 가장 최근 표본의 경로 요약", example = "버스 1회(도보 4분)")
    val summary: String?,
    @field:Schema(description = "그 표본의 카카오맵 길찾기 주소", example = "https://map.kakao.com/link/by/traffic/…")
    val landingUrl: String?,
    @field:Schema(description = "표본이 없는 구간의 임시값 — 가장 최근 \"지금 측정\" (분)", example = "21")
    val tempMinutes: Int?,
    @field:Schema(description = "임시값의 요금 (원)", example = "1250")
    val tempFareWon: Int?,
    @field:Schema(description = "임시값의 경로 요약")
    val tempSummary: String?,
    @field:Schema(description = "임시값의 카카오맵 길찾기 주소")
    val tempLandingUrl: String?,
    @field:Schema(description = "임시값을 잰 시각", example = "2026-12-14T14:12:00Z")
    val tempMeasuredAt: Instant?,
    @field:Schema(description = "자차 구간의 최신 예측. 대중교통 구간이나 예측이 없으면 비어 있다")
    val prediction: HomePredictionResponse?,
) {
    companion object {
        fun from(view: HomeLegStatView) = HomeLegStatResponse(
            candidateId = view.candidateId,
            destinationId = view.destinationId,
            mode = view.mode,
            minutes = view.transit.minutes,
            errorMinutes = view.transit.errorMinutes,
            sampleCount = view.transit.sampleCount,
            confidence = view.transit.confidence,
            arrivalOver = view.transit.arrivalOver,
            minMinutes = view.transit.minMinutes,
            maxMinutes = view.transit.maxMinutes,
            fareWon = view.transit.fareWon,
            summary = view.transit.summary,
            landingUrl = view.transit.landingUrl,
            tempMinutes = view.transit.tempMinutes,
            tempFareWon = view.transit.tempFareWon,
            tempSummary = view.transit.tempSummary,
            tempLandingUrl = view.transit.tempLandingUrl,
            tempMeasuredAt = view.transit.tempMeasuredAt,
            prediction = view.prediction?.let { HomePredictionResponse.from(it) },
        )
    }
}

data class HomePlaceResponse(
    @field:Schema(description = "장소 이름", example = "판교테크노밸리")
    val placeName: String,
    @field:Schema(description = "지번 주소", example = "경기 성남시 분당구 삼평동 681")
    val addressName: String,
    @field:Schema(description = "도로명 주소. 없으면 비어 있다", example = "경기 성남시 분당구 판교역로 146")
    val roadAddressName: String?,
    @field:Schema(description = "카테고리 (상위 > 하위)", example = "기관,단체 > 기업")
    val categoryName: String?,
    @field:Schema(description = "카테고리 그룹", example = "회사")
    val categoryGroupName: String?,
    @field:Schema(description = "전화번호", example = "031-000-0000")
    val phone: String?,
    @field:Schema(description = "위도 (WGS84)", example = "37.4012")
    val lat: Double,
    @field:Schema(description = "경도 (WGS84)", example = "127.1095")
    val lng: Double,
) {
    companion object {
        fun from(place: KakaoPlace) = HomePlaceResponse(
            placeName = place.placeName,
            addressName = place.addressName,
            roadAddressName = place.roadAddressName,
            categoryName = place.categoryName,
            categoryGroupName = place.categoryGroupName,
            phone = place.phone,
            lat = place.lat,
            lng = place.lng,
        )
    }
}

data class HomeMeasureFailureResponse(
    @field:Schema(description = "후보지 ID", example = "2")
    val candidateId: Long,
    @field:Schema(description = "목적지 ID", example = "1")
    val destinationId: Long,
    @field:Schema(description = "실패 종류 — 일일 상한 도달 | 경로 없음 | HTTP 상태 코드 | 호출 실패", example = "경로 없음")
    val reason: String,
)

data class HomeMeasureNowResponse(
    @field:Schema(description = "잰 구간 수 (후보지 × 켜진 목적지)", example = "3")
    val requested: Int,
    @field:Schema(description = "저장에 성공한 구간 수", example = "2")
    val succeeded: Int,
    @field:Schema(description = "실패한 구간")
    val failed: List<HomeMeasureFailureResponse>,
) {
    companion object {
        fun from(report: HomeMeasureNowReport) = HomeMeasureNowResponse(
            requested = report.requested,
            succeeded = report.succeeded,
            failed = report.failed.map { HomeMeasureFailureResponse(it.candidateId, it.destinationId, it.reason) },
        )
    }
}
