import { gameById, type GameId } from "./games";

export type PlanId =
  | "daily"
  | "weekly"
  | "monthly"
  | "r6-1d"
  | "r6-7d"
  | "r6-30d"
  | "r6-90d"
  | "r6-180d"
  | "r6-365d"
  | "bs-daily"
  | "bs-weekly"
  | "bs-monthly"
  | "bs-lifetime"
  | "val-daily"
  | "val-weekly"
  | "val-monthly"
  | "val-lifetime";

/** `license_keys.duration_days` máximo (10 anos); keys com esse valor viram licença vitalícia. */
export const LIFETIME_DURATION_DAYS = 3650;

export type CrispyPlan = {
  id: PlanId;
  game: GameId;
  name: string;
  durationDays: number;
  durationLabel: string;
  priceCents: number;
  tagline: string;
  badge?: string;
  featured?: boolean;
  lifetime?: boolean;
  highlights: string[];
};

const DAILY_PLAN: CrispyPlan = {
  id: "daily",
  game: "cs2",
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
  game: "cs2",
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
  game: "cs2",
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

const R6_CATALOG: CrispyPlan[] = [
  {
    id: "r6-1d",
    game: "r6",
    name: "1 Dia",
    durationDays: 1,
    durationLabel: "1 dia",
    priceCents: 1000,
    tagline: "Pra testar o aimbot e o macro de recoil em uma sessão.",
    highlights: [
      "Acesso completo por 1 dia",
      "Aimbot configurável e macro de recoil",
      "HUD e teclas ajustáveis",
    ],
  },
  {
    id: "r6-7d",
    game: "r6",
    name: "7 Dias",
    durationDays: 7,
    durationLabel: "7 dias",
    priceCents: 2000,
    tagline: "Uma semana inteira com o R6 liberado.",
    highlights: [
      "Acesso completo por 7 dias",
      "Aimbot e macro de recoil por operador",
      "Renove quando quiser",
    ],
  },
  {
    id: "r6-30d",
    game: "r6",
    name: "30 Dias",
    durationDays: 30,
    durationLabel: "1 mês",
    priceCents: 4000,
    tagline: "O mês completo com o R6 rodando liso.",
    highlights: [
      "Acesso completo por 30 dias",
      "Todas as funções liberadas",
      "Melhor custo por dia",
    ],
  },
  {
    id: "r6-90d",
    game: "r6",
    name: "90 Dias",
    durationDays: 90,
    durationLabel: "3 meses",
    priceCents: 7000,
    tagline: "Um trimestre inteiro sem preocupação com renovação.",
    badge: "10% off",
    highlights: [
      "Acesso completo por 90 dias",
      "Mesmas funções dos planos menores",
      "10% de desconto aplicado",
    ],
  },
  {
    id: "r6-180d",
    game: "r6",
    name: "180 Dias",
    durationDays: 180,
    durationLabel: "6 meses",
    priceCents: 11000,
    tagline: "Meio ano de R6 liberado com desconto maior.",
    badge: "15% off",
    highlights: [
      "Acesso completo por 180 dias",
      "Mesmas funções dos planos menores",
      "15% de desconto aplicado",
    ],
  },
  {
    id: "r6-365d",
    game: "r6",
    name: "365 Dias",
    durationDays: 365,
    durationLabel: "1 ano",
    priceCents: 20000,
    tagline: "O ano todo de R6 pelo melhor custo.",
    badge: "20% off",
    highlights: [
      "Acesso completo por 365 dias",
      "Mesmas funções dos planos menores",
      "20% de desconto aplicado",
    ],
  },
];

const BLOODSTRIKE_CATALOG: CrispyPlan[] = [
  {
    id: "bs-daily",
    game: "bloodstrike",
    name: "Diário",
    durationDays: 1,
    durationLabel: "1 dia",
    priceCents: 400,
    tagline: "Pra testar o ESP Neon, o menu novo e o aimbot por um dia.",
    badge: "Em estoque",
    highlights: [
      "Acesso completo por 1 dia",
      "ESP de jogadores em visual Neon",
      "Aimbot com predição de tiro",
    ],
  },
  {
    id: "bs-weekly",
    game: "bloodstrike",
    name: "Semanal",
    durationDays: 7,
    durationLabel: "7 dias",
    priceCents: 1000,
    tagline: "A semana toda com o BloodStrike liberado.",
    badge: "Em estoque",
    highlights: [
      "Acesso completo por 7 dias",
      "ESP de jogadores, itens e loot",
      "Injeção automática ao abrir o jogo",
    ],
  },
  {
    id: "bs-monthly",
    game: "bloodstrike",
    name: "Mensal",
    durationDays: 30,
    durationLabel: "1 mês",
    priceCents: 2500,
    tagline: "O mês inteiro com o cheat mais recente do catálogo.",
    badge: "Em estoque",
    highlights: [
      "Acesso completo por 30 dias",
      "Todas as funções liberadas",
      "Melhor custo por dia",
    ],
  },
  {
    id: "bs-lifetime",
    game: "bloodstrike",
    name: "Lifetime",
    durationDays: LIFETIME_DURATION_DAYS,
    durationLabel: "vitalício",
    priceCents: 5000,
    tagline: "Pague uma única vez e jogue com o BloodStrike liberado para sempre.",
    badge: "Em estoque",
    featured: true,
    lifetime: true,
    highlights: [
      "Acesso vitalício ao BloodStrike",
      "Pagamento único, sem renovação",
      "Todas as atualizações do cheat incluídas",
    ],
  },
];

const VALORANT_CATALOG: CrispyPlan[] = [
  {
    id: "val-daily",
    game: "valorant",
    name: "Diário",
    durationDays: 1,
    durationLabel: "1 dia",
    priceCents: 500,
    tagline: "Pra testar o aimbot e o visual do Valorant por um dia.",
    badge: "Em estoque",
    highlights: [
      "Acesso completo por 1 dia",
      "Aimbot e visual para Valorant",
      "Cheat baixado e aberto pelo launcher",
    ],
  },
  {
    id: "val-weekly",
    game: "valorant",
    name: "Semanal",
    durationDays: 7,
    durationLabel: "7 dias",
    priceCents: 1000,
    tagline: "A semana toda com o Valorant liberado.",
    badge: "Em estoque",
    highlights: [
      "Acesso completo por 7 dias",
      "Key VAL-XXXX-XXXX-XXXX vinculada à conta",
      "Launcher confere SHA-256 e abre como administrador",
    ],
  },
  {
    id: "val-monthly",
    game: "valorant",
    name: "Mensal",
    durationDays: 30,
    durationLabel: "1 mês",
    priceCents: 2000,
    tagline: "O mês inteiro com o Valorant liberado.",
    badge: "Em estoque",
    highlights: [
      "Acesso completo por 30 dias",
      "Todas as funções liberadas",
      "Melhor custo por dia",
    ],
  },
  {
    id: "val-lifetime",
    game: "valorant",
    name: "Lifetime",
    durationDays: LIFETIME_DURATION_DAYS,
    durationLabel: "vitalício",
    priceCents: 5000,
    tagline: "Pague uma única vez e jogue com o Valorant liberado para sempre.",
    badge: "Em estoque",
    featured: true,
    lifetime: true,
    highlights: [
      "Acesso vitalício ao Valorant",
      "Pagamento único, sem renovação",
      "Todas as atualizações do cheat incluídas",
    ],
  },
];

export const CRISPY_PLANS: CrispyPlan[] = [DAILY_PLAN, WEEKLY_PLAN, MONTHLY_PLAN];
export const R6_PLANS: CrispyPlan[] = R6_CATALOG;
export const BLOODSTRIKE_PLANS: CrispyPlan[] = BLOODSTRIKE_CATALOG;
export const VALORANT_PLANS: CrispyPlan[] = VALORANT_CATALOG;

export const CRISPY_PLAN_DAILY_CENTS = DAILY_PLAN.priceCents;

const GAME_PLAN_LISTS: Record<GameId, CrispyPlan[]> = {
  cs2: CRISPY_PLANS,
  r6: R6_PLANS,
  bloodstrike: BLOODSTRIKE_PLANS,
  valorant: VALORANT_PLANS,
};

export const ALL_PLANS: CrispyPlan[] = [
  ...CRISPY_PLANS,
  ...R6_PLANS,
  ...BLOODSTRIKE_PLANS,
  ...VALORANT_PLANS,
];

const PLANS_BY_ID = new Map<string, CrispyPlan>(ALL_PLANS.map((plan) => [plan.id, plan]));

export function plansForGame(game: GameId): CrispyPlan[] {
  return GAME_PLAN_LISTS[game];
}

export function findPlanById(id: string | null | undefined): CrispyPlan | null {
  if (!id) return null;
  return PLANS_BY_ID.get(id.trim()) ?? null;
}

export function isPlanId(value: unknown): value is PlanId {
  return typeof value === "string" && PLANS_BY_ID.has(value);
}

export function findCrispyPlan(id: PlanId): CrispyPlan {
  return PLANS_BY_ID.get(id) ?? WEEKLY_PLAN;
}

export function formatBRL(cents: number): string {
  const value = (Math.max(0, Math.round(cents)) / 100).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `R$ ${value}`;
}

export function planPriceLabel(plan: CrispyPlan): string {
  return formatBRL(plan.priceCents);
}

export function planPerDayCents(plan: CrispyPlan): number {
  return Math.round(plan.priceCents / Math.max(1, plan.durationDays));
}

export function planPerDayLabel(plan: CrispyPlan): string {
  if (plan.lifetime) return "pagamento único";
  return `${formatBRL(planPerDayCents(plan))}/dia`;
}

export function planSavingsPercent(plan: CrispyPlan): number {
  if (plan.game !== "cs2" || plan.id === "daily") return 0;
  const perDay = plan.priceCents / Math.max(1, plan.durationDays);
  if (perDay >= CRISPY_PLAN_DAILY_CENTS) return 0;
  return Math.round((1 - perDay / CRISPY_PLAN_DAILY_CENTS) * 100);
}

export function planSummary(plan: CrispyPlan): string {
  const game = gameById(plan.game);
  const owner = plan.game === "cs2" ? "Crispy" : `Crispy ${game.shortName}`;
  return `${owner} ${plan.name} — ${planPriceLabel(plan)} — ${plan.durationLabel}`;
}
