"use client";

import { useId, useState } from "react";
import type { FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  candidateFormFrom,
  candidateInputFrom,
  emptyCandidateForm,
  submitBlockedReason,
  validateCandidateForm,
} from "../lib/forms";
import type { CandidateForm } from "../lib/forms";
import type { KakaoMapProps, PlaceSource } from "../lib/kakao-map";
import type { Candidate, CandidateInput, Place } from "../types";
import { PlaceSearch } from "./place-search";

interface CandidateDialogProps extends KakaoMapProps {
  open: boolean;
  // null 이면 추가, 아니면 수정
  candidate: Candidate | null;
  onOpenChange: (open: boolean) => void;
  onSave: (input: CandidateInput) => Promise<boolean>;
  // 추가할 때는 없다
  onDelete: (() => Promise<boolean>) | null;
  error: string | null;
}

// 후보지 추가·수정 창. 이름·장소 검색(지도로 고르기). 메모는 상세 패널에서만 고친다.
export function CandidateDialog({
  open,
  candidate,
  onOpenChange,
  onSave,
  onDelete,
  error,
  kakaoJsKey,
  kakaoJsSdkUrl,
}: CandidateDialogProps) {
  const [form, setForm] = useState<CandidateForm>(() =>
    candidate === null ? emptyCandidateForm() : candidateFormFrom(candidate),
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // 지도로 고른 위치의 주소를 찾는 중이다 — 그동안은 저장하지 못하게 한다(그 사이에 저장하면 주소가 빈 채로 남는다).
  const [geocoding, setGeocoding] = useState(false);
  const submitBlocked = submitBlockedReason(geocoding);
  const nameId = useId();

  // 장소를 고르면 위치가 정해진다. 검색 결과를 고를 때 이름이 비어 있거나 전에 고른 장소 이름 그대로면 이름도 함께
  // 채운다. 지도에서 고를 때는 이름을 건드리지 않는다 — 지도로 고른 자리의 장소 이름은 주소라서 후보지 이름으로
  // 어울리지 않고, 검색 뒤에 핀을 조금 옮긴 경우에도 사용자가 둔 이름은 그대로 남아야 한다.
  const choosePlace = (place: Place, source: PlaceSource) => {
    setForm((prev) => {
      const fillName = source === "search" && (prev.name.trim() === "" || prev.name === prev.place?.place_name);
      return { ...prev, place, name: fillName ? place.place_name : prev.name };
    });
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (geocoding) return;
    const problem = validateCandidateForm(form);
    if (problem !== null) {
      setFormError(problem);
      return;
    }
    setSaving(true);
    setFormError(null);
    const ok = await onSave(candidateInputFrom(form));
    setSaving(false);
    if (ok) onOpenChange(false);
  };

  const remove = async () => {
    if (candidate === null || onDelete === null) return;
    const message = `'${candidate.name}' 후보지를 지울까요? 그 구간의 측정 표본도 함께 지워집니다.`;
    if (!window.confirm(message)) return;
    const ok = await onDelete();
    if (ok) onOpenChange(false);
  };

  const shownError = formError ?? error;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{candidate === null ? "후보지 추가" : "후보지 수정"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3" noValidate>
          <div className="space-y-1">
            <Label htmlFor={nameId}>이름</Label>
            <Input
              id={nameId}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="예: 판교 백현동 아파트"
              maxLength={100}
            />
          </div>
          <PlaceSearch
            label="위치"
            selected={form.place}
            onSelect={choosePlace}
            onClear={() => setForm({ ...form, place: null })}
            onGeocodingChange={setGeocoding}
            kakaoJsKey={kakaoJsKey}
            kakaoJsSdkUrl={kakaoJsSdkUrl}
          />
          {shownError !== null && (
            <p role="alert" className="text-sm text-destructive">
              {shownError}
            </p>
          )}
          {submitBlocked !== null && (
            <p role="status" className="text-xs text-muted-foreground">
              {submitBlocked}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            {candidate !== null && onDelete !== null && (
              <Button
                type="button"
                variant="destructive"
                onClick={remove}
                disabled={saving}
                className="mr-auto cursor-pointer"
              >
                <Trash2 /> 삭제
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
              className="cursor-pointer"
            >
              취소
            </Button>
            <Button
              type="submit"
              disabled={saving || geocoding}
              title={submitBlocked ?? undefined}
              className="cursor-pointer"
            >
              {saving ? "저장 중…" : candidate === null ? "추가" : "저장"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
