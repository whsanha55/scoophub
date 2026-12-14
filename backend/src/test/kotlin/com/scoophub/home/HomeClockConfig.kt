package com.scoophub.home

import org.springframework.boot.test.context.TestConfiguration
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Primary
import java.time.Clock
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset

/**
 * 테스트용 시계 — 고정하지 않으면 실제 시계처럼 흐른다.
 * JWT 검증은 실제 시계를 보므로 토큰을 쓰는 API 테스트는 고정하지 않고, 서비스·잡 테스트만 [fix] 로 고정한다
 */
class MutableClock : Clock() {
    @Volatile
    private var fixedAt: Instant? = null

    override fun getZone(): ZoneId = ZoneOffset.UTC

    override fun withZone(zone: ZoneId): Clock = this

    override fun instant(): Instant = fixedAt ?: Clock.systemUTC().instant()

    fun fix(instant: Instant) {
        fixedAt = instant
    }

    fun flow() {
        fixedAt = null
    }
}

/** 사는곳 비교 테스트 공통 설정 — 앱 Clock 대신 [MutableClock] 을 기본 빈으로 둔다 */
@TestConfiguration(proxyBeanMethods = false)
class HomeClockConfig {

    @Bean
    @Primary
    fun mutableClock(): MutableClock = MutableClock()
}
