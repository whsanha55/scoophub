package com.scoophub.home.config

import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor

/**
 * 구간 갱신 작업을 [HomeRefreshConfig] 의 스레드 풀 하나에 순서대로 맡기는 실행기.
 *
 * 풀을 Executor 로 내놓지 않는다: Executor 타입 빈이 하나라도 있으면 Spring Boot 가 applicationTaskExecutor 를 만들지 않아
 * 기존 @Async 의 기본 실행기가 바뀐다. 홈 갱신에 필요한 건 [execute] 하나라 이 타입으로 감싼다 (HomeRefreshConfigTest 가 지킨다)
 */
class HomeRefreshRunner(private val pool: ThreadPoolTaskExecutor) : AutoCloseable {

    /** 갱신 하나를 넘기고 바로 돌아온다 — 대기열이 가득 차면 풀이 작업을 버리고 경고 로그만 남긴다 */
    fun execute(task: Runnable) = pool.execute(task)

    /** 컨텍스트가 내려갈 때 — 진행 중인 갱신은 끝까지 돌고 닫힌다 */
    override fun close() = pool.shutdown()
}
