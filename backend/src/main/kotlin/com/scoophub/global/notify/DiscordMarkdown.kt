package com.scoophub.global.notify

/**
 * NotifyMessage(Telegram HTML) → Discord 마크다운 변환.
 *
 * 카드 본문은 Telegram parse_mode=HTML 을 전제로 만들어지므로 [NotifyMessage] 형식은 그대로 두고
 * 발신 직전에만 바꾼다. 링크는 `[텍스트](<url>)` 형태로 감싸 Discord 의 링크 미리보기(임베드)를 끈다.
 * Telegram 전용 태그(tg-emoji 등)는 알 수 없는 태그와 마찬가지로 제거한다.
 */
object DiscordMarkdown {
    fun fromTelegramHtml(html: String): String = Converter().convert(html)

    private const val BOLD = "**"
    private const val ITALIC = "*"
    private const val UNDERLINE = "__"
    private const val STRIKE = "~~"
    private const val SPOILER = "||"
    private const val CODE = "`"
    private const val PRE = "```"

    private sealed interface Style
    private class Marker(val token: String) : Style
    private class Link(val start: Int, val url: String) : Style

    private val TAG = Regex("</?([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>")
    private val HREF = Regex("""href\s*=\s*"([^"]*)"""")
    private val ENTITY = Regex("&(amp|lt|gt|quot|apos|#\\d+|#x[0-9a-fA-F]+);")
    private val SPECIAL = Regex("""([*_~`|\\])""")

    private class Converter {
        private val out = StringBuilder()
        private val styles = ArrayDeque<Style>()

        /** 여는 마커는 공백 뒤에 붙으면 렌더링이 안 되므로 실제 텍스트가 나올 때까지 미룬다 */
        private val pending = mutableListOf<String>()
        private var quoteDepth = 0

        fun convert(html: String): String {
            var pos = 0
            for (m in TAG.findAll(html)) {
                if (m.range.first > pos) text(html.substring(pos, m.range.first))
                tag(m)
                pos = m.range.last + 1
            }
            text(html.substring(pos))
            // 닫히지 않은 마커를 그대로 두면 글자로 보이므로 닫아 준다
            pending.clear()
            styles.filterIsInstance<Marker>().reversed().forEach { out.append(it.token) }
            return out.toString().trim()
        }

        private fun tag(m: MatchResult) {
            val name = m.groupValues[1].lowercase()
            val closing = m.value.startsWith("</")
            val marker = when (name) {
                "b", "strong" -> BOLD
                "i", "em" -> ITALIC
                "u", "ins" -> UNDERLINE
                "s", "strike", "del" -> STRIKE
                "tg-spoiler" -> SPOILER
                "code" -> CODE
                "pre" -> PRE
                else -> null
            }
            when {
                marker != null -> toggle(closing, marker)
                name == "a" -> if (closing) closeLink() else openLink(HREF.find(m.groupValues[2])?.groupValues?.getOrNull(1).orEmpty())
                name == "br" && !closing -> {
                    flushPending()
                    out.append('\n')
                }
                name == "blockquote" -> quote(closing)
            }
        }

        private fun toggle(closing: Boolean, token: String) {
            if (!closing) {
                styles += Marker(token)
                pending += token
                return
            }
            val idx = styles.indexOfLast { it is Marker && it.token == token }
            if (idx < 0) return
            styles.removeAt(idx)
            // 내용이 없어 아직 마커를 내보내지 않았으면 그냥 취소
            val pendingIdx = pending.indexOfLast { it == token }
            if (pendingIdx >= 0) {
                pending.removeAt(pendingIdx)
                return
            }
            // 닫는 마커 앞이 공백이면 렌더링이 안 되므로 공백을 마커 바깥으로 보낸다
            var tail = ""
            while (out.isNotEmpty() && out.last().isWhitespace()) {
                tail = out.last() + tail
                out.setLength(out.length - 1)
            }
            out.append(token).append(tail)
        }

        private fun openLink(url: String) {
            styles += Link(out.length + pending.sumOf { it.length }, unescape(url))
        }

        private fun closeLink() {
            val idx = styles.indexOfLast { it is Link }
            if (idx < 0) return
            val link = styles.removeAt(idx) as Link
            flushPending()
            val label = out.substring(link.start)
            out.setLength(link.start)
            if (label.isBlank()) {
                // 링크 텍스트가 없으면 URL 만 노출
                out.append(link.url)
                return
            }
            out.append('[').append(label).append("](<").append(link.url).append(">)")
        }

        private fun quote(closing: Boolean) {
            flushPending()
            if (out.isNotEmpty() && out.last() != '\n') out.append('\n')
            if (closing) {
                quoteDepth = (quoteDepth - 1).coerceAtLeast(0)
                return
            }
            quoteDepth++
            out.append("> ")
        }

        private fun text(raw: String) {
            val plain = unescape(raw)
            if (plain.isEmpty()) return
            if (styles.any { it is Marker && it.token.startsWith(CODE) }) {
                // 코드는 마크다운을 적용하지 않으므로 이스케이프 없이 그대로 둔다
                flushPending()
                out.append(plain)
                return
            }
            val lead = plain.takeWhile { it.isWhitespace() }
            out.append(lead)
            val body = plain.drop(lead.length)
            if (body.isEmpty()) return
            flushPending()
            out.append(escape(body))
        }

        private fun flushPending() {
            out.append(pending.joinToString(""))
            pending.clear()
        }

        private fun escape(s: String): String {
            var body = SPECIAL.replace(s) { "\\${it.groupValues[1]}" }
            if (quoteDepth > 0) body = body.replace("\n", "\n> ")
            return body
        }

        private fun unescape(s: String): String {
            if ('&' !in s) return s
            return ENTITY.replace(s) { m ->
                when (val e = m.groupValues[1]) {
                    "amp" -> "&"
                    "lt" -> "<"
                    "gt" -> ">"
                    "quot" -> "\""
                    "apos" -> "'"
                    // &#128512; / &#x1F600; — 코드포인트 → 서로게이트 쌍 포함 문자열. 범위를 벗어나면 원문 유지
                    else -> e.substring(if (e.startsWith("#x")) 2 else 1)
                        .toIntOrNull(if (e.startsWith("#x")) 16 else 10)
                        ?.takeIf { Character.isValidCodePoint(it) }
                        ?.let { String(Character.toChars(it)) } ?: m.value
                }
            }
        }
    }
}
