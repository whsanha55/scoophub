"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { TONE_CLASS } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { useRounds } from "../hooks/use-toneforge";
import { answerOf, draftOf, firstUnanswered, saveLabel, togglePick, writeCustom } from "../lib/answer";
import type { ToneforgeDraft, ToneforgeSituation } from "../types";
import { SituationChips } from "./situation-chips";

export type Drafts = Record<number, ToneforgeDraft>;

interface CheckTabProps {
  situations: ToneforgeSituation[];
  situationId: number | null; // null = 전체
  onSituationChange: (id: number | null) => void;
  drafts: Drafts; // 저장하지 않은 답(카드 id 별). 탭을 옮겨도 남게 부모가 갖는다
  onDraftsChange: (change: (prev: Drafts) => Drafts) => void;
  onSaved: () => void;
}

const optionClass = (picked: boolean) =>
  cn(
    "flex min-h-11 items-start gap-3 rounded-lg border px-3.5 py-2.5 text-base transition-colors duration-200",
    picked ? [TONE_CLASS.green, "border-tone-green-fg"] : "hover:bg-muted",
  );

const CHECKBOX_CLASS = "mt-0.5 size-5 data-checked:border-tone-green-fg data-checked:bg-tone-green-fg data-checked:text-tone-green dark:data-checked:bg-tone-green-fg";

function KeyHint({ children }: { children: number }) {
  return <kbd aria-hidden className="ml-auto font-mono text-xs leading-6 opacity-60 max-sm:hidden">{children}</kbd>;
}

export function CheckTab({ situations, situationId, onSituationChange, ...rest }: CheckTabProps) {
  const total = situations.reduce((sum, s) => sum + s.remaining_count, 0);
  return (
    <div className="space-y-4">
      <SituationChips
        options={[
          { value: null, label: `전체 ${total}` },
          ...situations.map((s) => ({ value: s.id, label: `${s.name} ${s.remaining_count}` })),
        ]}
        value={situationId}
        onChange={onSituationChange}
      />
      {/* 상황을 바꾸면 그 상황의 첫 카드부터 */}
      <RoundQueue key={situationId} situationId={situationId} {...rest} />
    </div>
  );
}

function RoundQueue({
  situationId,
  drafts,
  onDraftsChange,
  onSaved,
}: Omit<CheckTabProps, "situations" | "onSituationChange">) {
  const { rounds, error, saveAnswer } = useRounds(situationId);
  const [movedTo, setMovedTo] = useState<number | null>(null); // null = 아직 안 넘김
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const customRef = useRef<HTMLTextAreaElement>(null);

  const index = movedTo ?? firstUnanswered(rounds ?? []);
  const round = rounds?.[index];
  const draft = round ? (drafts[round.id] ?? draftOf(round)) : null;

  const change = (next: ToneforgeDraft) => {
    if (round && !saving) onDraftsChange((prev) => ({ ...prev, [round.id]: next }));
  };

  const moveTo = (next: number) => {
    setSaveError(null);
    setMovedTo(next);
  };

  // 휴대폰에서는 저장 버튼이 카드 아래라, 넘기면 다음 카드의 글감이 화면 위로 벗어난다
  useEffect(() => {
    if (movedTo !== null) headRef.current?.scrollIntoView({ block: "nearest" });
  }, [movedTo]);

  const save = async () => {
    if (!round || !draft || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      await saveAnswer(round.id, answerOf(draft));
      onDraftsChange((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => Number(id) !== round.id)));
      moveTo(index + 1);
      onSaved();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "저장 실패");
    } finally {
      setSaving(false);
    }
  };

  // 숫자 키 1~5 는 후보를 켜고 끄고, 6 은 직접 입력으로 간다. 글을 쓰는 중에는 숫자를 그대로 둔다
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const typing = e.target instanceof HTMLTextAreaElement
      || (e.target instanceof HTMLInputElement && e.target.type !== "checkbox");
    if (typing || e.repeat || e.metaKey || e.ctrlKey || e.altKey || !round || !draft) return;
    const candidate = round.candidates.find((c) => String(c.position) === e.key);
    if (candidate) {
      e.preventDefault();
      change(togglePick(draft, candidate.id));
    } else if (e.key === "6") {
      e.preventDefault();
      customRef.current?.focus();
    }
  });
  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (error) return <p role="alert" className="text-sm text-destructive">{error}</p>;
  if (!rounds) return <Skeleton className="h-96 rounded-xl" />;

  const previous = (
    <Button variant="outline" disabled={index === 0 || saving} onClick={() => moveTo(index - 1)} className="h-11 cursor-pointer px-4">
      이전
    </Button>
  );

  if (!round || !draft) {
    return (
      <Card className="items-start gap-2 px-4 sm:px-5">
        <p className="text-base font-semibold">지금 체크할 카드가 없어요</p>
        <p className="text-muted-foreground">Hermes나 Claude Code에 카드를 만들어 달라고 요청하세요.</p>
        {rounds.length > 0 && previous}
      </Card>
    );
  }

  const checkedCount = rounds.filter((r) => r.situation_id === round.situation_id && r.answered_at !== null).length;

  return (
    <Card className="px-4 sm:px-5">
      <div ref={headRef} className="flex scroll-mt-6 flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">{round.situation_name}</h2>
        <span className="text-muted-foreground">v{round.version_no} · 이 버전 {checkedCount}장 체크</span>
      </div>
      <p className="text-lg leading-normal font-semibold break-words whitespace-pre-wrap">{round.prompt}</p>

      <div role="group" aria-label="후보" className="space-y-2">
        {round.candidates.map((c) => {
          const picked = draft.pickedIds.includes(c.id);
          return (
            <label key={c.id} className={cn(optionClass(picked), "cursor-pointer")}>
              <Checkbox checked={picked} onCheckedChange={() => change(togglePick(draft, c.id))} className={CHECKBOX_CLASS} />
              <span className="min-w-0 break-words whitespace-pre-wrap">{c.text}</span>
              <KeyHint>{c.position}</KeyHint>
            </label>
          );
        })}
        <div className={cn(optionClass(draft.customPicked), "focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50")}>
          <Checkbox
            aria-label="6번 직접 입력 선택"
            checked={draft.customPicked}
            onCheckedChange={(checked) => {
              if (checked && !draft.customText.trim()) customRef.current?.focus();
              else change({ ...draft, customPicked: checked });
            }}
            className={CHECKBOX_CLASS}
          />
          <textarea
            ref={customRef}
            rows={1}
            aria-label="6번 직접 입력"
            placeholder="직접 입력"
            value={draft.customText}
            readOnly={saving}
            onChange={(e) => change(writeCustom(draft, e.target.value))}
            className="field-sizing-content min-w-0 flex-1 resize-none bg-transparent outline-none placeholder:text-muted-foreground"
          />
          <KeyHint>{6}</KeyHint>
        </div>
      </div>

      <Label className="flex-col items-start">
        메모
        <Input
          placeholder="예: 느낌표가 많아서 별로"
          value={draft.memo}
          readOnly={saving}
          onChange={(e) => change({ ...draft, memo: e.target.value })}
          className="h-11 font-normal md:text-base"
        />
      </Label>

      {saveError && <p role="alert" className="text-destructive">{saveError}</p>}

      <div className="flex justify-between gap-2">
        {previous}
        <Button disabled={saving} focusableWhenDisabled onClick={save} className="h-11 cursor-pointer px-4">
          {saving ? "저장 중..." : saveLabel(draft)}
        </Button>
      </div>
    </Card>
  );
}
