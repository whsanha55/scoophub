"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MAX_POINTS, pointFrom } from "../lib/forms";
import type { PointForm, PointItem } from "../lib/forms";
import type { KakaoMapProps } from "../lib/kakao-map";
import { PointDialog } from "./point-dialog";

interface PointListProps extends KakaoMapProps {
  // "핀"·"목적지"
  kindLabel: string;
  description: string;
  namePlaceholder: string;
  items: PointItem[];
  onChange: (items: PointItem[]) => void;
  newKey: () => string;
}

// 열린 창. key 는 창을 열 때마다 바뀌어 폼 상태를 새로 시작한다. item 이 null 이면 추가 창이다.
interface DialogState {
  key: string;
  item: PointItem | null;
}

// 핀이나 목적지 목록: 줄마다 이름·위치와 수정·삭제, 맨 아래 [+ 추가](최대 10개).
export function PointList({
  kindLabel,
  description,
  namePlaceholder,
  items,
  onChange,
  newKey,
  kakaoJsKey,
  kakaoJsSdkUrl,
}: PointListProps) {
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const full = items.length >= MAX_POINTS;

  const save = (form: PointForm) => {
    const editing = dialog?.item ?? null;
    if (editing === null) {
      onChange([...items, pointFrom(form, newKey())]);
    } else {
      onChange(items.map((item) => (item.key === editing.key ? pointFrom(form, editing.key) : item)));
    }
  };

  return (
    <section aria-label={`${kindLabel} 목록`} className="min-w-0 space-y-2 rounded-xl border border-border p-4">
      <h2 className="text-sm font-medium">
        {kindLabel}{" "}
        <span className="text-muted-foreground">
          {items.length}/{MAX_POINTS}
        </span>
      </h2>
      <p className="text-xs text-muted-foreground">{description}</p>
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-3 text-center text-sm text-muted-foreground">
          아직 비어 있어요. 아래 [+ {kindLabel}] 버튼으로 추가해 주세요.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {items.map((item) => (
            <li key={item.key} className="flex items-center gap-2 py-1.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium [overflow-wrap:anywhere]">{item.name}</p>
                {/* 이름을 비워 주소로 채웠으면 같은 글자를 두 번 보이지 않는다 */}
                {item.label !== item.name && (
                  <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{item.label}</p>
                )}
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setDialog({ key: newKey(), item })}
                aria-label={`${item.name} 수정`}
                className="cursor-pointer"
              >
                <Pencil />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => onChange(items.filter((other) => other.key !== item.key))}
                aria-label={`${item.name} 삭제`}
                className="cursor-pointer"
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Button
        variant="outline"
        size="sm"
        onClick={() => setDialog({ key: newKey(), item: null })}
        disabled={full}
        className="cursor-pointer"
      >
        <Plus /> {kindLabel}
      </Button>
      {full && <p className="text-xs text-muted-foreground">최대 {MAX_POINTS}개까지 넣을 수 있어요.</p>}

      {dialog !== null && (
        <PointDialog
          key={dialog.key}
          kindLabel={kindLabel}
          namePlaceholder={namePlaceholder}
          item={dialog.item}
          onOpenChange={(open) => {
            if (!open) setDialog(null);
          }}
          onSave={save}
          kakaoJsKey={kakaoJsKey}
          kakaoJsSdkUrl={kakaoJsSdkUrl}
        />
      )}
    </section>
  );
}
