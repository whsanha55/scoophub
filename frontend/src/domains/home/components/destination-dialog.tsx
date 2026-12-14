"use client";

import { useId, useState } from "react";
import type { FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  MODE_OPTIONS,
  VISITS_PER_WEEK_MAX,
  destinationFormFrom,
  destinationInputFrom,
  emptyDestinationForm,
  submitBlockedReason,
  validateDestinationForm,
} from "../lib/forms";
import type { DestinationForm } from "../lib/forms";
import type { KakaoMapProps, PlaceSource } from "../lib/kakao-map";
import type { Destination, DestinationInput, Place } from "../types";
import { PlaceSearch } from "./place-search";

interface DestinationDialogProps extends KakaoMapProps {
  open: boolean;
  // null 이면 추가, 아니면 수정
  destination: Destination | null;
  onOpenChange: (open: boolean) => void;
  onSave: (input: DestinationInput) => Promise<boolean>;
  // 추가할 때는 없다
  onDelete: (() => Promise<boolean>) | null;
  error: string | null;
}

// 목적지 추가·수정 창. 이름·장소 검색·주 횟수·도착 시각·최대 허용 시간·이동 수단·주차비·측정·점수 포함 여부.
export function DestinationDialog({
  open,
  destination,
  onOpenChange,
  onSave,
  onDelete,
  error,
  kakaoJsKey,
  kakaoJsSdkUrl,
}: DestinationDialogProps) {
  const [form, setForm] = useState<DestinationForm>(() =>
    destination === null ? emptyDestinationForm() : destinationFormFrom(destination),
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // 지도로 고른 위치의 주소를 찾는 중이다 — 그동안은 저장하지 못하게 한다(그 사이에 저장하면 주소가 빈 채로 남는다).
  const [geocoding, setGeocoding] = useState(false);
  const submitBlocked = submitBlockedReason(geocoding);
  const ids = { name: useId(), visits: useId(), arrive: useId(), max: useId(), mode: useId(), parking: useId() };

  // 장소를 고르면 위치가 정해진다. 검색 결과를 고를 때 이름이 비어 있거나 전에 고른 장소 이름 그대로면 이름도 함께
  // 채운다. 지도에서 고를 때는 이름을 건드리지 않는다 — 지도로 고른 자리의 장소 이름은 주소라서 목적지 이름으로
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
    const problem = validateDestinationForm(form);
    if (problem !== null) {
      setFormError(problem);
      return;
    }
    setSaving(true);
    setFormError(null);
    const ok = await onSave(destinationInputFrom(form));
    setSaving(false);
    if (ok) onOpenChange(false);
  };

  const remove = async () => {
    if (destination === null || onDelete === null) return;
    const message = `'${destination.name}' 목적지를 지울까요? 그 구간의 측정 표본도 함께 지워집니다.`;
    if (!window.confirm(message)) return;
    const ok = await onDelete();
    if (ok) onOpenChange(false);
  };

  const shownError = formError ?? error;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{destination === null ? "목적지 추가" : "목적지 수정"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3" noValidate>
          <div className="space-y-1">
            <Label htmlFor={ids.name}>이름</Label>
            <Input
              id={ids.name}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="예: 회사 A"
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
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor={ids.visits}>주 횟수</Label>
              <Input
                id={ids.visits}
                inputMode="numeric"
                value={form.visits_per_week}
                onChange={(e) => setForm({ ...form, visits_per_week: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor={ids.arrive}>도착 시각</Label>
              <Input
                id={ids.arrive}
                type="time"
                value={form.arrive_time}
                onChange={(e) => setForm({ ...form, arrive_time: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor={ids.max}>최대 허용 시간(분, 선택)</Label>
              <Input
                id={ids.max}
                inputMode="numeric"
                value={form.max_minutes}
                onChange={(e) => setForm({ ...form, max_minutes: e.target.value })}
                placeholder="예: 60"
              />
            </div>
            <div className="space-y-1">
              <Label id={ids.mode}>이동 수단</Label>
              <div role="group" aria-labelledby={ids.mode} className="flex gap-1">
                {MODE_OPTIONS.map((option) => (
                  <Button
                    key={option.value}
                    type="button"
                    size="sm"
                    variant={form.mode === option.value ? "default" : "outline"}
                    aria-pressed={form.mode === option.value}
                    onClick={() => setForm({ ...form, mode: option.value })}
                    className="cursor-pointer"
                  >
                    {option.label}
                  </Button>
                ))}
              </div>
            </div>
            {form.mode === "CAR" && (
              <div className="space-y-1">
                <Label htmlFor={ids.parking}>주차비(원/방문, 선택)</Label>
                <Input
                  id={ids.parking}
                  inputMode="numeric"
                  value={form.parking_won}
                  onChange={(e) => setForm({ ...form, parking_won: e.target.value })}
                  placeholder="예: 5000"
                />
              </div>
            )}
          </div>
          <Label className="flex items-center gap-2 font-normal">
            <Checkbox
              checked={form.enabled}
              onCheckedChange={(checked) => setForm({ ...form, enabled: checked === true })}
            />
            측정·점수에 포함
          </Label>
          <p className="text-xs text-muted-foreground">
            주 횟수는 1~{VISITS_PER_WEEK_MAX}. 도착 시각은 출근 슬롯(07:30·08:00·08:30·09:00) 기준이고 기본은 08:30
            이다. &quot;측정·점수에 포함&quot;을 끄면 출근 슬롯 측정과 점수 계산, 순위표 열에서 뺀다.
          </p>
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
            {destination !== null && onDelete !== null && (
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
              {saving ? "저장 중…" : destination === null ? "추가" : "저장"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
