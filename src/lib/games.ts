import { normalizeLicenseKey } from "./license-key-model";

export type GameId = "cs2" | "r6" | "bloodstrike" | "valorant";

/** Valor gravado em `license_users.product`. */
export type AuthProduct = "crispy" | "r6" | "bloodstrike" | "valorant";

/** Produto sentinela de contas criadas sem key: login no site funciona, jogos/launcher ficam bloqueados até resgatar uma key. */
export const KEYLESS_PRODUCT = "none";

export function isKeylessProduct(product: string | null | undefined): boolean {
  return (product ?? "").trim().toLowerCase() === KEYLESS_PRODUCT;
}

export const GAME_PRODUCTS: Record<GameId, AuthProduct> = {
  cs2: "crispy",
  r6: "r6",
  bloodstrike: "bloodstrike",
  valorant: "valorant",
};

export const LAUNCHER_PROTOCOL = "crispy";

export const LAUNCHER_DOWNLOAD = {
  fileName: "CrispyLauncher.exe",
  href: "/api/public/launcher-download",
  version: "1.3",
  sizeLabel: "28,1 MB",
  sha256: "430714b31f03d6dced9c2979601dcacf3739e38a19bbda914ce27e03d7030f2e",
  updatedAt: "2026-12-26",
};

export type GameDefinition = {
  id: GameId;
  product: AuthProduct;
  name: string;
  shortName: string;
  kicker: string;
  tagline: string;
  description: string;
  accent: string;
  accentSoft: string;
  cover: string;
  art: string;
  artPosition?: string;
  keyPrefix: string;
  keyExample: string;
  badge: string;
  features: string[];
  lockedHint: string;
};

const CS2_GAME: GameDefinition = {
  id: "cs2",
  product: GAME_PRODUCTS.cs2,
  name: "Counter-Strike 2",
  shortName: "CS2",
  kicker: "Aimbot + visual · Crispy ou Deadstar",
  tagline: "Aimbot, visual e utilidades para Counter-Strike 2 — no Crispy (externo) ou no Deadstar (injetado).",
  description:
    "Aimbot, visual e utilidades para Counter-Strike 2. O Counter-Strike 2 tem duas opções de cheat no CrispyLauncher: o Crispy externo e somente leitura (padrão, sem injeção e sem driver) e o Deadstar, em que o launcher baixa o loader, o injetor e a DLL pelo site, confere o SHA-256 de cada arquivo, configura o hosts e o certificado local e sobe o servidor do Deadstar.",
  accent: "#4da3ff",
  accentSoft: "rgba(77, 163, 255, 0.22)",
  cover:
    "linear-gradient(135deg, rgba(19, 52, 96, 0.92) 0%, rgba(9, 20, 40, 0.96) 52%, rgba(6, 12, 26, 0.99) 100%)",
  art: "/games/hero-cs2.jpg",
  artPosition: "78% 32%",
  keyPrefix: "CRISPY",
  keyExample: "CRISPY-XXXX-XXXX-XXXX",
  badge: "Crispy + Deadstar",
  features: [
    "Crispy (padrão): aimbot e visual (ESP), 100% externo, sem injeção e sem driver",
    "Deadstar (segunda opção): ESP e aimbot injetados pela DLL no cs2.exe",
    "Launcher baixa loader, injetor e DLL do Deadstar pelo site e confere o SHA-256",
    "Hosts, certificado e servidor local do Deadstar configurados automaticamente só quando escolhido",
    "Atualizações dos dois cheats publicadas pelo painel chegam no próximo Injetar",
  ],
  lockedHint: "Key CRISPY necessária",
};

