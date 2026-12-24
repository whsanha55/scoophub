"use client";

import { useState, type SubmitEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createSituation, updateSituation } from "../hooks/use-toneforge";
import type { ToneforgeSituation, ToneforgeSituationInput } from "../types";

interface SituationTabProps {
  situations: ToneforgeSituation[];
  onChanged: () => void;
  onOpenCards: (situationId: number) => void;
}

export function SituationTab({ situations, onChanged, onOpenCards }: SituationTabProps) {
  const [editing, setEditing] = useState<number | "new" | null>(null);

  const submit = async (action: Promise<unknown>) => {
    await action;
    setEditing(null);
    onChanged();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-muted-foreground">상황마다 말투를 하나씩 만들어요</span>
        <Button variant="outline" onClick={() => setEditing(editing === "new" ? null : "new")} className="h-11 cursor-pointer px-4">
          {editing === "new" ? "닫기" : "상황 추가"}
        </Button>
      </div>
      {editing === "new" && (
        <SituationForm submitLabel="추가" onSubmit={(input) => submit(createSituation(input))} />
      )}
      <ul className="divide-y">
        {situations.map((s) => (
          <li key={s.id} className="space-y-3 py-3.5">
            <div className="grid items-center gap-3 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_auto]">
              <div>
                <h2 className="text-base font-semibold break-words">{s.name}</h2>
                <p className="break-words text-muted-foreground">{s.description}</p>
              </div>
              <div>
                <p className="text-base">지금 v{s.version_no}</p>
                <p className="text-muted-foreground">지금까지 {s.answered_count}장 체크</p>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  aria-label={`${s.name} ${editing === s.id ? "수정 닫기" : "수정"}`}
                  onClick={() => setEditing(editing === s.id ? null : s.id)}
                  className="h-11 cursor-pointer px-4"
                >
                  {editing === s.id ? "닫기" : "수정"}
                </Button>
                <Button variant="outline" onClick={() => onOpenCards(s.id)} className="h-11 cursor-pointer px-4">
                  남은 카드 {s.remaining_count}장
                </Button>
              </div>
            </div>
            {editing === s.id && (
              <SituationForm initial={s} submitLabel="저장" onSubmit={(input) => submit(updateSituation(s.id, input))} />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

interface SituationFormProps {
  initial?: ToneforgeSituationInput;
  submitLabel: string;
  onSubmit: (input: ToneforgeSituationInput) => Promise<void>;
}

function SituationForm({ initial, submitLabel, onSubmit }: SituationFormProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: SubmitEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSubmit({ name, description });
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장 실패");
      setSaving(false);
    }
  };

  return (
    <Card className="px-4 sm:px-5">
      <form onSubmit={submit} className="space-y-3.5">
        <Label className="flex-col items-start">
          상황 이름
          <Input autoFocus required maxLength={30} placeholder="예: 블로그 후기" value={name} onChange={(e) => setName(e.target.value)} className="h-11 font-normal md:text-base" />
        </Label>
        <Label className="flex-col items-start">
          언제 쓰나
          <Input maxLength={80} placeholder="예: 체험단 후기 글" value={description} onChange={(e) => setDescription(e.target.value)} className="h-11 font-normal md:text-base" />
        </Label>
        {error && <p role="alert" className="text-destructive">{error}</p>}
        <Button type="submit" disabled={saving} focusableWhenDisabled className="h-11 cursor-pointer px-4">{saving ? "저장 중..." : submitLabel}</Button>
      </form>
    </Card>
  );
}
