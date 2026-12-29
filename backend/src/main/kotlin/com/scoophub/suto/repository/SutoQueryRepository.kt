package com.scoophub.suto.repository

import com.scoophub.suto.vo.SutoBoardRow
import com.scoophub.suto.vo.SutoErrorRow
import com.scoophub.suto.vo.SutoHistoryRow
import com.scoophub.suto.vo.SutoItemCreate
import com.scoophub.suto.vo.SutoItemPatch
import com.scoophub.suto.vo.SutoItemRow
import com.scoophub.suto.vo.SutoMarkRow
import com.scoophub.suto.vo.SutoSettingRow
import com.scoophub.suto.vo.TravelBase
import org.springframework.jdbc.core.RowMapper
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Repository
import java.sql.Date
import java.sql.ResultSet
import java.time.LocalDate
import java.time.YearMonth

/**
 * suto_ 표 접근. 공개 조회는 suto_item_public 뷰만 읽고, suto_item·suto_item_mark 는 오너 조회에서만 읽는다.
 * 웹 쓰기도 컬럼 단위 UPDATE 와 data || patch 만 쓴다(자동화와 같은 행을 통째로 덮지 않게).
 */
@Repository
class SutoQueryRepository(private val jdbcClient: JdbcClient) {

    fun findPublicBoards(): List<SutoBoardRow> = jdbcClient.sql(
        """
        SELECT b.*, 0 AS error_count
        FROM suto_board b
        WHERE b.is_public
            AND NOT b.hidden
        ORDER BY b.sort, b.board
        """,
    ).query(boardMapper).list()

    fun findAllBoards(): List<SutoBoardRow> = jdbcClient.sql(
        """
        SELECT b.*, (
            SELECT COUNT(*)
            FROM suto_board_error e
            WHERE e.board = b.board
                AND (b.updated_at IS NULL OR e.occurred_at >= b.updated_at)
        ) AS error_count
        FROM suto_board b
        ORDER BY b.sort, b.board
        """,
    ).query(boardMapper).list()

    fun findBoard(board: String): SutoBoardRow? = findAllBoards().firstOrNull { it.board == board }

    /**
     * 보드 항목. 만료(end_date < today)와 숨긴 항목(removed_at)은 빼고, month 는 start_date 의 달,
     * base 는 여행 1인가(data.price1) 상한. 숫자가 아닌·없는 price1 은 거르지 않는다.
     */
    fun findItems(
        board: String,
        today: LocalDate,
        month: YearMonth?,
        base: TravelBase?,
        owner: Boolean,
    ): List<SutoItemRow> {
        val sql = StringBuilder(if (owner) OWNER_ITEM_SELECT else PUBLIC_ITEM_SELECT)
        sql.append(
            """
            WHERE i.board = :board
                AND (i.end_date IS NULL OR i.end_date >= :today)
            """,
        )
        if (owner) sql.append(" AND i.removed_at IS NULL")
        if (month != null) sql.append(" AND i.start_date >= :monthStart AND i.start_date < :monthEnd")
        // 1인가를 모르는 항목(웹에서 직접 넣은 항목 등)은 상한으로 거르지 않는다
        if (base != null) sql.append(" AND ($TRAVEL_PRICE1 IS NULL OR $TRAVEL_PRICE1 <= $TRAVEL_CAP)")
        sql.append(" ORDER BY i.start_date NULLS LAST, i.id")

        var spec = jdbcClient.sql(sql.toString())
            .param("board", board)
            .param("today", Date.valueOf(today))
        if (month != null) {
            spec = spec.param("monthStart", Date.valueOf(month.atDay(1)))
                .param("monthEnd", Date.valueOf(month.plusMonths(1).atDay(1)))
        }
        if (base != null) spec = spec.param("flight", base.flight).param("room", base.room)
        return spec.query(if (owner) ownerItemMapper else publicItemMapper).list()
    }

    fun findItem(id: Long): SutoItemRow? =
        jdbcClient.sql("$OWNER_ITEM_SELECT WHERE i.id = :id AND i.removed_at IS NULL")
            .param("id", id)
            .query(ownerItemMapper)
            .optional()
            .orElse(null)

