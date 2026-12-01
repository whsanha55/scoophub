"use client";

import { useId } from "react";
import { NumericFormat } from "react-number-format";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

interface NumberInputProps {
  label: string;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  suffix?: string;
  placeholder?: string;
  min?: number;
  max?: number;
  estimated?: boolean;
  helpText?: string;
}

export default function NumberInput({
  label,
  value,
  onChange,
  suffix = "원",
  placeholder = "0",
  estimated = false,
  helpText,
}: NumberInputProps) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <Label htmlFor={id} className="text-sm font-medium">{label}</Label>
        {estimated && (
          <Badge variant="secondary" className="text-xs font-normal">
            추정
          </Badge>
        )}
      </div>
      <div className="relative">
        <NumericFormat
          id={id}
          value={value ?? ""}
          onValueChange={(values) => {
            onChange(values.floatValue);
          }}
          thousandSeparator=","
          placeholder={placeholder}
          className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring pr-10"
        />
        {suffix && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
            {suffix}
          </span>
        )}
      </div>
      {helpText && (
        <p className="text-xs text-muted-foreground">{helpText}</p>
      )}
    </div>
  );
}
