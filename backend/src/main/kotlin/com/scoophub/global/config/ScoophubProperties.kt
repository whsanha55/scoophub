package com.scoophub.global.config

import org.springframework.boot.context.properties.ConfigurationProperties
import java.time.Duration

/** legacy `app/config.py` 대응. env 이름 매핑은 application.yml 의 `scoophub.*` 참고. */
@ConfigurationProperties("scoophub")
data class ScoophubProperties(
    val enableScheduler: Boolean,
    val corsOrigins: List<String>,
    val llm: Llm,
    val auth: Auth,
    val telegram: Telegram,
    val alpaca: Alpaca = Alpaca(),
    val endpoints: Endpoints = Endpoints(),
    val discord: Discord = Discord(),
    val notify: Notify = Notify(),
    val kakao: Kakao = Kakao(),
) {
    /** 발신 토큰이 하나라도 설정된 채널이 있나 — 없으면 알림 파이프라인 전체를 건너뛴다 */
    fun hasNotifyChannel(): Boolean = telegram.botToken.isNotEmpty() || discord.botToken.isNotEmpty()

    /** 외부 API 주소. 운영은 기본값을 쓰고, E2E 는 스텁 서버를 가리킨다 (application-e2e.yml) */
    data class Endpoints(
        val wttr: String = "https://wttr.in",
        val openMeteoAirQuality: String = "https://air-quality-api.open-meteo.com/v1/air-quality",
        val telegram: String = "https://api.telegram.org",
        val discord: String = "https://discord.com/api/v10",
        val googleAuthorize: String = "https://accounts.google.com/o/oauth2/v2/auth",
        val googleToken: String = "https://oauth2.googleapis.com/token",
        val googleUserinfo: String = "https://www.googleapis.com/oauth2/v3/userinfo",
        val ppomppuRss: String = "https://www.ppomppu.co.kr/rss.php?id=ppomppu",
        val zodDeal: String = "https://zod.kr/deal",
    )

    data class Alpaca(
        val apiKey: String = "",
        val apiSecret: String = "",
        /** Market Data API(일봉, 스냅샷, 옵션 체인) */
        val dataUrl: String = "https://data.alpaca.markets",
        /** Trading API(옵션 계약 open interest). live 키면 https://api.alpaca.markets */
        val tradingUrl: String = "https://paper-api.alpaca.markets",
    )

    data class Llm(val apiUrl: String, val apiKey: String, val model: String)

    data class Auth(
        val allowedEmails: Set<String>,
        val superEmails: Set<String>,
        val googleClientId: String,
        val googleClientSecret: String,
        val jwtSecret: String,
        val jwtExpireHours: Long,
        /** 로컬 전용: true 면 인증 건너뛰고 super user 로 통과 */
        val bypass: Boolean,
        val redirectUrl: String,
        val oauthRedirectUri: String,
    )

    data class Telegram(
        val botToken: String,
        /** 자동 토픽 프로비저닝 기본 chat_id. 빈 값이면 자동 라우트 생성 안 함 */
        val defaultChatId: String,
    )

    /** Discord 봇. 토큰이 있어야 channel=discord 라우트로 발신한다 (채팅/스레드 ID 는 라우트의 chat_id/topic_id) */
    data class Discord(
        val botToken: String = "",
        /** 자동 스레드 프로비저닝 기본 채널 ID. 빈 값이면 자동 라우트 생성 안 함 */
        val defaultChannelId: String = "",
    )

    /** 라우트 공통 설정 — 지금은 자동 라우트 생성(provisioner)이 쓰는 기본 채널만 있다 */
    data class Notify(
        val defaultChannel: String = "discord",
    )

    /** 카카오 API — 사는곳 비교가 쓰는 장소·주소 검색, 대중교통 경로, 카카오내비 예상 운행. 키는 세 API 가 같다 */
    data class Kakao(
        val restApiKey: String = "",
        /** 카카오 로컬(장소·주소 검색)과 대중교통 경로 API 호스트 */
        val dapiUrl: String = "https://dapi.kakao.com",
        /** 카카오내비 미래 운행 예측 API 호스트 */
        val naviUrl: String = "https://apis-navi.kakaomobility.com",
        /** 요청 하나당 연결·읽기 timeout. 다리(leg) 하나를 5초 안에 끝내야 한다 */
        val timeout: Duration = Duration.ofSeconds(5),
    )
}
