"use client";

import { useParams } from "next/navigation";
import { SutoBoardView } from "@/domains/suto/components/suto-board-view";

// 보드를 바꾸면 월 필터 등 보드별 상태를 새로 시작한다.
export default function SutoBoardPage() {
  const { board } = useParams<{ board: string }>();
  return <SutoBoardView key={board} board={board} />;
}
