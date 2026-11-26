import clsx from "clsx";
import { useRef } from "react";
import { sortedYardages, yardageOptionLabel, type YardageRule } from "@domain/yardage.ts";

/**
 * Segmented yardage buttons ("3 yds · 4 yds · 5 yds · 6 yds" or
 * "6 yds (1 piece) · 12 yds (2 pieces)"). A radiogroup with roving tabindex + arrow keys.
 * Options that stock can't cover are disabled.
 */
export function YardageSelector({
  rule,
  value,
  onChange,
  availableYards,
}: {
  rule: YardageRule;
  value: number;
  onChange: (yards: number) => void;
  availableYards: number;
}) {
  const options = sortedYardages(rule);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = (y: number) => y <= availableYards;

  const move = (from: number, dir: 1 | -1) => {
    for (let i = 1; i <= options.length; i++) {
      const idx = (from + dir * i + options.length) % options.length;
      if (enabled(options[idx])) {
        onChange(options[idx]);
        refs.current[idx]?.focus();
        return;
      }
    }
  };

  return (
    <div role="radiogroup" aria-label="Length" className="flex flex-wrap gap-2">
      {options.map((y, i) => {
        const checked = y === value;
        const disabled = !enabled(y);
        return (
          <button
            key={y}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-disabled={disabled}
            disabled={disabled}
            tabIndex={checked || (!options.includes(value) && i === 0) ? 0 : -1}
            onClick={() => onChange(y)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                e.preventDefault();
                move(i, 1);
              } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                e.preventDefault();
                move(i, -1);
              }
            }}
            className={clsx(
              "min-h-[44px] rounded-full border px-4 text-sm font-medium transition",
              checked ? "border-ink bg-ink text-white" : "border-line-strong bg-white text-ink hover:border-ink",
              disabled && "cursor-not-allowed border-dashed text-muted-light line-through hover:border-line-strong",
            )}
          >
            {yardageOptionLabel(rule, y)}
          </button>
        );
      })}
    </div>
  );
}
