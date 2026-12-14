package com.scoophub.home

import com.scoophub.global.config.AsyncConfig
import com.scoophub.global.schedule.config.SchedulingConfig
import com.scoophub.home.config.HomeRefreshConfig
import com.scoophub.home.config.HomeRefreshRunner
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatCode
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.boot.autoconfigure.AutoConfigurations
import org.springframework.boot.autoconfigure.task.TaskExecutionAutoConfiguration
import org.springframework.boot.test.context.assertj.AssertableApplicationContext
import org.springframework.boot.test.context.runner.ApplicationContextRunner
import org.springframework.scheduling.annotation.Async
import org.springframework.stereotype.Component
import java.util.concurrent.CompletableFuture
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executor
import java.util.concurrent.TimeUnit

/**
 * 구간 갱신 전용 실행기 — 스레드 하나(구간은 한 번에 하나씩), 대기열 100, 거절은 예외가 아니라 경고 로그.
 * 그리고 실행기 빈은 Executor 로 보이면 안 된다: 보이면 Spring Boot 가 applicationTaskExecutor 를 만들지 않고 @Async 의 기본 실행기가 바뀐다
 */
class HomeRefreshConfigTest {
    /** 빈과 같은 풀을 같은 방법으로 만들어 감싼다 */
    private val pool = HomeRefreshConfig.newPool()
    private val runner = HomeRefreshRunner(pool)

    @AfterEach
    fun tearDown() {
        runner.close()
    }

    @Test
    fun `스레드 하나에 대기열 100, 스레드 이름은 home-refresh- 로 시작한다`() {
        // given
        val threadName = CompletableFuture<String>()

        // when
        runner.execute { threadName.complete(Thread.currentThread().name) }

        // then
        assertThat(pool.corePoolSize).isEqualTo(1)
        assertThat(pool.maxPoolSize).isEqualTo(1)
        assertThat(pool.queueCapacity).isEqualTo(100)
        assertThat(pool.threadNamePrefix).isEqualTo("home-refresh-")
        assertThat(threadName.get(5, TimeUnit.SECONDS)).startsWith("home-refresh-")
    }

    @Test
    fun `대기열이 가득 차면 거절 예외 대신 작업을 버린다`() {
        // given — 스레드 1개가 잡혀 있고 대기열 100 이 가득 찼다
        val release = CountDownLatch(1)
        runner.execute { release.await() }
        val drained = CountDownLatch(HomeRefreshConfig.QUEUE_CAPACITY)
        repeat(HomeRefreshConfig.QUEUE_CAPACITY) { runner.execute { drained.countDown() } }
        var dropped = false

        // when — 거절 정책이 기본(AbortPolicy) 이면 여기서 거절 예외가 번진다
        assertThatCode { runner.execute { dropped = true } }.doesNotThrowAnyException()

        // then — 대기열이 다 빠질 때까지 버린 작업은 돌지 않는다
        release.countDown()
        assertThat(drained.await(5, TimeUnit.SECONDS)).isTrue()
        assertThat(dropped).isFalse()
    }

    @Test
    fun `홈 갱신 실행기만 있으면 Boot 의 applicationTaskExecutor 는 남아 가상 스레드로 돈다`() {
        // given — Boot 의 작업 실행기 자동 구성과 홈 설정만으로 된 가장 작은 컨텍스트
        runTaskExecutorContext(HomeRefreshConfig::class.java) { context ->
            // when — 홈 실행기 빈이 Executor 로 보이면 자동 구성이 빠진다
            assertThat(context.containsBean("homeRefreshExecutor")).isTrue()
            assertThat(context.containsBean("applicationTaskExecutor"))
                .withFailMessage("applicationTaskExecutor 빈이 없다 — 홈 갱신 실행기가 Executor 빈으로 보인다")
                .isTrue()
            val executor = context.getBean("applicationTaskExecutor", Executor::class.java)
            val onVirtualThread =
                CompletableFuture<Boolean>()
                    .also { future -> executor.execute { future.complete(Thread.currentThread().isVirtual) } }
                    .get(5, TimeUnit.SECONDS)

            // then — 홈 실행기는 Executor 빈에 보이지 않고, 기본 실행기는 가상 스레드를 쓴다
            assertThat(context.getBeanNamesForType(Executor::class.java)).containsExactly("applicationTaskExecutor")
            assertThat(onVirtualThread).isTrue()
        }
    }

    @Test
    fun `홈 갱신 실행기를 등록해도 @Async 의 기본 실행기는 등록 전과 같다`() {
        // given — 앱의 @Async · 스케줄러 설정이 든 컨텍스트에서 @Async 가 실제로 도는 스레드
        val withoutHome = asyncDefaultExecutor()

        // when
        val withHome = asyncDefaultExecutor(HomeRefreshConfig::class.java)

        // then — Executor 빈이 하나 늘면 Spring 이 @Async 에 주는 기본 실행기가 달라진다
        assertThat(withHome).isEqualTo(withoutHome)
    }

    /** 컨텍스트에서 본 @Async 의 기본 실행기 — 보이는 Executor 빈과 실제로 돈 스레드 */
    private data class AsyncDefaultExecutor(
        val executorBeans: List<String>,
        val threadNamePrefix: String,
        val virtual: Boolean,
    )

    /** @Async 메서드가 실제로 도는 스레드를 돌려주는 빈 */
    @Component
    class AsyncProbe {
        @Async
        fun callingThread(): CompletableFuture<Thread> = CompletableFuture.completedFuture(Thread.currentThread())
    }

    private fun asyncDefaultExecutor(vararg configs: Class<*>): AsyncDefaultExecutor {
        lateinit var seen: AsyncDefaultExecutor
        runTaskExecutorContext(AsyncConfig::class.java, SchedulingConfig::class.java, *configs) { context ->
            val thread = context.getBean(AsyncProbe::class.java).callingThread().get(5, TimeUnit.SECONDS)
            seen =
                AsyncDefaultExecutor(
                    executorBeans = context.getBeanNamesForType(Executor::class.java).sorted(),
                    threadNamePrefix = thread.name.replace(Regex("-\\d+$"), ""),
                    virtual = thread.isVirtual,
                )
        }
        return seen
    }

    private fun runTaskExecutorContext(vararg configs: Class<*>, check: (AssertableApplicationContext) -> Unit) {
        ApplicationContextRunner()
            .withConfiguration(AutoConfigurations.of(TaskExecutionAutoConfiguration::class.java))
            .withUserConfiguration(*configs)
            .withPropertyValues("spring.threads.virtual.enabled=true")
            .withBean(AsyncProbe::class.java)
            .run { context ->
                assertThat(context.startupFailure).isNull()
                check(context)
            }
    }
}
