package com.scoophub.global.notify

import com.scoophub.global.config.ScoophubProperties
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.context.properties.EnableConfigurationProperties
import org.springframework.boot.restclient.test.autoconfigure.RestClientTest
import org.springframework.http.HttpMethod
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.test.web.client.ExpectedCount.times
import org.springframework.test.web.client.MockRestServiceServer
import org.springframework.test.web.client.match.MockRestRequestMatchers.header
import org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath
import org.springframework.test.web.client.match.MockRestRequestMatchers.method
import org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo
import org.springframework.test.web.client.response.MockRestResponseCreators.withStatus
import org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess

/** Discord REST(v10) 스텁으로 발신/스레드 생성/분할/429 재시도 검증 */
@RestClientTest(DiscordNotifier::class, properties = ["scoophub.discord.bot-token=tok"])
@EnableConfigurationProperties(ScoophubProperties::class)
class DiscordNotifierTest @Autowired constructor(
    private val notifier: DiscordNotifier,
    private val server: MockRestServiceServer,
) {
    private val messages = "https://discord.com/api/v10/channels/123/messages"

    @Test
    fun `send 는 content 에 Discord 마크다운을 담아 호출`() {
        // given
        server.expect(requestTo(messages))
            .andExpect(method(HttpMethod.POST))
            .andExpect(header("Authorization", "Bot tok"))
            .andExpect(jsonPath("$.content").value("**hi** [보기](<https://x.y/z>)"))
            .andExpect(jsonPath("$.allowed_mentions.parse").isEmpty)
            .andRespond(withSuccess("""{"id":"1"}""", MediaType.APPLICATION_JSON))

        // when
        notifier.send("123", null, NotifyMessage("<b>hi</b> <a href=\"https://x.y/z\">보기</a>"))

        // then
        server.verify()
    }

    @Test
    fun `topic_id(스레드) 가 있으면 스레드 채널로 발신`() {
        // given
        server.expect(requestTo("https://discord.com/api/v10/channels/456/messages"))
            .andRespond(withSuccess("""{"id":"1"}""", MediaType.APPLICATION_JSON))

        // when
        notifier.send("123", 456, NotifyMessage("hi"))

        // then
        server.verify()
    }

    @Test
    fun `429 은 retry_after 뒤 재시도`() {
        // given
        val limited = withStatus(HttpStatus.TOO_MANY_REQUESTS)
            .contentType(MediaType.APPLICATION_JSON)
            .body("""{"retry_after": 0.01}""")
        server.expect(requestTo(messages)).andRespond(limited)
        server.expect(requestTo(messages)).andRespond(withSuccess("""{"id":"1"}""", MediaType.APPLICATION_JSON))

        // when
        notifier.send("123", null, NotifyMessage("hi"))

        // then
        server.verify()
    }

    @Test
    fun `429 재시도 소진 후 예외 — 상태코드와 본문 포함`() {
        // given
        val limited = withStatus(HttpStatus.TOO_MANY_REQUESTS)
            .contentType(MediaType.APPLICATION_JSON)
            .body("""{"retry_after": 0.01, "message": "slow down"}""")
        repeat(3) { server.expect(requestTo(messages)).andRespond(limited) }

        // when & then
        assertThatThrownBy { notifier.send("123", null, NotifyMessage("hi")) }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining("429")
            .hasMessageContaining("slow down")
        server.verify()
    }

    @Test
    fun `기타 오류는 상태코드와 본문을 담아 예외`() {
        // given
        server.expect(requestTo(messages))
            .andRespond(
                withStatus(HttpStatus.FORBIDDEN)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body("""{"message":"Missing Permissions"}"""),
            )

        // when & then
        assertThatThrownBy { notifier.send("123", null, NotifyMessage("hi")) }
            .hasMessageContaining("403")
            .hasMessageContaining("Missing Permissions")
        server.verify()
    }

    @Test
    fun `createTopic 는 공개 스레드를 만들고 id 반환`() {
        // given
        server.expect(requestTo("https://discord.com/api/v10/channels/123/threads"))
            .andExpect(method(HttpMethod.POST))
            .andExpect(jsonPath("$.name").value("📰 뉴스"))
            .andExpect(jsonPath("$.type").value(11))
            .andRespond(withSuccess("""{"id":"789","name":"x"}""", MediaType.APPLICATION_JSON))

        // when
        val topicId = notifier.createTopic("123", "📰 뉴스")

        // then
        assertThat(topicId).isEqualTo(789)
        server.verify()
    }

    @Test
    fun `2000자 초과는 줄 단위로 분할 발신`() {
        // given — 줄 100자 × 45 = 4500자 → 2000 + 2000 + 500
        val text = ("a".repeat(99) + "\n").repeat(45)
        server.expect(times(3), requestTo(messages)).andRespond(withSuccess("""{"id":"1"}""", MediaType.APPLICATION_JSON))

        // when
        notifier.send("123", null, NotifyMessage(text))

        // then
        server.verify()
    }

    @Test
    fun `split 헬퍼 — 줄 경계 우선, 서로게이트 쌍 보호`() {
        assertThat(DiscordNotifier.split("short")).containsExactly("short")

        val lines = ("b".repeat(99) + "\n").repeat(45)
        val parts = DiscordNotifier.split(lines)
        assertThat(parts).hasSize(3)
        assertThat(parts.map { it.length }).containsExactly(2000, 2000, 500)
        assertThat(parts.joinToString("")).isEqualTo(lines)

        // 홀수 오프셋이라 2000 자 경계가 서로게이트 쌍 가운데 걸리는 경우
        val emoji = "x" + "😀".repeat(1500)
        val emojiParts = DiscordNotifier.split(emoji)
        assertThat(emojiParts).allSatisfy { assertThat(it.length).isLessThanOrEqualTo(2000) }
        assertThat(emojiParts.joinToString("")).isEqualTo(emoji)
        assertThat(emojiParts[0].last().isHighSurrogate()).isFalse()
        assertThat(emojiParts[1].first().isHighSurrogate()).isTrue()
    }
}
