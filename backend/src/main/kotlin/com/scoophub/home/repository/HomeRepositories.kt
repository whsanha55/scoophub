package com.scoophub.home.repository

import com.scoophub.home.entity.HomeApiUsageEntity
import com.scoophub.home.entity.HomeApiUsageId
import com.scoophub.home.entity.HomeCandidateEntity
import com.scoophub.home.entity.HomeDestinationEntity
import com.scoophub.home.entity.HomeLegSampleEntity
import com.scoophub.home.entity.HomeNoteEntity
import org.springframework.data.jpa.repository.JpaRepository

interface HomeNoteRepository : JpaRepository<HomeNoteEntity, Long>

interface HomeDestinationRepository : JpaRepository<HomeDestinationEntity, Long>

interface HomeCandidateRepository : JpaRepository<HomeCandidateEntity, Long>

interface HomeLegSampleRepository : JpaRepository<HomeLegSampleEntity, Long>

interface HomeApiUsageRepository : JpaRepository<HomeApiUsageEntity, HomeApiUsageId>
