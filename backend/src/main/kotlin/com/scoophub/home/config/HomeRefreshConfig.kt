package com.scoophub.home.config

import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor

private val log = KotlinLogging.logger {}

/**
 * 노트 변경 뒤 구간 갱신 전용 실행기 (HomeNoteFacade). 스레드 하나라 구간은 한 번에 하나씩 잰다 — 카카오를 동시에 부르지 않는다.
 * 대기열이 가득 차면 예외 대신 경고 로그만 남긴다: 갱신은 요청을 느리게 할 수 없는 부가 작업이고, 빠진 구간은 "지금 측정"으로 다시 잰다
 *
 * 풀을 Executor 타입 빈으로 등록하지 않는다 — Executor 빈이 하나라도 있으면 Spring Boot 가 applicationTaskExecutor 를 만들지 않고
 * (TaskExecutorConfigurations 의 @ConditionalOnMissingBean(Executor.class)), 그러면 @Async 가 쓰는 기본 실행기가 바뀐다.
 * 그래서 풀은 [HomeRefreshRunner] 로 감싸고 빈도 그 타입으로 등록한다
 */
@Configuration(proxyBeanMethods = false)
class HomeRefreshConfig {

    @Bean(destroyMethod = "close")
    fun homeRefreshExecutor(): HomeRefreshRunner = HomeRefreshRunner(newPool())

    companion object {
        const val QUEUE_CAPACITY = 100
        const val THREAD_NAME_PREFIX = "home-refresh-"

        private const val POOL_SIZE = 1
        private const val SHUTDOWN_WAIT_SECONDS = 30

        /** 갱신용 스레드 풀 — 빈으로 내놓지 않고 [HomeRefreshRunner] 하나만 쓴다 */
        internal fun newPool(): ThreadPoolTaskExecutor = ThreadPoolTaskExecutor().apply {
            setCorePoolSize(POOL_SIZE)
            setMaxPoolSize(POOL_SIZE)
            setQueueCapacity(QUEUE_CAPACITY)
            setThreadNamePrefix(THREAD_NAME_PREFIX)
            setRejectedExecutionHandler { task, _ ->
                // task 는 HomeNoteFacade 의 갱신 작업이라 toString 에 구간 id 만 들어 있다
                log.warn { "home leg refresh dropped — queue is full ($QUEUE_CAPACITY). $task" }
            }
            // 앱을 내릴 때 돌고 있던 갱신은 끝낸다 (자차 구간 하나가 최대 10 회 부른다)
            setWaitForTasksToCompleteOnShutdown(true)
            setAwaitTerminationSeconds(SHUTDOWN_WAIT_SECONDS)
            // 빈이 아니라 초기화를 직접 부른다
            initialize()
        }
    }
}
