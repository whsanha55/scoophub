import { Card, CardContent } from "@/components/ui/card";

interface ResultCardProps {
  label: string;
  amount: number;
  isRefund?: boolean;
  size?: "default" | "large";
}

export default function ResultCard({
  label,
  amount,
  isRefund,
  size = "default",
}: ResultCardProps) {
  const color =
    isRefund === undefined
      ? "text-foreground"
      : isRefund
        ? "text-green-600 dark:text-green-400"
        : "text-red-600 dark:text-red-400";

  const prefix = isRefund === undefined ? "" : isRefund ? "+" : "";
  const formatted = `${prefix}${Math.round(Math.abs(amount)).toLocaleString("ko-KR")}원`;

  return (
    <Card>
      <CardContent className={size === "large" ? "py-6" : "py-4"}>
        <p className="text-sm text-muted-foreground mb-1">{label}</p>
        <p
          className={`font-bold ${color} ${size === "large" ? "text-3xl" : "text-xl"}`}
          aria-live="polite"
        >
          {formatted}
        </p>
        {isRefund !== undefined && (
          <p className="text-xs text-muted-foreground mt-1">
            {isRefund ? "환급 예상" : "추가 납부 예상"}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
