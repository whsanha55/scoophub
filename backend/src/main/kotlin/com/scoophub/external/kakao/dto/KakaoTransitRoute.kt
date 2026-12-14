package com.scoophub.external.kakao.dto

/** 출발지·도착지 사이 대중교통 경로 중 가장 빠른 것 하나 */
data class KakaoTransitRoute(
    /** 총 소요 시간(분). 초를 반올림했다 */
    val minutes: Int,
    /** 대중교통 요금(원). 응답에 없으면 null */
    val fareWon: Int?,
    /** 환승 횟수. 응답에 없으면 null */
    val transfers: Int?,
    /** 총 이동 거리(m). 응답에 없으면 null */
    val distanceM: Int?,
    /** 탄 노선명·환승 횟수·도보 시간을 짧게 적은 설명 — 예: "7호선 → 관악01, 환승 2회, 도보 6분" */
    val summary: String,
    /** 카카오맵 대중교통 길찾기 페이지. 출발·도착 이름은 요청에서 받은 것을 쓴다 */
    val landingUrl: String,
    /** SUBWAY | BUS | BUS_AND_SUBWAY */
    val routeType: String,
)
