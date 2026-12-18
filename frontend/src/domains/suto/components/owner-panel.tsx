"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { SutoBoardError } from "../types";

interface OwnerPanelProps {
  settings: Record<string, unknown>;
  errors: SutoBoardError[];
  onCreate: (input: { ext_key: string; title: string; url?: string }) => Promise<string | null>;
  onChangeSetting: (key: string, value: unknown) => Promise<string | null>;
}

// 설정 키의 화면 이름. fields(자동화가 쓰는 필드 규칙)와 보드 화면에 전용 입력이 있는 키
// (데이트 avail, 장부 req·now, 2호선 seen_upto)는 JSON 편집 목록에서 뺀다.
const SETTING_LABELS: Record<string, string> = {
  base: "기준가 (항공 1인·숙소 1박, 원)",
  avg: "최근 14일 평균 1인가 (나라|종류|일수)",
  state: "자동화 상태",
};
const HIDDEN_SETTINGS = new Set(["fields", "avail", "req", "now", "seen_upto"]);
const settingLabel = (key: string) => SETTING_LABELS[key] ?? SETTING_LABELS[key.split(".")[0] ?? ""] ?? key;

// 오너 전용: 마지막 자동화 반영 이후 오류, 보드 설정(JSON), 항목 직접 추가.
export function OwnerPanel({ settings, errors, onCreate, onChangeSetting }: OwnerPanelProps) {
  const editable = Object.entries(settings).filter(([key]) => !HIDDEN_SETTINGS.has(key));
  return (
    <div className="space-y-3 rounded-lg border p-3 text-sm">
      {errors.length > 0 && (
        <section className="space-y-1">
          <h2 className="font-semibold text-destructive">마지막 반영 이후 오류 {errors.length}건</h2>
          <ul className="space-y-0.5">
            {errors.map((e) => (
              <li key={e.id} className="break-all">
                <span className="text-muted-foreground">{new Date(e.occurred_at).toLocaleString("ko-KR")} {e.source}</span>{" "}
                {e.message}
              </li>
            ))}
          </ul>
        </section>
      )}
      <details>
        <summary className="cursor-pointer font-semibold">설정 ({editable.length})</summary>
        <div className="mt-2 space-y-3">
          {editable.map(([key, value]) => (
            <SettingEditor key={key} name={key} value={value} onSave={onChangeSetting} />
          ))}
          <SettingEditor name="" value={{}} onSave={onChangeSetting} />
        </div>
      </details>
      <details>
        <summary className="cursor-pointer font-semibold">항목 직접 추가</summary>
        <CreateItemForm onCreate={onCreate} />
      </details>
    </div>
  );
}

function SettingEditor({
  name,
  value,
  onSave,
}: {
  name: string;
  value: unknown;
  onSave: (key: string, value: unknown) => Promise<string | null>;
}) {
  const [key, setKey] = useState(name);
  const [text, setText] = useState(JSON.stringify(value, null, 2));
  const [message, setMessage] = useState<string | null>(null);

  const save = async () => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return setMessage("JSON 형식이 아닙니다");
    }
    if (!key.trim()) return setMessage("키를 입력하세요");
    setMessage((await onSave(key.trim(), parsed)) ?? "저장했습니다");
  };

  return (
    <div className="space-y-1">
      {name ? (
        <p className="text-xs">
          {settingLabel(name)}
          {settingLabel(name) !== name && <span className="ml-1 font-mono text-muted-foreground">{name}</span>}
        </p>
      ) : (
        <Input value={key} placeholder="새 설정 키" aria-label="새 설정 키" onChange={(e) => setKey(e.target.value)} className="h-8" />
      )}
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label={`${name || "새"} 설정 값`}
        rows={Math.min(8, text.split("\n").length)}
        className="w-full rounded-md border bg-transparent p-2 font-mono text-xs"
      />
      <div className="flex items-center gap-2">
        <Button size="xs" variant="outline" onClick={save} className="cursor-pointer">저장</Button>
        {message && <span className="text-xs text-muted-foreground">{message}</span>}
      </div>
    </div>
  );
}

function CreateItemForm({ onCreate }: { onCreate: OwnerPanelProps["onCreate"] }) {
  const [extKey, setExtKey] = useState("");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const error = await onCreate({ ext_key: extKey.trim(), title: title.trim(), url: url.trim() || undefined });
    setMessage(error ?? "추가했습니다");
    if (!error) {
      setExtKey("");
      setTitle("");
      setUrl("");
    }
  };

  return (
    <form onSubmit={submit} className="mt-2 grid gap-2 sm:grid-cols-[1fr_2fr_2fr_auto]">
      <Input value={extKey} required placeholder="키 (mn-…)" aria-label="키" onChange={(e) => setExtKey(e.target.value)} />
      <Input value={title} required placeholder="제목" aria-label="제목" onChange={(e) => setTitle(e.target.value)} />
      <Input value={url} type="url" placeholder="링크" aria-label="링크" onChange={(e) => setUrl(e.target.value)} />
      <Button type="submit" className="cursor-pointer">추가</Button>
      {message && <p className="text-xs text-muted-foreground sm:col-span-4">{message}</p>}
    </form>
  );
}
