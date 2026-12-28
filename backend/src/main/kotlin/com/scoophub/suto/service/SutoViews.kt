package com.scoophub.suto.service

import com.scoophub.suto.dto.SutoItemResponse
import com.scoophub.suto.dto.SutoStatResponse
import com.scoophub.suto.dto.SutoViewResponse
import tools.jackson.databind.JsonNode
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import java.util.Locale

/** 보기 하나: 칩 글자와 그 보기에 드는 항목 */
class SutoView(val key: String, val label: String, val matches: (SutoItemResponse) -> Boolean)

/**
 * 보드마다 보기(첫째가 기본)와 요약 숫자. 보드 전체를 봐야 하는 숫자는 여기서만 센다.
 * 화면은 받은 보기 안에서만 2차 필터와 그 칩 건수를 센다.
 * data 의 날짜는 "YYYY-MM-DD" 문자열이라 문자열로 비교한다.
 */
object SutoViews {
    const val LEDGER = "suto"
    private const val DATE = "date"
    private const val LINE2 = "line2"
    private const val TRAVEL = "travel"
    private const val HOUSING = "housing"

    private const val ALL = "all"
    private const val ETC = "etc"
    private const val PASS = "패스"

    private val LEDGER_STATUSES = listOf("후보", "응모완료", "넘김", "보류", "폰 대기", "확인 필요", "당첨", "낙첨", "확인 불가", "버림")

    // 버림은 전체 보기에 섞지 않고 버림 보기·상태 칩으로만 본다
    private const val DROPPED = "버림"

    // 응모한 건(발표 결과와 상관없이)
    private val DONE = listOf("응모완료", "확인 필요", "당첨", "낙첨", "확인 불가")

    // 발표일이 없으면 마감 + 14일로 추정(화면 ledger.ts 의 ann 과 같게)
    private const val RESULT_EST_DAYS = 14L
    private val HOUSING_SECS = listOf("apt" to "무순위 청약", "sale" to "일반분양", "pub" to "공공")
    private val METRO = listOf("서울", "경기", "인천")
    private const val WEEK_DAYS = 6L
    private const val LINE2_SOON_DAYS = 7L
    private const val LINE2_LEVELS = "상·중"
    private val MAN = BigDecimal(10_000)

    // 항목 번호 검색어: "757801", "#757801", 화면의 번호를 눌러 복사한 "[suto #757801] 제목"
    private val ITEM_ID = Regex("""#?(\d+)|\[suto #(\d+)].*""")

    /** 공개 조회는 표시가 없어 표시로 나누는 보드는 '전체' 하나다 */
    fun viewsOf(board: String, owner: Boolean, today: LocalDate): List<SutoView> {
        val t = today.toString()
        return when (board) {
            LEDGER -> ledgerViews(t, today.minusDays(RESULT_EST_DAYS).toString())

            DATE -> markViews(owner, listOf(unmarked()), listOf("관심", "봇 신청", "신청함", "확정", "다녀옴", PASS))

            LINE2 -> markViews(owner, listOf(notPass(), unmarked()), listOf("가볼래", "다녀옴", PASS))

            TRAVEL -> markViews(owner, listOf(notPass()), listOf("관심", "예약함", PASS))

            HOUSING -> HOUSING_SECS.map { (sec, label) -> SutoView(sec, label) { it.category == sec } } +
                SutoView(ETC, "기타") { item -> HOUSING_SECS.none { it.first == item.category } }

            else -> listOf(SutoView(ALL, "전체") { true })
        }
    }

    /** 기타(어느 칸에도 안 드는 항목)는 있을 때만 칩으로 보인다 */
    fun countViews(
        views: List<SutoView>,
        items: List<SutoItemResponse>,
        isGone: (SutoItemResponse) -> Boolean = { false },
    ): List<SutoViewResponse> = views
        .map { view ->
            val matched = items.filter(view.matches)
            val live = if (view.key == PASS) matched.size else matched.count { !isGone(it) }
            SutoViewResponse(view.key, view.label, matched.size, live)
        }
        .filter { it.key != ETC || it.count > 0 }

    /** 화면이 기본으로 숨기는 항목(데이트의 지난 것·패스). 다른 보드는 없다 */
    fun isGone(board: String, item: SutoItemResponse, today: LocalDate): Boolean =
        board == DATE && isDateGone(item, today.toString())

    /** 마감 지난 후보·버림과 오너가 버린 건(다시 볼 대상이 아님)은 장부에서 숨긴다 */
    fun isLedgerVisible(item: SutoItemResponse, today: LocalDate): Boolean {
        val status = item.data.str("status")
        val end = item.data.str("end")
        val isOver = status in listOf("후보", DROPPED) && end.isNotEmpty() && end < today.toString()
        return !isOver && !(status == DROPPED && "오너" in item.data.str("what"))
    }

