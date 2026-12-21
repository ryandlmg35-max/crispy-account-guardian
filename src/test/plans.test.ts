import { describe, expect, it } from "vitest";

import {
  CRISPY_PLANS,
  findCrispyPlan,
  formatBRL,
  planPerDayCents,
  planPerDayLabel,
  planPriceLabel,
  planSavingsPercent,
  planSummary,
} from "@/lib/plans";

describe("Crispy plans", () => {
  it("offers daily, weekly and monthly durations", () => {
    expect(CRISPY_PLANS.map((plan) => plan.id)).toEqual(["daily", "weekly", "monthly"]);
    expect(findCrispyPlan("daily").durationDays).toBe(1);
    expect(findCrispyPlan("weekly").durationDays).toBe(7);
    expect(findCrispyPlan("monthly").durationDays).toBe(30);
  });

  it("formats prices in BRL and per-day values", () => {
    expect(formatBRL(990)).toBe("R$ 9,90");
    expect(planPriceLabel(findCrispyPlan("daily"))).toBe("R$ 9,90");
    expect(planPriceLabel(findCrispyPlan("weekly"))).toBe("R$ 34,90");
    expect(planPriceLabel(findCrispyPlan("monthly"))).toBe("R$ 89,90");
    expect(planPerDayCents(findCrispyPlan("daily"))).toBe(990);
    expect(planPerDayLabel(findCrispyPlan("weekly"))).toBe("R$ 4,99/dia");
    expect(planPerDayLabel(findCrispyPlan("monthly"))).toBe("R$ 3,00/dia");
  });

  it("computes savings against the daily plan", () => {
    expect(planSavingsPercent(findCrispyPlan("daily"))).toBe(0);
    expect(planSavingsPercent(findCrispyPlan("weekly"))).toBe(50);
    expect(planSavingsPercent(findCrispyPlan("monthly"))).toBe(70);
  });

  it("builds a copyable summary for the selected plan", () => {
    expect(planSummary(findCrispyPlan("weekly"))).toBe("Crispy Semanal — R$ 34,90 — 7 dias");
  });
});