    /** 항목 변경 이력, 최신부터 */
    fun findHistory(itemId: Long): List<SutoHistoryRow> = jdbcClient.sql(
        """
        SELECT changed_at, changed_by, before::text AS before, after::text AS after
        FROM suto_item_history
        WHERE item_id = :id
        ORDER BY changed_at DESC, id DESC
        """,
    ).param("id", itemId).query { rs, _ ->
        SutoHistoryRow(
            changedAt = rs.getTimestamp("changed_at").toInstant(),
            changedBy = rs.getString("changed_by"),
            before = rs.getString("before"),
            after = rs.getString("after"),
        )
    }.list()

    fun findSettings(board: String, publicOnly: Boolean): List<SutoSettingRow> = jdbcClient.sql(
        """
        SELECT key, value, is_public, keep_history, updated_at
        FROM suto_board_setting
        WHERE board = :board
        ${if (publicOnly) "AND is_public" else ""}
        ORDER BY key
        """,
    ).param("board", board).query(settingMapper).list()

    fun findErrorsSinceLastRun(board: String, limit: Int): List<SutoErrorRow> = jdbcClient.sql(
        """
        SELECT e.id, e.source, e.message, e.occurred_at
        FROM suto_board_error e
        JOIN suto_board b ON b.board = e.board
        WHERE e.board = :board
            AND (b.updated_at IS NULL OR e.occurred_at >= b.updated_at)
        ORDER BY e.occurred_at DESC, e.id DESC
        LIMIT :limit
        """,
    ).param("board", board).param("limit", limit).query { rs, _ ->
        SutoErrorRow(
            id = rs.getLong("id"),
            source = rs.getString("source"),
            message = rs.getString("message"),
            occurredAt = rs.getTimestamp("occurred_at").toInstant(),
        )
    }.list()

    /** 같은 (board, ext_key) 가 보이는 항목으로 있으면 null. 숨긴(removed_at) 항목이면 보낸 값으로 되살린다(data 는 합침) */
    fun insertItem(board: String, item: SutoItemCreate): Long? = jdbcClient.sql(
        """
        INSERT INTO suto_item (board, ext_key, is_manual, title, url, category, area, start_date, end_date, data)
        VALUES (:board, :extKey, TRUE, :title, :url, :category, :area, :startDate, :endDate, CAST(:data AS jsonb))
        ON CONFLICT (board, ext_key) DO UPDATE
        SET is_manual  = TRUE,
            title      = EXCLUDED.title,
            url        = EXCLUDED.url,
            category   = EXCLUDED.category,
            area       = EXCLUDED.area,
            start_date = EXCLUDED.start_date,
            end_date   = EXCLUDED.end_date,
            data       = suto_item.data || EXCLUDED.data,
            removed_at = NULL,
            updated_at = NOW()
        WHERE suto_item.removed_at IS NOT NULL
        RETURNING id
        """,
    ).param("board", board)
        .param("extKey", item.extKey)
        .param("title", item.title)
        .param("url", item.url)
        .param("category", item.category)
        .param("area", item.area)
        .param("startDate", item.startDate?.let(Date::valueOf))
        .param("endDate", item.endDate?.let(Date::valueOf))
        .param("data", item.data)
        .query(Long::class.java)
        .optional()
        .orElse(null)

    fun updateItem(id: Long, patch: SutoItemPatch): Int = jdbcClient.sql(
        """
        UPDATE suto_item
        SET title      = COALESCE(CAST(:title AS text), title),
            url        = COALESCE(CAST(:url AS text), url),
            category   = COALESCE(CAST(:category AS text), category),
            area       = COALESCE(CAST(:area AS text), area),
            start_date = COALESCE(CAST(:startDate AS date), start_date),
            end_date   = COALESCE(CAST(:endDate AS date), end_date),
            data       = data || COALESCE(CAST(:dataPatch AS jsonb), '{}'::jsonb),
            updated_at = NOW()
        WHERE id = :id
            AND removed_at IS NULL
        """,
    ).param("id", id)
        .param("title", patch.title)
        .param("url", patch.url)
        .param("category", patch.category)
        .param("area", patch.area)
        .param("startDate", patch.startDate?.let(Date::valueOf))
        .param("endDate", patch.endDate?.let(Date::valueOf))
        .param("dataPatch", patch.dataPatch)
        .update()

