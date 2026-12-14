"use client";

import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useHomeNotes } from "../hooks/use-home-notes";
import type { KakaoMapProps } from "../lib/kakao-map";
import { NotePicker } from "./note-picker";
import { NoteWorkspace } from "./note-workspace";

// 사는곳 비교 화면: 비교 노트 고르기·만들기와, 고른 노트의 내용.
export function HomeCompare({ kakaoJsKey, kakaoJsSdkUrl }: KakaoMapProps) {
  const { notes, loading, error, fetchNotes, createNote, deleteNote } = useHomeNotes();
  const [selectedId, setSelectedId] = useState<number | null>(null);

  useEffect(() => {
    void fetchNotes();
  }, [fetchNotes]);

  // 고른 노트가 없거나 지워졌으면 목록의 첫 노트(최근에 연 노트)를 연다.
  const activeId = notes.some((note) => note.id === selectedId) ? selectedId : (notes[0]?.id ?? null);

  const create = async (title: string): Promise<boolean> => {
    const created = await createNote(title);
    if (created === null) return false;
    setSelectedId(created.id);
    return true;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="text-2xl font-bold">사는곳 비교</h1>
        <NotePicker
          notes={notes}
          selectedId={activeId}
          onSelect={setSelectedId}
          onCreate={create}
          onDelete={deleteNote}
        />
      </div>

      {error !== null && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {activeId === null ? (
        loading ? (
          <Skeleton className="h-40 rounded-xl" />
        ) : (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            비교 노트가 없습니다. 제목을 넣고 &quot;노트 생성&quot;을 누른 뒤 목적지와 후보지를 추가하세요.
          </p>
        )
      ) : (
        <NoteWorkspace key={activeId} noteId={activeId} kakaoJsKey={kakaoJsKey} kakaoJsSdkUrl={kakaoJsSdkUrl} />
      )}
    </div>
  );
}
