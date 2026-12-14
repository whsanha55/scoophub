"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { NoteSummary } from "../types";

interface NotePickerProps {
  notes: NoteSummary[];
  selectedId: number | null;
  onSelect: (noteId: number) => void;
  onCreate: (title: string) => Promise<boolean>;
  onDelete: (noteId: number) => Promise<boolean>;
}

// 비교 노트 고르기·만들기·지우기. 노트 안 내용은 NoteWorkspace 가 그린다.
export function NotePicker({ notes, selectedId, onSelect, onCreate, onDelete }: NotePickerProps) {
  const [title, setTitle] = useState("");
  const [creating, setCreating] = useState(false);

  const create = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (trimmed === "" || creating) return;
    setCreating(true);
    const ok = await onCreate(trimmed);
    setCreating(false);
    if (ok) setTitle("");
  };

  const remove = async () => {
    const current = notes.find((note) => note.id === selectedId);
    if (current === undefined) return;
    const message = `'${current.title}' 비교 노트를 지울까요? 목적지·후보지·측정 표본도 함께 지워집니다.`;
    if (window.confirm(message)) await onDelete(current.id);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {notes.length > 0 && (
        <>
          <Select
            value={selectedId === null ? "" : String(selectedId)}
            onValueChange={(value) => {
              if (value !== null) onSelect(Number(value));
            }}
          >
            <SelectTrigger className="max-w-64 cursor-pointer" aria-label="비교 노트">
              <SelectValue>{(value) => notes.find((note) => String(note.id) === value)?.title}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {notes.map((note) => (
                <SelectItem key={note.id} value={String(note.id)}>
                  {note.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={remove}
            aria-label="비교 노트 삭제"
            className="cursor-pointer"
          >
            <Trash2 />
          </Button>
        </>
      )}
      <form onSubmit={create} className="flex min-w-0 max-w-full items-center gap-1.5">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="새 비교 노트 제목"
          aria-label="새 비교 노트 제목"
          maxLength={100}
          className="w-44 min-w-0"
        />
        <Button
          type="submit"
          variant="outline"
          size="sm"
          disabled={title.trim() === "" || creating}
          className="cursor-pointer"
        >
          <Plus /> 노트 생성
        </Button>
      </form>
    </div>
  );
}
