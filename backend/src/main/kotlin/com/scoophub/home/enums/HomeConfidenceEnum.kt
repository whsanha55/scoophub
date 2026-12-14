package com.scoophub.home.enums

/** 측정 신뢰도 — 표본 수에 따른 안내 표시. 10개 이상 "안정", 4~9개 "보통", 3개 이하 "측정 중" */
enum class HomeConfidenceEnum {
    STABLE,
    NORMAL,
    MEASURING,
}