const R6_GAME: GameDefinition = {
  id: "r6",
  product: GAME_PRODUCTS.r6,
  name: "Rainbow Six Siege",
  shortName: "R6",
  kicker: "Aimbot + macro",
  tagline: "Aimbot e macro de recoil para Rainbow Six Siege.",
  description: "Aimbot e macro de recoil para Rainbow Six Siege.",
  accent: "#ff9f43",
  accentSoft: "rgba(255, 159, 67, 0.22)",
  cover:
    "linear-gradient(135deg, rgba(92, 46, 12, 0.9) 0%, rgba(38, 20, 10, 0.96) 55%, rgba(14, 9, 6, 0.99) 100%)",
  art: "/games/hero-r6.jpg",
  artPosition: "48% 26%",
  keyPrefix: "R6",
  keyExample: "R6-XXXX-XXXX-XXXX",
  badge: "Novo",
  features: ["Aimbot configurável", "Macro de recoil por operador", "HUD e teclas ajustáveis"],
  lockedHint: "Key R6 necessária",
};

const BLOODSTRIKE_GAME: GameDefinition = {
  id: "bloodstrike",
  product: GAME_PRODUCTS.bloodstrike,
  name: "BloodStrike",
  shortName: "BS",
  kicker: "Aimbot + ESP",
  tagline: "Aimbot com predição, ESP Neon e menu novo estilo Crispy para BloodStrike.",
  description:
    "Aimbot com FOV, suavização e predição de tiro, ESP de jogadores e itens e menu reformulado no estilo do painel Crispy. O programa abre como administrador, aguarda o BloodStrike.exe e injeta sozinho quando o jogo abre.",
  accent: "#ff4d3d",
  accentSoft: "rgba(255, 77, 61, 0.22)",
  cover:
    "linear-gradient(135deg, rgba(96, 16, 20, 0.92) 0%, rgba(42, 12, 18, 0.96) 55%, rgba(14, 8, 10, 0.99) 100%)",
  art: "/games/hero-bloodstrike.jpg",
  artPosition: "50% 32%",
  keyPrefix: "BS",
  keyExample: "BS-XXXX-XXXX-XXXX",
  badge: "Novo",
  features: [
    "Aimbot com FOV, suavização, predição de tiro e bind configurável",
    "ESP de jogadores em visual Neon: caixas, bones, linha, vida, armadura, distância, nome e arma",
    "ESP de itens e loot com distância máxima ajustável",
    "Menu novo estilo Crispy: tema escuro, cards arredondados, logo e acento azul (Aimbot, ESP, Color e Configs)",
    "Controles redesenhados: checkboxes, sliders, dropdowns com rolagem e seletor de cores",
    "Injeção automática: abre como administrador e aguarda o BloodStrike.exe",
  ],
  lockedHint: "Key BloodStrike necessária",
};

const VALORANT_GAME: GameDefinition = {
  id: "valorant",
  product: GAME_PRODUCTS.valorant,
  name: "Valorant",
  shortName: "VAL",
  kicker: "Aimbot + visual",
  tagline: "Aimbot e visual para Valorant com key do site liberada no launcher.",
  description:
    "Aimbot e visual para Valorant. O launcher baixa o cheat pelo site, confere o SHA-256 e abre como administrador; a key da conta já vem preenchida no programa.",
  accent: "#ff4655",
  accentSoft: "rgba(255, 70, 85, 0.22)",
  cover:
    "linear-gradient(135deg, rgba(104, 16, 32, 0.92) 0%, rgba(46, 10, 20, 0.96) 55%, rgba(14, 6, 10, 0.99) 100%)",
  art: "/games/card-valorant-bg.png",
  artPosition: "50% 34%",
  keyPrefix: "VAL",
  keyExample: "VAL-XXXX-XXXX-XXXX",
  badge: "Novo",
  features: [
    "Aimbot e visual para Valorant",
    "Key da conta já preenchida ao abrir o programa",
    "Launcher baixa pelo site, confere SHA-256 e abre como administrador",
    "Atualizações publicadas pelo painel chegam sozinhas no próximo Injetar",
  ],
  lockedHint: "Key Valorant necessária",
};

export const GAMES: GameDefinition[] = [CS2_GAME, R6_GAME, BLOODSTRIKE_GAME, VALORANT_GAME];

export function gameById(id: GameId): GameDefinition {
  if (id === "r6") return R6_GAME;
  if (id === "bloodstrike") return BLOODSTRIKE_GAME;
  if (id === "valorant") return VALORANT_GAME;
  return CS2_GAME;
}

