"use client";

import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type FormSelectOption = {
  value: string;
  label: string;
};

type FormSelectProps = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: FormSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  size?: "sm" | "md";
  className?: string;
};

export function FormSelect({
  id,
  value,
  onChange,
  options,
  placeholder = "Select…",
  disabled,
  size = "md",
  className,
}: FormSelectProps) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);
  const isSm = size === "sm";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        id={id}
        type="button"
        disabled={disabled}
        className={cn(
          "flex w-full items-center justify-between gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-left cursor-pointer disabled:cursor-not-allowed disabled:opacity-50",
          isSm ? "h-8 px-2 text-xs" : "h-11 px-3 text-sm",
          !selected && "text-zinc-400",
          className
        )}
      >
        <span className="truncate">{selected?.label ?? placeholder}</span>
        <ChevronDown className={cn("shrink-0 opacity-50", isSm ? "h-3.5 w-3.5" : "h-4 w-4")} />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={4}
        className="w-[min(100vw-2rem,var(--anchor-width,18rem))] max-h-60 overflow-y-auto p-1 gap-0"
      >
        {options.map((option) => (
          <button
            key={option.value || "__empty__"}
            type="button"
            onClick={() => {
              onChange(option.value);
              setOpen(false);
            }}
            className={cn(
              "flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800",
              isSm ? "text-xs" : "text-sm",
              value === option.value && "bg-zinc-100 dark:bg-zinc-800 font-medium"
            )}
          >
            <Check
              className={cn(
                "h-4 w-4 shrink-0",
                value === option.value ? "opacity-100" : "opacity-0"
              )}
            />
            <span className="truncate">{option.label}</span>
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}
