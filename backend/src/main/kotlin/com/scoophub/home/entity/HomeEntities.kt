package com.scoophub.home.entity

import com.scoophub.home.vo.HomeDestinationChanges
import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.IdClass
import jakarta.persistence.Table
import org.hibernate.annotations.JdbcTypeCode
import org.hibernate.type.SqlTypes
import tools.jackson.databind.JsonNode
import java.io.Serializable
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime

/** V54 home_note — 비교 노트. 목적지·후보지·평점 가중치·예산을 담고 저장·불러오기의 단위다 */
@Entity
@Table(name = "home_note")
class HomeNoteEntity(
    title: String,
    /** 평점 가중치 — 기본 시간 0.4 · 비용 0.4 · 주거 0.2 */
    weightTime: Double = 0.4,
    weightCost: Double = 0.4,
    weightHome: Double = 0.2,
    /** 월 총비용 예산 (만원). 없으면 비용 점수가 후보 중 최저가 기준이 된다 */
    budgetMonthlyWan: Int? = null,
    /** 자차 연비·유류비, 전월세 전환율 */
    settings: JsonNode,
    /** 비즈니스 시각 — Service 가 Clock 으로 채운다 (최근 14일 안에 연 노트만 잰다) */
    lastOpenedAt: Instant? = null,
    /** 감사 필드는 DB 기본값 — LOCAL.md 예외 */
    @Column(insertable = false, updatable = false)
    val createdAt: Instant? = null,
    @Column(insertable = false, updatable = false)
    val updatedAt: Instant? = null,
) {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    var id: Long? = null
        protected set

    var title: String = title
        protected set

    var weightTime: Double = weightTime
        protected set

    var weightCost: Double = weightCost
        protected set

    var weightHome: Double = weightHome
        protected set

    var budgetMonthlyWan: Int? = budgetMonthlyWan
        protected set

    /** 바꾼 키만 남는다 — 없는 키의 유효값은 기본값이다 (HomeSettings) */
    @JdbcTypeCode(SqlTypes.JSON)
    var settings: JsonNode = settings
        protected set

    var lastOpenedAt: Instant? = lastOpenedAt
        protected set

    /** 설정을 바꾼다 — Service 가 검증해 합친 값을 그대로 넣는다 */
    fun change(
        title: String,
        weightTime: Double,
        weightCost: Double,
        weightHome: Double,
        budgetMonthlyWan: Int?,
        settings: JsonNode,
    ) {
        this.title = title
        this.weightTime = weightTime
        this.weightCost = weightCost
        this.weightHome = weightHome
        this.budgetMonthlyWan = budgetMonthlyWan
        this.settings = settings
    }

    /** 노트를 열었을 때의 시각 */
    fun markOpened(at: Instant) {
        lastOpenedAt = at
    }
}

/** V54 home_destination — 목적지. 후보지에서 정기적으로 가는 곳(회사·학교·학원) */
@Entity
@Table(name = "home_destination")
class HomeDestinationEntity(
    val noteId: Long,
    name: String,
    /** 장소 검색에서 고른 이름·주소·좌표를 그대로 둔다 */
    placeName: String = "",
    address: String = "",
    lat: Double,
    lng: Double,
    visitsPerWeek: Int = 5,
    /** 도착 시각 (KST) */
    arriveTime: LocalTime = LocalTime.of(8, 30),
    /** 편도 최대 허용 시간 (분). 초과하면 감점한다 */
    maxMinutes: Int? = null,
    /** TRANSIT | CAR */
    mode: String = "TRANSIT",
    /** 자차: 방문 1회 주차비 (원) */
    parkingWon: Int? = null,
    enabled: Boolean = true,
    sortOrder: Int = 0,
    @Column(insertable = false, updatable = false)
    val createdAt: Instant? = null,
    @Column(insertable = false, updatable = false)
    val updatedAt: Instant? = null,
) {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    var id: Long? = null
        protected set

    var name: String = name
        protected set

    var placeName: String = placeName
        protected set

    var address: String = address
        protected set

    var lat: Double = lat
        protected set

    var lng: Double = lng
        protected set

    var visitsPerWeek: Int = visitsPerWeek
        protected set

    var arriveTime: LocalTime = arriveTime
        protected set

    var maxMinutes: Int? = maxMinutes
        protected set

    var mode: String = mode
        protected set

    var parkingWon: Int? = parkingWon
        protected set

    var enabled: Boolean = enabled
        protected set

    var sortOrder: Int = sortOrder
        protected set

    /**
     * 값을 바꾸고 무엇이 달라졌는지 돌려준다 — 위치·수단이 바뀌면 그 구간의 표본을 지우고,
     * 위치·도착 시각·수단이 바뀌면 자차 구간의 예측을 다시 받는다
     */
    fun change(
        name: String,
        placeName: String,
        address: String,
        lat: Double,
        lng: Double,
        visitsPerWeek: Int,
        arriveTime: LocalTime,
        maxMinutes: Int?,
        mode: String,
        parkingWon: Int?,
        enabled: Boolean,
        sortOrder: Int,
    ): HomeDestinationChanges {
        val changes = HomeDestinationChanges(
            location = this.lat != lat || this.lng != lng,
            mode = this.mode != mode,
            arriveTime = this.arriveTime != arriveTime,
        )
        this.name = name
        this.placeName = placeName
        this.address = address
        this.lat = lat
        this.lng = lng
        this.visitsPerWeek = visitsPerWeek
        this.arriveTime = arriveTime
        this.maxMinutes = maxMinutes
        this.mode = mode
        this.parkingWon = parkingWon
        this.enabled = enabled
        this.sortOrder = sortOrder
        return changes
    }
}

