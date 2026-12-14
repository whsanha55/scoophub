"use client";

import { useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useHomeAdjust } from "../hooks/use-home-adjust";
import { useHomeNote } from "../hooks/use-home-note";
import { useHomeScore } from "../hooks/use-home-score";
import { candidatePatchFrom, destinationPatchFrom } from "../lib/forms";
import type { KakaoMapProps } from "../lib/kakao-map";
import type { Candidate, Destination } from "../types";
import { AdjustmentPanel } from "./adjustment-panel";
import { CandidateDetail } from "./candidate-detail";
import { CandidateDialog } from "./candidate-dialog";
import { DestinationBar } from "./destination-bar";
import { DestinationDialog } from "./destination-dialog";
import { RankingTable } from "./ranking-table";
import { WorkspaceHeader } from "./workspace-header";

// 입력 창의 내용. key 는 창을 열 때마다 바뀌어 폼 상태를 새로 시작한다.
interface DialogState<T> {
  key: number;
  value: T;
}

// 비교 노트 하나의 화면: 헤더 · 목적지 · 평점 기준 · 순위표 · 상세. 노트 id 가 바뀌면 새로 띄운다(key).
export function NoteWorkspace({ noteId, kakaoJsKey, kakaoJsSdkUrl }: { noteId: number } & KakaoMapProps) {
  const noteState = useHomeNote(noteId);
  const adjust = useHomeAdjust(noteState.note, noteState.applySavedSettings);
  const score = useHomeScore(noteState.note, noteState.stats, adjust.values);
  const [selectedCandidateId, setSelectedCandidateId] = useState<number | null>(null);
  const [destinationDialog, setDestinationDialog] = useState<DialogState<Destination | null> | null>(null);
  const [candidateDialog, setCandidateDialog] = useState<DialogState<Candidate | null> | null>(null);

  const note = noteState.note;
  const values = adjust.values;
  if (note === null || values === null) {
    if (noteState.loading) {
      return (
        <div className="space-y-3" aria-busy="true" aria-label="비교 노트 불러오는 중">
          <Skeleton className="h-10 rounded-xl" />
          <Skeleton className="h-16 rounded-xl" />
          <Skeleton className="h-48 rounded-xl" />
        </div>
      );
    }
    return (
      <p className="py-12 text-center text-sm text-destructive">
        {noteState.error ?? "비교 노트를 불러오지 못했습니다"}
      </p>
    );
  }

  // 순위 보류 후보도 상세를 볼 수 있게 순위표의 모든 후보를 모은다.
  const everyone = score === null ? [] : [...score.ranked, ...score.held];
  // 고른 후보지가 없거나 지워졌으면 첫 순위를 보여 준다.
  const selected = everyone.find((entry) => entry.candidate.id === selectedCandidateId) ?? everyone[0] ?? null;
  const destinationTarget = destinationDialog?.value ?? null;
  const candidateTarget = candidateDialog?.value ?? null;

  const openDestinationDialog = (destination: Destination | null) => {
    noteState.clearError();
    setDestinationDialog({ key: Date.now(), value: destination });
  };
  const openCandidateDialog = (candidate: Candidate | null) => {
    noteState.clearError();
    setCandidateDialog({ key: Date.now(), value: candidate });
  };

  return (
    <div className="space-y-6">
      {noteState.error !== null && (
        <p role="alert" className="text-sm text-destructive">
          {noteState.error}
        </p>
      )}

      <WorkspaceHeader
        note={note}
        measuring={noteState.measuring}
        measureResult={noteState.measureResult}
        onMeasure={() => {
          void noteState.measureNow();
        }}
      />

      <DestinationBar
        destinations={note.destinations}
        onAdd={() => openDestinationDialog(null)}
        onEdit={openDestinationDialog}
      />

      <AdjustmentPanel
        values={values}
        score={score}
        saving={adjust.saving}
        error={adjust.error}
        onChange={adjust.change}
      />

      {score !== null && (
        <RankingTable
          score={score}
          destinations={note.destinations.filter((destination) => destination.enabled)}
          selectedCandidateId={selected?.candidate.id ?? null}
          onSelect={setSelectedCandidateId}
          onAddCandidate={() => openCandidateDialog(null)}
          refreshingStats={noteState.refreshingStats}
        />
      )}

      {selected !== null && score !== null && (
        <CandidateDetail
          key={selected.candidate.id}
          scored={selected}
          score={score}
          onSaveMemo={(candidateId, memo) => noteState.patchCandidate(candidateId, { memo })}
          onEdit={openCandidateDialog}
        />
      )}

      {destinationDialog !== null && (
        <DestinationDialog
          key={destinationDialog.key}
          open
          destination={destinationTarget}
          onOpenChange={(open) => {
            if (!open) setDestinationDialog(null);
          }}
          onSave={(input) =>
            destinationTarget === null
              ? noteState.addDestination(input)
              : // 수정은 저장된 값과 다른 키만 보낸다(비운 선택 값은 null 로 지운다).
                noteState.patchDestination(destinationTarget.id, destinationPatchFrom(destinationTarget, input))
          }
          onDelete={
            destinationTarget === null ? null : () => noteState.deleteDestination(destinationTarget.id)
          }
          error={noteState.error}
          kakaoJsKey={kakaoJsKey}
          kakaoJsSdkUrl={kakaoJsSdkUrl}
        />
      )}

      {candidateDialog !== null && (
        <CandidateDialog
          key={candidateDialog.key}
          open
          candidate={candidateTarget}
          onOpenChange={(open) => {
            if (!open) setCandidateDialog(null);
          }}
          onSave={(input) =>
            candidateTarget === null
              ? noteState.addCandidate(input)
              : // 수정은 저장된 값과 다른 키만 보낸다(메모는 보내지 않아 그대로 남는다).
                noteState.patchCandidate(candidateTarget.id, candidatePatchFrom(candidateTarget, input))
          }
          onDelete={candidateTarget === null ? null : () => noteState.deleteCandidate(candidateTarget.id)}
          error={noteState.error}
          kakaoJsKey={kakaoJsKey}
          kakaoJsSdkUrl={kakaoJsSdkUrl}
        />
      )}
    </div>
  );
}
