import { describe, expect, it } from "vitest";

import {
  BLOODSTRIKE_PLANS,
  CRISPY_PLANS,
  LIFETIME_DURATION_DAYS,
  R6_PLANS,
  VALORANT_PLANS,
  findCrispyPlan,
  findPlanById,
  formatBRL,
  planPerDayCents,
  planPerDayLabel,
  planPriceLabel,
  planSavingsPercent,
  planSummary,
  plansForGame,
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

describe("Plans for each game", () => {
  it("lists the BloodStrike plans with the requested prices", () => {
    expect(plansForGame("bloodstrike")).toBe(BLOODSTRIKE_PLANS);
    expect(
      BLOODSTRIKE_PLANS.map((plan) => [plan.name, plan.priceCents, plan.durationDays]),
    ).toEqual([
      ["Diário", 400, 1],
      ["Semanal", 1000, 7],
      ["Mensal", 2500, 30],
      ["Lifetime", 5000, LIFETIME_DURATION_DAYS],
    ]);
    const lifetime = findPlanById("bs-lifetime");
    expect(lifetime?.game).toBe("bloodstrike");
    expect(lifetime?.lifetime).toBe(true);
    expect(lifetime ? planPerDayLabel(lifetime) : null).toBe("pagamento único");
  });

  it("lists the Valorant plans with the requested prices", () => {
    expect(plansForGame("valorant")).toBe(VALORANT_PLANS);
    expect(
      VALORANT_PLANS.map((plan) => [plan.name, plan.priceCents, plan.durationDays]),
    ).toEqual([
      ["Diário", 500, 1],
      ["Semanal", 1000, 7],
      ["Mensal", 2000, 30],
      ["Lifetime", 5000, LIFETIME_DURATION_DAYS],
    ]);
    const lifetime = findPlanById("val-lifetime");
    expect(lifetime?.game).toBe("valorant");
    expect(lifetime?.lifetime).toBe(true);
  });

  it("lists the Rainbow Six plans with the requested prices and discounts", () => {
    expect(plansForGame("r6")).toBe(R6_PLANS);
    expect(R6_PLANS.map((plan) => [plan.name, plan.priceCents, plan.durationDays])).toEqual([
      ["1 Dia", 1000, 1],
      ["7 Dias", 2000, 7],
      ["30 Dias", 4000, 30],
      ["90 Dias", 7000, 90],
      ["180 Dias", 11000, 180],
      ["365 Dias", 20000, 365],
    ]);
    expect(findPlanById("r6-1d")?.badge).toBeUndefined();
    expect(findPlanById("r6-90d")?.badge).toBe("10% off");
    expect(findPlanById("r6-180d")?.badge).toBe("15% off");
    expect(findPlanById("r6-365d")?.badge).toBe("20% off");
  });

  it("finds plans across games and rejects unknown ids", () => {
    expect(findPlanById("daily")?.game).toBe("cs2");
    expect(findPlanById("r6-30d")?.priceCents).toBe(4000);
    expect(findPlanById("bs-weekly")?.priceCents).toBe(1000);
    expect(findPlanById("nope")).toBeNull();
    expect(findPlanById(null)).toBeNull();
    expect(planSavingsPercent(findPlanById("r6-365d") ?? findCrispyPlan("daily"))).toBe(0);
  });

  it("builds a summary naming the game for non-CS2 plans", () => {
    const r6Monthly = findPlanById("r6-30d");
    expect(r6Monthly ? planSummary(r6Monthly) : null).toBe("Crispy R6 30 Dias — R$ 40,00 — 1 mês");
  });
});
