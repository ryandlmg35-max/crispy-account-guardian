import { normalizeLicenseKey } from "./license-key-model";

export type GameId = "cs2" | "r6";

/** Valor gravado em `license_users.product`. */
export type AuthProduct = "crispy" | "r6";

export const GAME_PRODUCTS: Record<GameId, AuthProduct> = {
  cs2: "crispy",
  r6: "r6",
};

export const LAUNCHER_PROTOCOL = "crispy";

export const LAUNCHER_DOWNLOAD = {
  fileName: "CrispyLauncher.exe",
  href: "/downloads/CrispyLauncher.exe",
  version: "1.0",
  sizeLabel: "21,9 MB",
  sha256: "1b22bc3400eff003e22928d6869ecb00495e784efe1c7dc8a17f164881c24775",
  updatedAt: "2026-12-22",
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
  kicker: "Aimbot + visual",
  tagline: "Aimbot, visual e utilidades para Counter-Strike 2.",
  description: "Aimbot, visual e utilidades para Counter-Strike 2.",
  accent: "#4da3ff",
  accentSoft: "rgba(77, 163, 255, 0.22)",
  cover:
    "linear-gradient(135deg, rgba(19, 52, 96, 0.92) 0%, rgba(9, 20, 40, 0.96) 52%, rgba(6, 12, 26, 0.99) 100%)",
  keyPrefix: "CRISPY",
  keyExample: "CRISPY-XXXX-XXXX-XXXX",
  badge: "Clássico",
  features: ["Aimbot e visual (ESP)", "100% externo, sem injeção", "Atualizações pelo painel"],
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
  keyPrefix: "R6",
  keyExample: "R6-XXXX-XXXX-XXXX",
  badge: "Novo",
  features: ["Aimbot configurável", "Macro de recoil por operador", "HUD e teclas ajustáveis"],
  lockedHint: "Key R6 necessária",
};

export const GAMES: GameDefinition[] = [CS2_GAME, R6_GAME];

export function gameById(id: GameId): GameDefinition {
  return id === "r6" ? R6_GAME : CS2_GAME;
}

export function gameIdFromProduct(product: string): GameId | null {
  const normalized = product.trim().toLowerCase();
  if (normalized === GAME_PRODUCTS.r6) return "r6";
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
  return null;
}

/** Normaliza o `product` gravado no banco para o identificador do token. */
export function authProductForProduct(product: string): AuthProduct {
  return product.trim().toLowerCase() === GAME_PRODUCTS.r6 ? "r6" : "crispy";
}

const KEY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const KEY_BODY_LENGTH = 12;

export function normalizeGameKey(raw: string): string {
  const compact = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (compact.startsWith("R6")) {
    const body = compact.slice(2);
    if (body.length !== KEY_BODY_LENGTH) return compact;
    return `R6-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`;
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
  const prefix = game === "r6" ? "R6" : "CRISPY";
  return `${prefix}-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`;
}

export function gameFromKeyCode(code: string): GameId {
  const compact = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return compact.startsWith("R6") ? "r6" : "cs2";
}

export function isR6Key(code: string): boolean {
  return gameFromKeyCode(code) === "r6";
}

/** Detecta o jogo apenas quando a key já tem corpo suficiente para não confundir digitação. */
export function detectGameFromKeyInput(raw: string): GameId | null {
  const compact = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (compact.length < 6) return null;
  if (compact.startsWith("R6")) return "r6";
  if (compact.startsWith("CRISPY")) return "cs2";
  return null;
}
