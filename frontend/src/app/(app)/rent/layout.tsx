import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "전월세 비교",
  description:
    "전세 vs 월세, 전세대출 한도/이자, 전환율, 보증보험, 월세 세액공제 비교.",
};

export default function RentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
