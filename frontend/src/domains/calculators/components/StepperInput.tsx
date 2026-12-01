"use client";

import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

interface StepperInputProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  suffix?: string;
}

export default function StepperInput({
  label,
  value,
  onChange,
  min = 0,
  max = 10,
  suffix = "명",
}: StepperInputProps) {
  return (
    <div className="space-y-1.5">
      <Label className="text-sm font-medium">{label}</Label>
      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-8 w-8"
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          aria-label={`${label} 1${suffix} 감소`}
        >
          −
        </Button>
        <span className="text-sm font-medium w-12 text-center" aria-live="polite">
          {value}{suffix}
        </span>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-8 w-8"
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          aria-label={`${label} 1${suffix} 증가`}
        >
          +
        </Button>
      </div>
    </div>
  );
}
