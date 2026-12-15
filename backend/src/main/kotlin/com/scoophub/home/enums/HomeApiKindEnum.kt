package com.scoophub.home.enums

/**
 * 카카오 길찾기 종류와 일일 상한 — home_api_usage.api_kind 에 이름 그대로 센다.
 * 상한은 카카오 무료 쿼터와 같다(#378): 대중교통·도보 각 1,000건/일
 */
enum class HomeApiKindEnum(val dailyCap: Int) {
    TRANSIT(1_000),
    WALK(1_000),
}