    /** 응모 장부 상태 칩 건수(여러 개 골라 status= 로 조회) */
    fun ledgerStatuses(items: List<SutoItemResponse>): List<SutoViewResponse> =
        LEDGER_STATUSES.map { s -> SutoViewResponse(s, s, items.count { it.data.str("status") == s }) }

    fun hasLedgerStatus(item: SutoItemResponse, statuses: List<String>): Boolean = item.data.str("status") in statuses

    /** 장부 검색: 상태·기간과 상관없이 상태가 있는 행 전체에서. 항목 번호는 정확히 같을 때만, 상태가 없는 행도 찾는다 */
    fun isLedgerFound(item: SutoItemResponse, q: String): Boolean {
        val needle = q.trim().lowercase()
        val id = ITEM_ID.matchEntire(needle)?.groupValues?.drop(1)?.firstOrNull { it.isNotEmpty() }
        if (id == item.id.toString()) return true
        val text = listOf(item.title, item.data.str("host"), item.data.str("prize"), item.data.str("what"))
        return item.data.str("status") in LEDGER_STATUSES && text.joinToString(" ").lowercase().contains(needle)
    }

    fun statsOf(
        board: String,
        items: List<SutoItemResponse>,
        owner: Boolean,
        today: LocalDate,
    ): List<SutoStatResponse> = when (board) {
        LEDGER -> ledgerStats(items, today)
        DATE -> dateStats(items, owner, today)
        LINE2 -> line2Stats(items, owner, today)
        TRAVEL -> travelStats(items)
        HOUSING -> housingStats(items, owner)
        else -> emptyList()
    }

    private fun ledgerViews(today: String, estEnd: String): List<SutoView> {
        val status = { item: SutoItemResponse -> item.data.str("status") }
        val ask = { key: String, label: String ->
            SutoView(key, label) { status(it) == "확인 필요" && askKind(it) == label }
        }
        return listOf(
            SutoView("todo", "오너 할 일") {
                val end = it.data.str("end")
                status(it) in listOf("넘김", "보류") && (end.isEmpty() || end >= today)
            },
            SutoView("rtoday", "오늘 발표") { status(it) in DONE && it.data.str("result") == today },
            // DM 발표 = 개별 연락이라 봇이 찾지 않는 건. 오너가 연락을 기다린다
            SutoView("wait", "당첨 대기") {
                status(it) == "응모완료" && it.data.path("win").str("state") in listOf("", "DM 발표")
            },
            ask("wonask", "당첨 확인"),
            ask("suspect", "의심"),
            SutoView("unseen", "미발표") {
                (status(it) == "확인 필요" && askKind(it) == "미발표") ||
                    (status(it) == "응모완료" && isResultOver(it, today, estEnd))
            },
            SutoView("win", "당첨") { status(it) == "당첨" },
            SutoView("lost", "낙첨") { status(it) == "낙첨" },
            SutoView("cand", "후보") { status(it) == "후보" },
            SutoView("drop", DROPPED) { status(it) == DROPPED },
            SutoView(ALL, "전체") { status(it) in LEDGER_STATUSES && status(it) != DROPPED },
            SutoView(ETC, "기타") { status(it) !in LEDGER_STATUSES },
        )
    }

    // 장부 상태 "확인 필요"는 봇 판정(data.win.state)으로 화면에서만 나눈다(docs/suto-contract.md)
    private fun askKind(item: SutoItemResponse): String = when (item.data.path("win").str("state")) {
        "당첨 확인 요청" -> "당첨 확인"
        "의심" -> "의심"
        else -> "미발표"
    }

    // 봇 판정 없이 발표일(없으면 추정일)이 지났나. 추정일이 오늘보다 앞 = 마감이 estEnd(오늘 - 14일)보다 앞
    private fun isResultOver(item: SutoItemResponse, today: String, estEnd: String): Boolean {
        val result = item.data.str("result")
        val end = item.data.str("end")
        val isOver = if (result.isNotEmpty()) result < today else end.isNotEmpty() && end < estEnd
        return isOver && item.data.path("win").str("state").isEmpty()
    }

    private fun markViews(owner: Boolean, first: List<SutoView>, statuses: List<String>): List<SutoView> {
        val all = SutoView(ALL, "전체") { true }
        if (!owner) return listOf(all)
        return first + statuses.map { s -> SutoView(s, s) { markOf(it) == s } } + all
    }

    private fun unmarked() = SutoView("unmarked", "표시 안 함") { markOf(it).isEmpty() }

    private fun notPass() = SutoView("active", "패스 빼고") { markOf(it) != PASS }

    private fun ledgerStats(items: List<SutoItemResponse>, today: LocalDate): List<SutoStatResponse> {
        val days = items.filter { it.data.str("status") in DONE }.map { it.data.str("at").take(10) }
        val weekStart = today.minusDays(WEEK_DAYS).toString()
        return listOf(
            stat("응모 오늘", days.count { it == today.toString() }),
            stat("7일", days.count { it >= weekStart }),
            stat("전체", days.size),
        )
    }

