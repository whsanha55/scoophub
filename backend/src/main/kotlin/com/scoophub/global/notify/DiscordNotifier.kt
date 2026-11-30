package com.scoophub.global.notify

import com.scoophub.global.config.ScoophubProperties
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.http.HttpHeaders
import org.springframework.http.MediaType
import org.springframework.stereotype.Component
import org.springframework.web.client.HttpClientErrorException
import org.springframework.web.client.RestClient
import org.springframework.web.client.RestClientResponseException
import tools.jackson.databind.JsonNode

private val log = KotlinLogging.logger {}

/**
 * Discord 봇 API 발신 채널. 라우트의 chat_id = Discord 채널 ID, topic_id = 그 채널의 공개 스레드 ID
 * 로 Telegram 포럼 토픽과 1:1 대응한다. 본문은 [DiscordMarkdown] 으로 변환해 보내며,
 * Discord 는 메시지당 2000자 제한이라 라우터가 묶은 청크도 발신 직전에 줄 단위로 다시 분할한다.
 */
@Component
class DiscordNotifier(
    props: ScoophubProperties,
    restClientBuilder: RestClient.Builder,
) : Notifier {
    override val channel = NotifyChannels.DISCORD

    private val restClient = restClientBuilder
        .baseUrl(props.endpoints.discord)
        .defaultHeader(HttpHeaders.AUTHORIZATION, "Bot ${props.discord.botToken}")
        .defaultHeader(HttpHeaders.USER_AGENT, USER_AGENT)
        .build()

    override fun send(chatId: String, topicId: Long?, message: NotifyMessage) {
        // 스레드가 지정되면 스레드 ID 가 채널 역할을 한다(스레드의 messages 엔드포인트는 스레드에만 쓴다)
        val target = topicId?.toString() ?: chatId
        val markdown = DiscordMarkdown.fromTelegramHtml(message.text)
        split(markdown, MAX_CONTENT).forEach { post(target, it) }
    }

    override fun createTopic(chatId: String, name: String): Long {
        val body = mapOf("name" to name, "type" to PUBLIC_THREAD)
        val response = call("create_thread") {
            restClient.post().uri("/channels/{id}/threads", chatId)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .body(JsonNode::class.java)
        }
        return response?.get("id")?.asString()?.toLongOrNull()
            ?: error("discord create_thread: id missing in response")
    }

    private fun post(target: String, content: String) {
        if (content.isBlank()) return
        // allowed_mentions 를 비워 본문에 들어간 @everyone 등이 실제 멘션으로 터지지 않게 한다
        val body = mapOf("content" to content, "allowed_mentions" to mapOf("parse" to emptyList<String>()))
        var attempt = 0
        while (true) {
            attempt++
            try {
                call("send_message") {
                    restClient.post().uri("/channels/{id}/messages", target)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(body)
                        .retrieve()
                        .body(JsonNode::class.java)
                }
                return
            } catch (e: DiscordApiException) {
                // 429(채널별 5msg/5s 등) 은 응답의 retry_after 초 뒤 재시도
                val retryAfter = if (attempt <= MAX_RETRY) e.retryAfter else null
                if (retryAfter == null) throw e
                log.warn { "discord rate limited - retry in ${retryAfter}s (attempt=$attempt)" }
                Thread.sleep((retryAfter * 1000).toLong().coerceIn(0, MAX_RETRY_SLEEP_MS))
            }
        }
    }

    private class DiscordApiException(message: String, val retryAfter: Double?) : IllegalStateException(message)

    /** Discord 오류 본문은 로그에 남겨야 원인(권한·한도·형식)을 알 수 있어 상태코드와 함께 감싼다 */
    private inline fun <T> call(op: String, block: () -> T): T = try {
        block()
    } catch (e: RestClientResponseException) {
        val retryAfter = if (e is HttpClientErrorException.TooManyRequests) {
            RETRY_AFTER.find(e.responseBodyAsString)?.groupValues?.get(1)?.toDoubleOrNull()
        } else {
            null
        }
        throw DiscordApiException("discord $op failed: ${e.statusCode.value()} ${e.responseBodyAsString.take(200)}", retryAfter)
    }

    companion object {
        /** Discord 메시지 content 상한(자) */
        const val MAX_CONTENT = 2000
        private const val PUBLIC_THREAD = 11
        private const val MAX_RETRY = 2
        private const val MAX_RETRY_SLEEP_MS = 5_000L
        private const val USER_AGENT = "ScoophubBot/1.0 (+https://github.com/whsanha55/scoophub)"
        private val RETRY_AFTER = Regex(""""retry_after"\s*:\s*([0-9.]+)""")

        /** 줄 단위로 이어 붙여 max 자 이하 조각으로 나눈다. 한 줄이 max 를 넘으면 서로게이트 쌍(이모지)을 끊지 않고 자른다 */
        fun split(text: String, max: Int = MAX_CONTENT): List<String> {
            if (text.length <= max) return listOf(text)
            val chunks = mutableListOf<String>()
            val current = StringBuilder()
            for (line in text.split("(?<=\n)")) {
                if (line.length > max) {
                    if (current.isNotEmpty()) {
                        chunks += current.toString()
                        current.setLength(0)
                    }
                    chunks += hardSplit(line, max)
                    continue
                }
                if (current.length + line.length > max) {
                    chunks += current.toString()
                    current.setLength(0)
                }
                current.append(line)
            }
            if (current.isNotEmpty()) chunks += current.toString()
            return chunks
        }

        private fun hardSplit(line: String, max: Int): List<String> {
            val parts = mutableListOf<String>()
            var start = 0
            while (start < line.length) {
                var end = minOf(start + max, line.length)
                // 잘리는 위치가 서로게이트 쌍 가운데면 한 글자 앞에서 자른다
                if (end < line.length && line[end].isLowSurrogate()) end--
                parts += line.substring(start, end)
                start = end
            }
            return parts
        }
    }
}