export function gameIdFromProduct(product: string): GameId | null {
  const normalized = product.trim().toLowerCase();
  if (normalized === GAME_PRODUCTS.r6) return "r6";
  if (normalized === GAME_PRODUCTS.bloodstrike || normalized === "bs") return "bloodstrike";
  if (normalized === GAME_PRODUCTS.valorant || normalized === "val") return "valorant";
  if (normalized === GAME_PRODUCTS.cs2 || normalized === "cs2") return "cs2";
  return null;
}

export function gameForProduct(product: string): GameDefinition | null {
  const id = gameIdFromProduct(product);
  return id ? gameById(id) : null;
}

export function productForGame(game: GameId): AuthProduct {
  return GAME_PRODUCTS[game];
}

/** Produto necessário para liberar um jogo do launcher; `null` para jogos sem cheat ainda. */
export function productForPanelGame(game: string): AuthProduct | null {
  const normalized = game.trim().toLowerCase();
  if (normalized === "r6") return GAME_PRODUCTS.r6;
  if (normalized === "cs2") return GAME_PRODUCTS.cs2;
  if (normalized === "bloodstrike" || normalized === "bs") return GAME_PRODUCTS.bloodstrike;
  if (normalized === "valorant" || normalized === "val") return GAME_PRODUCTS.valorant;
  return null;
}

/** Normaliza o `product` gravado no banco para o identificador do token. */
export function authProductForProduct(product: string): AuthProduct {
  const normalized = product.trim().toLowerCase();
  if (normalized === GAME_PRODUCTS.r6) return "r6";
  if (normalized === GAME_PRODUCTS.bloodstrike || normalized === "bs") return "bloodstrike";
  if (normalized === GAME_PRODUCTS.valorant || normalized === "val") return "valorant";
  return "crispy";
}

const KEY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const KEY_BODY_LENGTH = 12;

export function normalizeGameKey(raw: string): string {
  const compact = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  for (const prefix of ["R6H", "BSH", "VALH"]) {
    if (compact.startsWith(prefix)) {
      const body = compact.slice(prefix.length);
      if (body.length !== KEY_BODY_LENGTH) return compact;
      return `${prefix}-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`;
    }
  }
  if (compact.startsWith("R6")) {
    const body = compact.slice(2);
    if (body.length !== KEY_BODY_LENGTH) return compact;
    return `R6-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`;
  }
  if (compact.startsWith("BS")) {
    const body = compact.slice(2);
    if (body.length !== KEY_BODY_LENGTH) return compact;
    return `BS-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`;
  }
  if (compact.startsWith("VAL")) {
    const body = compact.slice(3);
    if (body.length !== KEY_BODY_LENGTH) return compact;
    return `VAL-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`;
  }
  return normalizeLicenseKey(raw);
}

export function generateGameKeyCode(game: GameId): string {
  const bytes = new Uint8Array(KEY_BODY_LENGTH);
  globalThis.crypto.getRandomValues(bytes);
  let body = "";
  for (let index = 0; index < bytes.length; index += 1) {
    body += KEY_ALPHABET.charAt((bytes[index] ?? 0) & 31);
  }
  const prefix =
    game === "r6" ? "R6" : game === "bloodstrike" ? "BS" : game === "valorant" ? "VAL" : "CRISPY";
  return `${prefix}-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`;
}

export function gameFromKeyCode(code: string): GameId {
  const compact = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (compact.startsWith("R6")) return "r6";
  if (compact.startsWith("BS")) return "bloodstrike";
  if (compact.startsWith("VAL")) return "valorant";
  return "cs2";
}

export function isR6Key(code: string): boolean {
  return gameFromKeyCode(code) === "r6";
}

/** Detecta o jogo apenas quando a key já tem corpo suficiente para não confundir digitação. */
export function detectGameFromKeyInput(raw: string): GameId | null {
  const compact = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (compact.length < 6) return null;
  if (compact.startsWith("R6")) return "r6";
  if (compact.startsWith("BS")) return "bloodstrike";
  if (compact.startsWith("VAL")) return "valorant";
  if (compact.startsWith("CRISPY")) return "cs2";
  return null;
}
