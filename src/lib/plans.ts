export type PlanId = "daily" | "weekly" | "monthly";

export type CrispyPlan = {
  id: PlanId;
  name: string;
  durationDays: number;
  durationLabel: string;
  priceCents: number;
  tagline: string;
  badge?: string;
  featured?: boolean;
  highlights: string[];
};

const DAILY_PLAN: CrispyPlan = {
  id: "daily",
  name: "Diário",
  durationDays: 1,
  durationLabel: "1 dia",
  priceCents: 990,
  tagline: "Pra testar na prática ou jogar só hoje.",
  highlights: [
    "Acesso completo por 1 dia",
    "Todas as funções liberadas",
    "Sem fidelidade ou renovação automática",
  ],
};

const WEEKLY_PLAN: CrispyPlan = {
  id: "weekly",
  name: "Semanal",
  durationDays: 7,
  durationLabel: "7 dias",
  priceCents: 3490,
  tagline: "A semana inteira sem precisar renovar todo dia.",
  badge: "Mais popular",
  featured: true,
  highlights: [
    "Acesso completo por 7 dias",
    "Mesmas funções do plano mensal",
    "Renove quando quiser",
  ],
};

const MONTHLY_PLAN: CrispyPlan = {
  id: "monthly",
  name: "Mensal",
  durationDays: 30,
  durationLabel: "30 dias",
  priceCents: 8990,
  tagline: "O menor custo por dia pra quem joga sempre.",
  badge: "Melhor valor",
  highlights: [
    "Acesso completo por 30 dias",
    "Mesmas funções do plano semanal",
    "Melhor custo por dia",
  ],
};

export const CRISPY_PLANS: CrispyPlan[] = [DAILY_PLAN, WEEKLY_PLAN, MONTHLY_PLAN];
export const CRISPY_PLAN_DAILY_CENTS = DAILY_PLAN.priceCents;

export function isPlanId(value: unknown): value is PlanId {
  return value === "daily" || value === "weekly" || value === "monthly";
}

export function formatBRL(cents: number): string {
  const value = (Math.max(0, Math.round(cents)) / 100).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `R$ ${value}`;
}

export function findCrispyPlan(id: PlanId): CrispyPlan {
  if (id === "daily") return DAILY_PLAN;
  if (id === "monthly") return MONTHLY_PLAN;
  return WEEKLY_PLAN;
}

export function planPriceLabel(plan: CrispyPlan): string {
  return formatBRL(plan.priceCents);
}

export function planPerDayCents(plan: CrispyPlan): number {
  return Math.round(plan.priceCents / Math.max(1, plan.durationDays));
}

export function planPerDayLabel(plan: CrispyPlan): string {
  return `${formatBRL(planPerDayCents(plan))}/dia`;
}

export function planSavingsPercent(plan: CrispyPlan): number {
  if (plan.id === "daily") return 0;
  const perDay = plan.priceCents / Math.max(1, plan.durationDays);
  if (perDay >= CRISPY_PLAN_DAILY_CENTS) return 0;
  return Math.round((1 - perDay / CRISPY_PLAN_DAILY_CENTS) * 100);
}

export function planSummary(plan: CrispyPlan): string {
  return `Crispy ${plan.name} — ${planPriceLabel(plan)} — ${plan.durationLabel}`;
}