    /** 응모 장부 오너 판정: data || patch, dropWin 이면 봇 판정(data.win)을 먼저 뺀다 */
    fun setVerdict(id: Long, patch: String, dropWin: Boolean): Int = jdbcClient.sql(
        """
        UPDATE suto_item
        SET data       = (CASE WHEN :dropWin THEN data - 'win' ELSE data END) || CAST(:patch AS jsonb),
            updated_at = NOW()
        WHERE id = :id
            AND removed_at IS NULL
        """,
    ).param("id", id).param("patch", patch).param("dropWin", dropWin).update()

    /** 웹 삭제는 숨김(removed_at). 표시·이력이 항목을 참조해서 행은 지우지 않는다 */
    fun removeItem(id: Long): Int = jdbcClient.sql(
        "UPDATE suto_item SET removed_at = NOW(), updated_at = NOW() WHERE id = :id AND removed_at IS NULL",
    ).param("id", id).update()

    /**
     * 표시 저장. status 가 바뀔 때만 marked_at(요청 시각)을 새로 찍고 처리 큐(req_*)를 reqState 로 다시 연다.
     * memo 는 null 이면 그대로, data 는 data || patch.
     */
    fun upsertMark(itemId: Long, status: String?, memo: String?, reqState: String?, dataPatch: String?): Int =
        jdbcClient.sql(
            """
        INSERT INTO suto_item_mark AS m (item_id, status, memo, req_state, data)
        VALUES (:itemId, CAST(:status AS text), COALESCE(CAST(:memo AS text), ''), CAST(:reqState AS text),
                COALESCE(CAST(:dataPatch AS jsonb), '{}'::jsonb))
        ON CONFLICT (item_id) DO UPDATE
        SET status       = EXCLUDED.status,
            memo         = COALESCE(CAST(:memo AS text), m.memo),
            data         = m.data || EXCLUDED.data,
            marked_at    = CASE WHEN m.status IS DISTINCT FROM EXCLUDED.status THEN NOW() ELSE m.marked_at END,
            req_state    = CASE WHEN m.status IS DISTINCT FROM EXCLUDED.status THEN EXCLUDED.req_state ELSE m.req_state END,
            req_result   = CASE WHEN m.status IS DISTINCT FROM EXCLUDED.status THEN NULL ELSE m.req_result END,
            processed_at = CASE WHEN m.status IS DISTINCT FROM EXCLUDED.status THEN NULL ELSE m.processed_at END,
            updated_at   = NOW()
        """,
        ).param("itemId", itemId)
            .param("status", status)
            .param("memo", memo)
            .param("reqState", reqState)
            .param("dataPatch", dataPatch)
            .update()

    /** 설정 저장. 값은 통째로 바꾸고(설정 이력이 값 전체를 남김), isPublic·keepHistory 는 null 이면 그대로 */
    fun upsertSetting(
        board: String,
        key: String,
        value: String,
        isPublic: Boolean?,
        keepHistory: Boolean?,
    ): SutoSettingRow = jdbcClient.sql(
        """
            INSERT INTO suto_board_setting AS s (board, key, value, is_public, keep_history)
            VALUES (:board, :key, CAST(:value AS jsonb), COALESCE(CAST(:isPublic AS boolean), FALSE),
                    COALESCE(CAST(:keepHistory AS boolean), TRUE))
            ON CONFLICT (board, key) DO UPDATE
            SET value        = EXCLUDED.value,
                is_public    = COALESCE(CAST(:isPublic AS boolean), s.is_public),
                keep_history = COALESCE(CAST(:keepHistory AS boolean), s.keep_history),
                updated_at   = NOW()
            RETURNING key, value, is_public, keep_history, updated_at
            """,
    ).param("board", board)
        .param("key", key)
        .param("value", value)
        .param("isPublic", isPublic)
        .param("keepHistory", keepHistory)
        .query(settingMapper)
        .single()