    private fun dateStats(items: List<SutoItemResponse>, owner: Boolean, today: LocalDate): List<SutoStatResponse> {
        val t = today.toString()
        val weekEnd = today.plusDays(WEEK_DAYS).toString()
        val soon = items.count {
            val applyEnd = it.data.str("applyEnd")
            applyEnd.isNotEmpty() && applyEnd >= t && applyEnd <= weekEnd && markOf(it) != PASS
        }
        val free = items.count { it.data.flag("free") && !isDateGone(it, t) }
        val mine = items.count { markOf(it) in listOf("관심", "봇 신청", "신청함", "확정") }
        return listOf(stat("7일 안 신청 마감", soon), stat("무료 행사", free)) +
            if (owner) listOf(stat("관심·신청", mine)) else emptyList()
    }

    // 지난 것: 패스, 방문 끝 지남, 신청 마감 지났는데 신청·확정·다녀옴이 아님
    private fun isDateGone(item: SutoItemResponse, today: String): Boolean {
        val mark = markOf(item)
        val visitEnd = item.data.str("visitEnd")
        val applyEnd = item.data.str("applyEnd")
        return mark == PASS ||
            (visitEnd.isNotEmpty() && visitEnd < today) ||
            (applyEnd.isNotEmpty() && applyEnd < today && mark !in listOf("신청함", "확정", "다녀옴"))
    }

    // 오늘 저녁·7일 안 종료는 숨김 아닌 것 중 기본 등급(상·중) 기준
    private fun line2Stats(items: List<SutoItemResponse>, owner: Boolean, today: LocalDate): List<SutoStatResponse> {
        val t = today.toString()
        val ended = { item: SutoItemResponse -> item.endDate?.isBefore(today) == true }
        val live = items.filter {
            markOf(it) != PASS && !ended(it) &&
                LINE2_LEVELS.contains(it.data.str("lv").ifEmpty { "중" })
        }
        val weekday = today.dayOfWeek !in listOf(DayOfWeek.SATURDAY, DayOfWeek.SUNDAY)
        val tonight = live.count {
            val onDay =
                (it.startDate == null || it.startDate.toString() <= t) &&
                    (it.endDate == null || t <= it.endDate.toString())
            onDay && it.data.flag(if (weekday) "wkEve" else "wkend")
        }
        val soon = live.count { item ->
            item.endDate?.let { ChronoUnit.DAYS.between(today, it) <= LINE2_SOON_DAYS } ==
                true
        }
        val going = items.count { markOf(it) == "가볼래" && !ended(it) }
        return listOf(stat("오늘 저녁 가능", tonight), stat("7일 안 종료", soon)) +
            if (owner) listOf(stat("가볼래", going)) else emptyList()
    }

    // 1인가·출발일이 있는 항목만 상품(ext_key 의 마지막 '|' 앞)으로 묶는다
    private fun travelStats(items: List<SutoItemResponse>): List<SutoStatResponse> {
        val deps = items.filter { it.startDate != null && it.data.path("price1").isNumber }
        val products = deps.map { it.extKey.substringBeforeLast('|').ifEmpty { it.extKey } }.distinct()
        val lowest = deps.minOfOrNull { it.data.path("price1").asLong() }
        return listOf(
            stat("상품", products.size),
            stat("출발일", deps.size),
            SutoStatResponse("최저 1인", lowest?.let(::formatMan) ?: "–"),
        )
    }

    // 알림 대상(ok)은 오너 조회에만 있다
    private fun housingStats(items: List<SutoItemResponse>, owner: Boolean): List<SutoStatResponse> {
        val metroApt = items.count { it.category == "apt" && it.area in METRO }
        val ok = { sec: String -> items.count { it.category == sec && it.data.flag("ok") } }
        return listOf(stat("수도권 무순위 접수 예정", metroApt)) +
            if (owner) listOf(stat("일반분양 알림 대상", ok("sale")), stat("공공 알림 대상", ok("pub"))) else emptyList()
    }

    private fun markOf(item: SutoItemResponse): String = item.mark?.status.orEmpty()

    private fun stat(label: String, count: Int) = SutoStatResponse(label, String.format(Locale.ROOT, "%,d", count))

    // 312000 → "31.2만"
    private fun formatMan(won: Long): String =
        BigDecimal(won).divide(MAN, 1, RoundingMode.HALF_UP).stripTrailingZeros().toPlainString() + "만"

    private fun JsonNode.str(key: String): String = path(key).let {
        if (it.isString ||
            it.isNumber
        ) {
            it.asString()
        } else {
            ""
        }
    }

    private fun JsonNode.flag(key: String): Boolean = path(key).let { it.isBoolean && it.asBoolean() }
}
