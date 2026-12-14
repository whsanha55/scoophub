package com.scoophub.external.kakao.dto

/** 출발 시각을 정해 두고 구한 자동차 예상 운행 */
data class KakaoCarPrediction(
    /** 예상 소요 시간(분). 초를 반올림했다 */
    val minutes: Int,
    /** 예상 이동 거리(m) */
    val distanceM: Int,
    /** 통행료(원). 응답에 없으면 0 */
    val tollWon: Int,
    /** 거리와 유료도로 포함 여부 — 예: "8.5km, 유료도로 포함" */
    val summary: String,
)