    private val boardMapper = RowMapper { rs, _ ->
        @Suppress("UNCHECKED_CAST")
        SutoBoardRow(
            board = rs.getString("board"),
            title = rs.getString("title"),
            isPublic = rs.getBoolean("is_public"),
            sort = rs.getInt("sort"),
            hidden = rs.getBoolean("hidden"),
            historySkipKeys = (rs.getArray("history_skip_keys").array as Array<String>).toList(),
            updatedAt = rs.getTimestamp("updated_at")?.toInstant(),
            errorCount = rs.getInt("error_count"),
        )
    }

    private val publicItemMapper = RowMapper { rs, _ -> itemOf(rs, mark = null, isManual = false) }

    private val ownerItemMapper = RowMapper { rs, _ ->
        val mark = rs.getTimestamp("m_marked_at")?.let {
            SutoMarkRow(
                status = rs.getString("m_status"),
                memo = rs.getString("m_memo"),
                reqState = rs.getString("m_req_state"),
                reqResult = rs.getString("m_req_result"),
                markedAt = it.toInstant(),
                processedAt = rs.getTimestamp("m_processed_at")?.toInstant(),
                data = rs.getString("m_data"),
            )
        }
        itemOf(rs, mark, isManual = rs.getBoolean("is_manual")).copy(actionCount = rs.getInt("action_count"))
    }

    private fun itemOf(rs: ResultSet, mark: SutoMarkRow?, isManual: Boolean) = SutoItemRow(
        id = rs.getLong("id"),
        board = rs.getString("board"),
        extKey = rs.getString("ext_key"),
        isManual = isManual,
        title = rs.getString("title"),
        url = rs.getString("url"),
        category = rs.getString("category"),
        area = rs.getString("area"),
        startDate = rs.getDate("start_date")?.toLocalDate(),
        endDate = rs.getDate("end_date")?.toLocalDate(),
        firstSeenAt = rs.getTimestamp("first_seen_at").toInstant(),
        data = rs.getString("data"),
        mark = mark,
    )

    private val settingMapper = RowMapper { rs, _ ->
        SutoSettingRow(
            key = rs.getString("key"),
            value = rs.getString("value"),
            isPublic = rs.getBoolean("is_public"),
            keepHistory = rs.getBoolean("keep_history"),
            updatedAt = rs.getTimestamp("updated_at").toInstant(),
        )
    }

    companion object {
        private const val PUBLIC_ITEM_SELECT = """
            SELECT i.id, i.board, i.ext_key, i.title, i.url, i.category, i.area,
                   i.start_date, i.end_date, i.first_seen_at, i.data
            FROM suto_item_public i
        """

        private const val OWNER_ITEM_SELECT = """
            SELECT i.id, i.board, i.ext_key, i.is_manual, i.title, i.url, i.category, i.area,
                   i.start_date, i.end_date, i.first_seen_at, i.data,
                   m.status AS m_status, m.memo AS m_memo, m.req_state AS m_req_state, m.req_result AS m_req_result,
                   m.marked_at AS m_marked_at, m.processed_at AS m_processed_at, m.data AS m_data,
                   (SELECT COUNT(*) FROM suto_action a WHERE a.item_id = i.id) AS action_count
            FROM suto_item i
            LEFT JOIN suto_item_mark m ON m.item_id = i.id
        """

        private const val TRAVEL_PRICE1 =
            "CASE WHEN jsonb_typeof(i.data -> 'price1') = 'number' THEN (i.data ->> 'price1')::numeric END"

        // travel_scan.py cap(): 항공권은 항공만, 그 밖엔 항공 + 숙소 ÷ 2 × 박수(일수 - 1). 일수가 없으면 1일.
        // 여행 종류(kind)는 category 컬럼, 일수(days)·1인가(price1)는 data 에 있다(suto-event boards/travel.json)
        private const val TRAVEL_CAP = """
            CASE WHEN i.category = '항공권' THEN :flight
                 ELSE :flight + (:room / 2) * GREATEST(
                     COALESCE(CASE WHEN jsonb_typeof(i.data -> 'days') = 'number'
                                   THEN NULLIF((i.data ->> 'days')::numeric, 0) END, 1) - 1, 0)
            END
        """
    }
}
