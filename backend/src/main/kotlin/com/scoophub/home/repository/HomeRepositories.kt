package com.scoophub.home.repository

import com.scoophub.home.entity.HomeApiUsageEntity
import com.scoophub.home.entity.HomeApiUsageId
import com.scoophub.home.entity.HomeCandidateEntity
import com.scoophub.home.entity.HomeDestinationEntity
import com.scoophub.home.entity.HomeLegSampleEntity
import com.scoophub.home.entity.HomeNoteEntity
import org.springframework.data.jpa.repository.JpaRepository
import java.time.Instant

interface HomeNoteRepository : JpaRepository<HomeNoteEntity, Long> {

    /** 최근 14일 안에 연 노트 — 측정 잡의 대상 */
    fun findByLastOpenedAtGreaterThanEqual(since: Instant): List<HomeNoteEntity>
}

interface HomeDestinationRepository : JpaRepository<HomeDestinationEntity, Long> {

    fun findByNoteIdOrderById(noteId: Long): List<HomeDestinationEntity>

    /** 노트에 속한 목적지 — 다른 노트의 id 로는 찾지 못한다 */
    fun findByIdAndNoteId(id: Long, noteId: Long): HomeDestinationEntity?

    fun findByNoteIdInAndEnabledTrueAndModeOrderById(
        noteIds: Collection<Long>,
        mode: String,
    ): List<HomeDestinationEntity>
}

interface HomeCandidateRepository : JpaRepository<HomeCandidateEntity, Long> {

    fun findByNoteIdOrderById(noteId: Long): List<HomeCandidateEntity>

    /** 노트에 속한 후보지 — 다른 노트의 id 로는 찾지 못한다 */
    fun findByIdAndNoteId(id: Long, noteId: Long): HomeCandidateEntity?

    fun findByNoteIdInOrderById(noteIds: Collection<Long>): List<HomeCandidateEntity>
}

interface HomeLegSampleRepository : JpaRepository<HomeLegSampleEntity, Long>

interface HomeApiUsageRepository : JpaRepository<HomeApiUsageEntity, HomeApiUsageId>
