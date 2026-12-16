package com.scoophub.home.vo

import java.time.Clock
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/** 카카오 일일 사용량은 KST 날짜로 센다 — 앱 Clock 은 UTC 라서 명시적으로 바꾼다 */
object HomeKst {
    val ZONE: ZoneId = ZoneId.of("Asia/Seoul")

    /** 초까지 고정적인 KST 오프셋의 ISO-8601 — "2026-12-15T07:30:00+09:00". OffsetDateTime.toString 은 초가 0이면 생략해서 쓰지 않는다 */
    private val ISO_KST: DateTimeFormatter = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ssxxx")

    fun today(clock: Clock): LocalDate = clock.instant().atZone(ZONE).toLocalDate()

    fun isoKst(instant: Instant): String = ISO_KST.format(instant.atZone(ZONE))
}
