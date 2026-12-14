"use client";

import { useCallback, useState } from "react";
import { homeApi } from "../lib/api";
import { recentFirst } from "../lib/notes";
import type { NoteDetail, NoteSummary } from "../types";

// 비교 노트 목록·생성·삭제. 노트 안 내용은 useHomeNote 가 맡는다.
export function useHomeNotes() {
  const [notes, setNotes] = useState<NoteSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchNotes = useCallback(async () => {
    setLoading(true);
    try {
      setNotes(recentFirst(await homeApi.listNotes()));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "비교 노트 목록 조회 실패");
    } finally {
      setLoading(false);
    }
  }, []);

  // 성공하면 만든 노트, 실패하면 null(오류 메시지는 error).
  const createNote = useCallback(
    async (title: string): Promise<NoteDetail | null> => {
      try {
        const created = await homeApi.createNote({ title });
        await fetchNotes();
        return created;
      } catch (err) {
        setError(err instanceof Error ? err.message : "비교 노트 생성 실패");
        return null;
      }
    },
    [fetchNotes],
  );

  const deleteNote = useCallback(async (noteId: number): Promise<boolean> => {
    setError(null);
    try {
      await homeApi.deleteNote(noteId);
      setNotes((prev) => prev.filter((note) => note.id !== noteId));
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "비교 노트 삭제 실패");
      return false;
    }
  }, []);

  return { notes, loading, error, fetchNotes, createNote, deleteNote };
}
