import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { SutoBoard } from "../types";

// 보드가 아닌 오너 전용 화면
export const PHONE = "phone"; // 서브폰 알림 기록
export const ACTIONS = "actions"; // 응모 행동 기록

// 보드 바로가기. 오너에게는 맨 뒤에 행동 기록·폰 알림도 보인다.
export function SutoNav({ current, boards, owner }: { current: string; boards: SutoBoard[]; owner: boolean }) {
  const link = (key: string, title: string, dim?: boolean, errors = 0) => (
    <Link
      key={key}
      href={`/suto/${key}`}
      aria-current={key === current ? "page" : undefined}
      className={cn(
        "shrink-0 cursor-pointer rounded-full border px-3 py-1 text-sm whitespace-nowrap transition-colors duration-200",
        key === current ? "bg-primary text-primary-foreground" : "hover:bg-muted",
        dim && "opacity-60",
      )}
    >
      {title}
      {errors > 0 && <Badge variant="destructive" className="ml-1">{errors}</Badge>}
    </Link>
  );
  return (
    <nav aria-label="보드 바로가기" className="flex gap-1 max-md:overflow-x-auto max-md:[scrollbar-width:none] md:flex-wrap">
      {boards.map((b) => link(b.board, b.title, b.hidden, owner ? b.error_count : 0))}
      {owner && link(ACTIONS, "행동 기록")}
      {owner && link(PHONE, "폰 알림")}
    </nav>
  );
}
