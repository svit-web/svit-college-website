"use client";

import { useMemo, useState } from "react";
import { Check, ChevronsUpDown, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";

export interface ComboboxOption {
  value: string;
  label: string;
}

interface SearchableComboboxProps {
  value: string;
  onChange: (value: string) => void;
  options: ComboboxOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  allowClear?: boolean;
  required?: boolean;
  disabled?: boolean;
}

export function SearchableCombobox({
  value,
  onChange,
  options,
  placeholder = "-- Select --",
  searchPlaceholder = "Search...",
  emptyText = "No matching records found.",
  allowClear = false,
  required = false,
  disabled = false,
}: SearchableComboboxProps) {
  const [open, setOpen] = useState(false);

  const selectedLabel = useMemo(() => {
    if (!value) return "";
    return options.find((opt) => opt.value === value)?.label ?? value;
  }, [options, value]);

  return (
    <div className="relative w-full">
      {required && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          value={value}
          onChange={() => {}}
          required
          className="sr-only pointer-events-none"
        />
      )}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            role="combobox"
            aria-expanded={open}
            disabled={disabled}
            className={cn(
              "flex w-full items-center justify-between gap-2 rounded border border-slate-200 bg-white px-3 py-2 text-left text-sm transition focus:border-crimson focus:outline-none focus:ring-1 focus:ring-crimson/50 disabled:cursor-not-allowed disabled:opacity-60",
              selectedLabel ? "text-slate-900" : "text-slate-500",
            )}
          >
            <span className="truncate">{selectedLabel || placeholder}</span>
            <span className="flex shrink-0 items-center gap-1">
              {allowClear && value && !disabled && (
                <span
                  role="button"
                  tabIndex={0}
                  aria-label="Clear selection"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onChange("");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      e.stopPropagation();
                      onChange("");
                    }
                  }}
                  className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </span>
              )}
              <ChevronsUpDown className="h-4 w-4 text-slate-400" />
            </span>
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="z-[70] w-[var(--radix-popover-trigger-width)] border border-slate-200 bg-white p-0 shadow-lg"
        >
          <Command>
            <CommandInput placeholder={searchPlaceholder} />
            <CommandList className="max-h-60">
              <CommandEmpty>{emptyText}</CommandEmpty>
              <CommandGroup>
                {allowClear && (
                  <CommandItem
                    value="__none__ clear selection none"
                    onSelect={() => {
                      onChange("");
                      setOpen(false);
                    }}
                    className="text-slate-500 italic"
                  >
                    <Check
                      className={cn("h-4 w-4", !value ? "opacity-100 text-crimson" : "opacity-0")}
                    />
                    <span>{placeholder}</span>
                  </CommandItem>
                )}
                {options.map((opt) => {
                  const isSelected = value === opt.value;
                  return (
                    <CommandItem
                      key={opt.value}
                      value={`${opt.label} ${opt.value}`}
                      onSelect={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                    >
                      <Check
                        className={cn(
                          "h-4 w-4 shrink-0",
                          isSelected ? "opacity-100 text-crimson" : "opacity-0",
                        )}
                      />
                      <span className="truncate">{opt.label}</span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
