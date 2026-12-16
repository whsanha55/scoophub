package com.scoophub.home.vo

import java.time.Instant

/**
 * 지하철로 이어지지 않는 칸의 대중교통 추정 — 카카오 대중교통(버스 포함)이 준 가장 빠른 경로.
 * 경로가 없으면 [minutes]·[transitSections] 가 null 이다. 조회 시각에 따라 값이 달라지므로 [queriedAt] 을 함께 돌려주고 저장하지 않는다
 */
data class HomeTransitEstimate(val minutes: Int?, val transitSections: Int?, val queriedAt: Instant)
