package com.scoophub.home.vo

import java.time.Clock
import java.time.LocalDate
import java.time.ZoneId

/** 카카오 일일 사용량은 KST 날짜로 센다 — 앱 Clock 은 UTC 라서 명시적으로 바꾼다 */
object HomeKst {
    val ZONE: ZoneId = ZoneId.of("Asia/Seoul")

    fun today(clock: Clock): LocalDate = clock.instant().atZone(ZONE).toLocalDate()
}
