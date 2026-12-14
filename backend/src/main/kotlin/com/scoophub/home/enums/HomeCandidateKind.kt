package com.scoophub.home.enums

/**
 * 후보지 종류 코드 — 저장·API 에는 코드를 쓴다.
 * 아파트·빌라·다세대·오피스텔·단독주택은 집 한 채이고, 동네(TOWN)은 장소 없이 동네 좌표만 잡은 후보다
 */
enum class HomeCandidateKind {
    APARTMENT,
    VILLA,
    OFFICETEL,
    DETACHED,
    TOWN,
}
