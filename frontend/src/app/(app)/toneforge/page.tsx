"use client";

import { useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/shared/hooks/use-auth";
import { CheckTab, type Drafts } from "@/domains/toneforge/components/check-tab";
import { SituationTab } from "@/domains/toneforge/components/situation-tab";
import { VersionTab } from "@/domains/toneforge/components/version-tab";
import { useSituations } from "@/domains/toneforge/hooks/use-toneforge";

export default function ToneforgePage() {
  const { user, loading } = useAuth();

  if (loading) return <Skeleton className="h-40 rounded-xl" />;
  // 오너의 말투 기록이라 관리자 전용이다 (API 도 @SuperOnly).
  if (!user?.is_super) {
    return (
      <div className="py-12 text-center text-muted-foreground">
        Toneforge는 관리자 로그인 후 사용할 수 있습니다
      </div>
    );
  }
  return <Toneforge />;
}

function Toneforge() {
  const { situations, error, reload } = useSituations();
  const [tab, setTab] = useState("check");
  const [situationId, setSituationId] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<Drafts>({});

  const openTab = (next: string) => {
    setTab(next);
    reload(); // 자동화가 그사이 넣은 카드·버전을 건수에 맞춘다
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <h1 className="text-2xl font-bold">Toneforge</h1>
      <Tabs value={tab} onValueChange={openTab} className="gap-4">
        <TabsList variant="line" aria-label="Toneforge 화면" className="w-full justify-start border-b group-data-horizontal/tabs:h-11">
          <TabsTrigger value="check" className="flex-none cursor-pointer px-3 text-base">체크하기</TabsTrigger>
          <TabsTrigger value="version" className="flex-none cursor-pointer px-3 text-base">버전</TabsTrigger>
          <TabsTrigger value="situation" className="flex-none cursor-pointer px-3 text-base">상황</TabsTrigger>
        </TabsList>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {!situations && !error && <Skeleton className="h-96 rounded-xl" />}
        {situations && (
          <>
            <TabsContent value="check">
              <CheckTab
                situations={situations}
                situationId={situationId}
                onSituationChange={setSituationId}
                drafts={drafts}
                onDraftsChange={setDrafts}
                onSaved={reload}
              />
            </TabsContent>
            <TabsContent value="version">
              <VersionTab situations={situations} />
            </TabsContent>
            <TabsContent value="situation">
              <SituationTab
                situations={situations}
                onChanged={reload}
                onOpenCards={(id) => {
                  setSituationId(id);
                  openTab("check");
                }}
              />
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  );
}