/** V54 home_candidate — 후보지. 종류·위치·보증금·월세·관리비(만원)·메모를 둔다 */
@Entity
@Table(name = "home_candidate")
class HomeCandidateEntity(
    val noteId: Long,
    name: String,
    /** 아파트·빌라·다세대·오피스텔·단독·동네 — HomeCandidateKind 코드 */
    kind: String,
    placeName: String = "",
    address: String = "",
    lat: Double,
    lng: Double,
    depositWan: Int,
    rentWan: Int,
    feeWan: Int = 0,
    /** 사용자가 직접 매긴 주거 점수 0~5 (선택). 없으면 주거 항목을 빼고 가중치를 재정규화한다 */
    homeScore: Double? = null,
    memo: String = "",
    sortOrder: Int = 0,
    @Column(insertable = false, updatable = false)
    val createdAt: Instant? = null,
    @Column(insertable = false, updatable = false)
    val updatedAt: Instant? = null,
) {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    var id: Long? = null
        protected set

    var name: String = name
        protected set

    var kind: String = kind
        protected set

    var placeName: String = placeName
        protected set

    var address: String = address
        protected set

    var lat: Double = lat
        protected set

    var lng: Double = lng
        protected set

    var depositWan: Int = depositWan
        protected set

    var rentWan: Int = rentWan
        protected set

    var feeWan: Int = feeWan
        protected set

    var homeScore: Double? = homeScore
        protected set

    var memo: String = memo
        protected set

    var sortOrder: Int = sortOrder
        protected set

    /** 값을 바꾸고 좌표가 달라졌는지 돌려준다 — 바뀌면 그 후보지 구간의 표본을 지우고 자차 예측을 다시 받는다 */
    fun change(
        name: String,
        kind: String,
        placeName: String,
        address: String,
        lat: Double,
        lng: Double,
        depositWan: Int,
        rentWan: Int,
        feeWan: Int,
        homeScore: Double?,
        memo: String,
        sortOrder: Int,
    ): Boolean {
        val locationChanged = this.lat != lat || this.lng != lng
        this.name = name
        this.kind = kind
        this.placeName = placeName
        this.address = address
        this.lat = lat
        this.lng = lng
        this.depositWan = depositWan
        this.rentWan = rentWan
        this.feeWan = feeWan
        this.homeScore = homeScore
        this.memo = memo
        this.sortOrder = sortOrder
        return locationChanged
    }
}

/**
 * V54 home_leg_sample — 표본. 한 구간·수단·슬롯·날짜에 한 행이다.
 * 원시 응답은 두지 않고 우리가 계산한 수치(분·원·환승 수·거리)와 짧은 요약·카카오맵 열기 주소만 둔다 (ADR-0005).
 */
@Entity
@Table(name = "home_leg_sample")
class HomeLegSampleEntity(
    val candidateId: Long,
    val destinationId: Long,
    /** TRANSIT | CAR */
    val mode: String,
    /** 0730·0800·0830·0900 (출근 슬롯) | NOW (지금 측정) | PRED (자차 예측) */
    val slot: String,
    /** 측정일 (KST) */
    val measuredDate: LocalDate,
    /** 편도 소요 시간 (분) */
    val minutes: Int,
    /** 편도 요금 (원). 자차는 유류비+통행료 */
    val fareWon: Int? = null,
    /** 기본 NamingStrategy 가 distanceM 을 distancem 으로 바꾸므로 컬럼명을 직접 지정한다 */
    @Column(name = "distance_m")
    val distanceM: Int? = null,
    val transfers: Int? = null,
    /** 경로 요약 (환승·노선·도보) */
    val summary: String = "",
    /** 카카오맵 길찾기 화면 주소 */
    val landingUrl: String = "",
    val provider: String = "kakao",
    /** 비즈니스 시각 — Service 가 Clock 으로 채운다 */
    val measuredAt: Instant,
) {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    var id: Long? = null
        protected set
}

/** V54 home_api_usage — 지도 API 일일 호출 수. 대중교통·자동차 각 일일 상한(400건)에 쓴다 */
@Entity
@Table(name = "home_api_usage")
@IdClass(HomeApiUsageId::class)
class HomeApiUsageEntity(
    @Id
    val usageDate: LocalDate,
    /** API 종류 (대중교통·자동차) */
    @Id
    val apiKind: String,
    val callCount: Int = 0,
)

data class HomeApiUsageId(val usageDate: LocalDate = LocalDate.EPOCH, val apiKind: String = "") : Serializable
