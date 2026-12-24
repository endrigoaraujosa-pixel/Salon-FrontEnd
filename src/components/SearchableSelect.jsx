import React, { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Search, ChevronDown, Check } from "lucide-react";
import { cn } from "@/lib/utils";

export default function SearchableSelect({
  options = [],
  value = "",
  onValueChange,
  placeholder = "Selecione...",
  searchPlaceholder = "Buscar...",
  emptyText = "Nenhum resultado encontrado.",
  className = "",
  triggerTestId = "",
  triggerRef,
  disabled = false,
  contentClassName = "",
  wrapSelectedLabel = false,
  wrapOptionLabels = false,
  filterOption = (option, term) => option.label.toLowerCase().includes(term.toLowerCase())
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const selectedOption = options.find((opt) => opt.value === value);

  const filteredOptions = options.filter(option => filterOption(option, search));

  return (
    <Popover open={open && !disabled} onOpenChange={(nextOpen) => {
      if (disabled) return;
      setOpen(nextOpen);
      if (!nextOpen) setSearch("");
    }}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          disabled={disabled}
          variant="outline"
          ref={triggerRef}
          role="combobox"
          aria-expanded={open}
          data-testid={triggerTestId}
          className={cn(
            "w-full justify-between bg-white dark:bg-zinc-950 text-left font-normal border-zinc-200 dark:border-zinc-800 h-10 px-3",
            "text-zinc-900 hover:text-zinc-900 dark:text-zinc-100 dark:hover:text-zinc-100 hover:bg-zinc-50/50 dark:hover:bg-zinc-900/50",
            className,
            wrapSelectedLabel && "h-auto min-h-9 py-1.5"
          )}
        >
          <span className={cn(wrapSelectedLabel ? "min-w-0 flex-1 whitespace-normal break-words text-left" : "truncate")}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className={cn("w-[var(--radix-popover-trigger-width)] p-1 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 shadow-lg rounded-lg z-50", contentClassName)}>
        <div className="flex items-center border-b border-zinc-100 dark:border-zinc-800 px-3 py-1 bg-zinc-50/50 dark:bg-zinc-900/50 rounded-t-lg">
          <Search className="mr-2 h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400" />
          <Input
            aria-label={searchPlaceholder}
            placeholder={searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex h-9 w-full rounded-md bg-transparent py-2 text-sm outline-none border-none focus-visible:ring-0 focus-visible:ring-offset-0 px-0 placeholder:text-zinc-400 dark:placeholder:text-zinc-400 text-zinc-900 dark:text-zinc-100"
          />
        </div>
        <div className="max-h-[220px] overflow-y-auto p-1 space-y-0.5">
          {filteredOptions.length === 0 ? (
            <div className="py-6 text-center text-sm text-zinc-400 dark:text-zinc-400 font-medium">
              {emptyText}
            </div>
          ) : (
            filteredOptions.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onValueChange(opt.value);
                    setOpen(false);
                    setSearch("");
                  }}
                  className={cn(
                    "flex w-full items-center justify-between rounded-md px-3 py-2 text-sm text-left hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors",
                    isSelected 
                      ? "bg-[#EAF0EE] dark:bg-[#1E2D2A] text-[#3A4F4A] dark:text-[#84A59D] font-semibold" 
                      : "text-zinc-700 dark:text-zinc-300"
                  )}
                >
                  <span className={cn(wrapOptionLabels ? "min-w-0 flex-1 whitespace-normal break-words [overflow-wrap:anywhere]" : "truncate")}>{opt.label}</span>
                  {isSelected && <Check className="h-4 w-4 text-[#3A4F4A] dark:text-[#84A59D] shrink-0" />}
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
