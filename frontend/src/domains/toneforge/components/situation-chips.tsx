import { Button } from "@/components/ui/button";

interface SituationChipsProps<T> {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

export function SituationChips<T extends number | null>({ options, value, onChange }: SituationChipsProps<T>) {
  return (
    <div role="group" aria-label="상황" className="flex flex-wrap gap-2">
      {options.map((o) => (
        <Button
          key={o.value}
          variant={o.value === value ? "default" : "outline"}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className="h-11 max-w-full cursor-pointer rounded-full px-4"
        >
          <span className="truncate">{o.label}</span>
        </Button>
      ))}
    </div>
  );
}
