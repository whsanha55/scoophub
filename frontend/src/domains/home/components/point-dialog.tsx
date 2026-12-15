"use client";

import { useId, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { POINT_NAME_MAX_LENGTH, emptyPointForm, pointFormFrom, submitBlockedReason, validatePointForm } from "../lib/forms";
import type { PointForm, PointItem } from "../lib/forms";
import type { KakaoMapProps } from "../lib/kakao-map";
import type { Place } from "../types";
import { PlaceSearch } from "./place-search";

interface PointDialogProps extends KakaoMapProps {
  // "핀"·"목적지"
  kindLabel: string;
  namePlaceholder: string;
  // null 이면 추가, 아니면 수정
  item: PointItem | null;
  onOpenChange: (open: boolean) => void;
  onSave: (form: PointForm) => void;
}

// 핀·목적지 추가·수정 창. 이름과 장소 검색(지도로 고르기). 서버에 저장하지 않고 화면 목록만 바꾼다.
export function PointDialog({
  kindLabel,
  namePlaceholder,
  item,
  onOpenChange,
  onSave,
  kakaoJsKey,
  kakaoJsSdkUrl,
}: PointDialogProps) {
  const [form, setForm] = useState<PointForm>(() => (item === null ? emptyPointForm() : pointFormFrom(item)));
  const [formError, setFormError] = useState<string | null>(null);
  // 지도로 고른 위치의 주소를 찾는 중이다 — 그동안은 저장하지 못하게 한다(그 사이에 저장하면 주소가 빈 채로 남는다).
  const [geocoding, setGeocoding] = useState(false);
  const submitBlocked = submitBlockedReason(geocoding);
  const nameId = useId();

  // 장소를 고르면 위치가 정해진다. 이름이 비어 있거나 전에 고른 장소 이름 그대로면 이름도 함께 채운다(검색은 장소명,
  // 지도는 주소). 직접 고친 이름은 건드리지 않는다.
  const choosePlace = (place: Place) => {
    setForm((prev) => {
      const fillName = prev.name.trim() === "" || prev.name === prev.place?.place_name;
      return { ...prev, place, name: fillName ? place.place_name.slice(0, POINT_NAME_MAX_LENGTH) : prev.name };
    });
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (geocoding) return;
    const problem = validatePointForm(form);
    if (problem !== null) {
      setFormError(problem);
      return;
    }
    onSave(form);
    onOpenChange(false);
  };

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {kindLabel} {item === null ? "추가" : "수정"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3" noValidate>
          {/* 추가할 때는 이름을 묻지 않는다 — 고른 장소 이름(없으면 주소)을 쓴다. 별칭은 수정에서 바꾼다 */}
          {item !== null && (
            <div className="space-y-1">
              <Label htmlFor={nameId}>
                이름 <span className="font-normal text-muted-foreground">(비우면 장소 이름)</span>
              </Label>
              <Input
                id={nameId}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder={namePlaceholder}
                maxLength={POINT_NAME_MAX_LENGTH}
              />
            </div>
          )}
          <PlaceSearch
            label="위치"
            selected={form.place}
            onSelect={choosePlace}
            onClear={() => setForm({ ...form, place: null })}
            onGeocodingChange={setGeocoding}
            kakaoJsKey={kakaoJsKey}
            kakaoJsSdkUrl={kakaoJsSdkUrl}
          />
          {formError !== null && (
            <p role="alert" className="text-sm text-destructive">
              {formError}
            </p>
          )}
          {submitBlocked !== null && (
            <p role="status" className="text-xs text-muted-foreground">
              {submitBlocked}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="cursor-pointer">
              취소
            </Button>
            <Button type="submit" disabled={geocoding} title={submitBlocked ?? undefined} className="cursor-pointer">
              {item === null ? "추가" : "저장"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
