package com.scoophub.home

import com.scoophub.home.config.HomeRefreshConfig
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatCode
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import java.util.concurrent.CompletableFuture
import java.util.concurrent.CountDownLatch
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit

/** 구간 갱신 전용 실행기 — 스레드 하나(구간은 한 번에 하나씩), 대기열 100, 거절은 예외가 아니라 경고 로그 */
class HomeRefreshConfigTest {
    private val executor = HomeRefreshConfig().homeRefreshExecutor().apply { initialize() }

    @AfterEach
    fun tearDown() {
        executor.shutdown()
    }

    @Test
    fun `스레드 하나에 대기열 100, 스레드 이름은 home-refresh- 로 시작한다`() {
        // given
        val threadName = CompletableFuture<String>()

        // when
        executor.execute { threadName.complete(Thread.currentThread().name) }

        // then
        assertThat(executor.corePoolSize).isEqualTo(1)
        assertThat(executor.maxPoolSize).isEqualTo(1)
        assertThat(executor.queueCapacity).isEqualTo(100)
        assertThat(executor.threadNamePrefix).isEqualTo("home-refresh-")
        assertThat(threadName.get(5, TimeUnit.SECONDS)).startsWith("home-refresh-")
    }

    @Test
    fun `대기열이 가득 차면 거절 예외 대신 작업을 버린다`() {
        // given — 스레드 1개가 잡혀 있고 대기열 100 이 가득 찼다
        val release = CountDownLatch(1)
        executor.execute { release.await() }
        val last = executor.submit {}
        repeat(HomeRefreshConfig.QUEUE_CAPACITY - 1) { executor.execute {} }
        var dropped = false

        // when — 거절 정책이 기본(AbortPolicy) 이면 여기서 RejectedExecutionException 이 번진다
        assertThatCode { executor.execute { dropped = true } }.doesNotThrowAnyException()

        // then — 실행기의 거절 정책이 기본이 아니고, 대기열이 빠지기 전까지 버린 작업은 돌지 않는다
        assertThat(executor.threadPoolExecutor.rejectedExecutionHandler)
            .isNotInstanceOf(ThreadPoolExecutor.AbortPolicy::class.java)
        release.countDown()
        last.get(5, TimeUnit.SECONDS)
        assertThat(dropped).isFalse()
    }
}
