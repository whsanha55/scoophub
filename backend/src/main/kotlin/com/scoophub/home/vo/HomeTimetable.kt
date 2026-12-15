package com.scoophub.home.vo

/** 초를 분으로 반올림한다 — 응답과 참고용 역 비교가 같은 값을 쓴다 */
fun minutesOf(seconds: Int): Int = (seconds + 30) / 60

/** 접근 구간을 잰 방법 — 카카오 도보·카카오 대중교통(역에서 먼 점)·직선 공식 추정(실패·쿼터 소진) */
enum class HomeAccessMethod { WALK, TRANSIT, ESTIMATE }

/** 점(핀·목적지) ↔ 가장 가까운 역 */
data class HomeAccess(val station: HomeNearStation, val seconds: Int, val method: HomeAccessMethod)

/** 핀(후보지) 한 곳 — 가장 가까운 역과, 참고용으로 공식만 쓰는 다음으로 가까운 역들 */
data class HomePinAccess(val candidateId: Long, val access: HomeAccess, val alternatives: List<HomeNearStation>)

data class HomeDestinationAccess(val destinationId: Long, val access: HomeAccess)

/** 참고용 역으로 갔을 때 — 접근은 공식 추정이다. [faster] 는 기본 경로보다 빠른지 */
data class HomeAlternativeTime(val stationId: Long, val seconds: Int, val faster: Boolean)

/**
 * 시간표 한 칸. 지하철로 이어지지 않으면 [seconds]·[ride] 가 null 이다.
 * [estimated] 는 양 끝 접근 중 하나라도 공식 추정이면 true
 */
data class HomeCellTime(
    val candidateId: Long,
    val destinationId: Long,
    val seconds: Int?,
    val ride: HomeSubwayRide?,
    val estimated: Boolean,
    val alternatives: List<HomeAlternativeTime>,
)

data class HomeTimetable(
    val pins: List<HomePinAccess>,
    val destinations: List<HomeDestinationAccess>,
    val cells: List<HomeCellTime>,
)
