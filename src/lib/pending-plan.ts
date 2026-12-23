import type { GameId } from "./games";
import { findPlanById, isPlanId, type PlanId } from "./plans";

export type PendingPlan = {
  game: GameId;
  planId: PlanId;
};

const PENDING_PLAN_KEY = "crispy_pending_plan";

export function writePendingPlan(plan: { id: PlanId; game: GameId }): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      PENDING_PLAN_KEY,
      JSON.stringify({ game: plan.game, planId: plan.id } satisfies PendingPlan),
    );
  } catch {
    // Armazenamento indisponível: o cliente escolhe o plano de novo na conta.
  }
}

export function readPendingPlan(): PendingPlan | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PENDING_PLAN_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const record = parsed as Record<string, unknown>;
    const planId = record["planId"];
    if (!isPlanId(planId)) return null;
    const plan = findPlanById(planId);
    if (!plan) return null;
    return { game: plan.game, planId: plan.id };
  } catch {
    return null;
  }
}

export function clearPendingPlan(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PENDING_PLAN_KEY);
  } catch {
    // Ignora falha de armazenamento.
  }
}
