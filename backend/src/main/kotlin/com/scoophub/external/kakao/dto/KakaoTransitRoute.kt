package com.scoophub.external.kakao.dto

/** 카카오 대중교통 경로 하나 — 전체 시간(초)과 탑승 구간 수(걷기 아닌 steps 의 수) */
data class KakaoTransitRoute(val seconds: Int, val transitSections: Int)
