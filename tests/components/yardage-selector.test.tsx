import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { YardageSelector } from "@/components/product/YardageSelector";
import { perPieceRule, perYardRule } from "../fixtures";

function Harness({ rule, available, initial }: { rule: typeof perYardRule; available: number; initial: number }) {
  const [v, setV] = useState(initial);
  return <YardageSelector rule={rule} value={v} onChange={setV} availableYards={available} />;
}

describe("YardageSelector", () => {
  it("renders per-yard options and disables lengths stock can't cover", () => {
    render(<Harness rule={perYardRule} available={5} initial={3} />);
    expect(screen.getByRole("radio", { name: "3 yds" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "5 yds" })).toBeEnabled();
    expect(screen.getByRole("radio", { name: "6 yds" })).toBeDisabled();
  });

  it("renders Ankara piece options", () => {
    render(<Harness rule={perPieceRule} available={72} initial={6} />);
    expect(screen.getByRole("radio", { name: "6 yds (1 piece)" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "12 yds (2 pieces)" })).toBeInTheDocument();
  });

  it("supports arrow-key navigation, skipping disabled options", async () => {
    render(<Harness rule={perYardRule} available={4} initial={3} />);
    screen.getByRole("radio", { name: "3 yds" }).focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "4 yds" })).toHaveAttribute("aria-checked", "true");
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "3 yds" })).toHaveAttribute("aria-checked", "true");
  });
});
