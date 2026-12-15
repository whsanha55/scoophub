package com.scoophub.home.vo

/** 초를 분으로 반올림한다 — 응답과 참고용 역 비교가 같은 값을 쓴다 */
fun minutesOf(seconds: Int): Int = (seconds + 30) / 60

/** 시간표에 넣은 점(핀·목적지) 하나 — 이름과 좌표. 서버에 저장하지 않는다 */
data class HomePoint(val name: String, val lat: Double, val lng: Double)

/** 접근 구간을 잰 방법 — 카카오 도보·카카오 대중교통(역에서 먼 점)·직선 공식 추정(실패·쿼터 소진) */
enum class HomeAccessMethod { WALK, TRANSIT, ESTIMATE }

/** 점(핀·목적지) ↔ 가장 가까운 역 */
data class HomeAccess(val station: HomeNearStation, val seconds: Int, val method: HomeAccessMethod)

/** 핀 한 곳 — 가장 가까운 역과, 참고용으로 공식만 쓰는 다음으로 가까운 역들 */
data class HomePinAccess(val point: HomePoint, val access: HomeAccess, val alternatives: List<HomeNearStation>)

data class HomeDestinationAccess(val point: HomePoint, val access: HomeAccess)

/** 참고용 역으로 갔을 때 — 접근은 공식 추정이다. [faster] 는 기본 경로보다 (분 단위로) 빠른지 */
data class HomeAlternativeTime(val stationId: Long, val seconds: Int, val faster: Boolean)

/**
 * 시간표 한 칸. 지하철로 이어지지 않으면 [seconds]·[ride] 가 null 이다.
 * [estimated] 는 양 끝 접근 중 하나라도 공식 추정이거나, 같은 역이라 점 ↔ 점 직선 추정을 썼으면 true
 */
data class HomeCellTime(
    val seconds: Int?,
    val ride: HomeSubwayRide?,
    val estimated: Boolean,
    val alternatives: List<HomeAlternativeTime>,
)

/** [cells] 는 [핀][목적지] — 요청에 넣은 순서 그대로다 */
data class HomeTimetable(
    val pins: List<HomePinAccess>,
    val destinations: List<HomeDestinationAccess>,
    val cells: List<List<HomeCellTime>>,
)
