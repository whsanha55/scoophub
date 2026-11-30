package com.scoophub.global.notify

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class DiscordMarkdownTest {
    private fun convert(html: String): String = DiscordMarkdown.fromTelegramHtml(html)

    @Test
    fun `bold 와 링크는 Discord 마크다운으로 — 링크는 미리보기 끄는 형태`() {
        assertThat(convert("<b>제목</b>\n<a href=\"https://example.com/a?b=1&amp;c=2\">보기</a>"))
            .isEqualTo("**제목**\n[보기](<https://example.com/a?b=1&c=2>)")
    }

    @Test
    fun `마크다운 특수문자는 이스케이프`() {
        assertThat(convert("a_b *c* ~d~ |e| `f` \\g")).isEqualTo("a\\_b \\*c\\* \\~d\\~ \\|e\\| \\`f\\` \\\\g")
    }

    @Test
    fun `HTML 엔티티는 한 번만 되돌린다`() {
        assertThat(convert("A &lt;B&gt; &quot;q&quot; &#39;x&#39; &amp;lt;")).isEqualTo("A <B> \"q\" 'x' &lt;")
    }

    @Test
    fun `숫자 엔티티와 범위 밖 엔티티`() {
        assertThat(convert("&#128512; &#x1F600; &#99999999999;")).isEqualTo("😀 😀 &#99999999999;")
    }

    @Test
    fun `Telegram 전용 태그와 알 수 없는 태그는 제거`() {
        assertThat(convert("<tg-emoji emoji_id=\"1\">x</tg-emoji><span class=\"x\">y</span>")).isEqualTo("xy")
    }

    @Test
    fun `italic underline strike spoiler code 도 대응`() {
        assertThat(convert("<i>i</i><u>u</u><s>s</s><tg-spoiler>?</tg-spoiler><code>a*b</code>"))
            .isEqualTo("*i*__u__~~s~~||?||`a*b`")
    }

    @Test
    fun `마커 안쪽 공백은 바깥으로 보내 렌더링을 보장`() {
        assertThat(convert("<b> 제목 </b>나머지")).isEqualTo("**제목** 나머지")
    }

    @Test
    fun `blockquote 는 Discord 인용문으로`() {
        assertThat(convert("앞<blockquote>줄1\n줄2</blockquote>뒤")).isEqualTo("앞\n> 줄1\n> 줄2\n뒤")
    }

    @Test
    fun `링크 텍스트가 없으면 URL 만 노출`() {
        assertThat(convert("<a href=\"https://e.com\"></a>")).isEqualTo("https://e.com")
    }

    @Test
    fun `닫히지 않은 마커는 닫아 주고 빈 태그는 흔적 없이 제거`() {
        assertThat(convert("<b>제목")).isEqualTo("**제목**")
        assertThat(convert("a<b></b>c")).isEqualTo("ac")
    }

    @Test
    fun `NotifyCard 형식 변환 예`() {
        val html = "<b>📰 기사 제목_1</b>\n" +
            "<a href=\"https://example.com/x\">원문</a> · <a href=\"https://example.com/y\">피드</a>\n" +
            "요약 &amp; 내용 <i>부연</i>"
        assertThat(convert(html)).isEqualTo(
            "**📰 기사 제목\\_1**\n[원문](<https://example.com/x>) · [피드](<https://example.com/y>)\n요약 & 내용 *부연*",
        )
    }
}
