import clsx from "clsx";
import { formatNaira } from "@/lib/format";
import { unitPriceSuffix } from "@domain/yardage.ts";

/** "From ₦8,000 / yard" with strikethrough when a campaign applies. */
export function UnitPrice({
  unitPrice,
  effectiveUnitPrice,
  pricingUnitYards,
  from = false,
  size = "md",
  className,
}: {
  unitPrice: number;
  effectiveUnitPrice: number;
  pricingUnitYards: number;
  from?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const onSale = effectiveUnitPrice < unitPrice;
  const suffix = unitPriceSuffix({ pricingUnitYards });
  return (
    <p className={clsx("flex flex-wrap items-baseline gap-x-2", className)}>
      {from && <span className="text-xs text-muted">From</span>}
      <span className={clsx("font-semibold tabular-nums", size === "lg" ? "text-2xl" : size === "sm" ? "text-sm" : "text-base")}>
        {formatNaira(effectiveUnitPrice)}
        <span className="ml-1 text-xs font-normal text-muted">{suffix}</span>
      </span>
      {onSale && (
        <s className="text-sm text-muted tabular-nums" aria-label={`was ${formatNaira(unitPrice)}`}>
          {formatNaira(unitPrice)}
        </s>
      )}
    </p>
  );
}
