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
  kicker: "FPS tático",
  tagline: "O Crispy completo para CS2: externo, somente leitura e com login protegido.",
  description:
    "Aim, visual e utilidades em um cliente externo que lê o processo do jogo sem injeção e sem driver.",
  accent: "#4da3ff",
  accentSoft: "rgba(77, 163, 255, 0.22)",
  cover:
    "linear-gradient(135deg, rgba(19, 52, 96, 0.92) 0%, rgba(9, 20, 40, 0.96) 52%, rgba(6, 12, 26, 0.99) 100%)",
  keyPrefix: "CRISPY",
  keyExample: "CRISPY-XXXX-XXXX-XXXX",
  badge: "Clássico",
  features: [
    "Cliente 100% externo e somente leitura",
    "Login com HWID e sessão assinada",
    "Atualizações publicadas pelo painel",
  ],
  lockedHint: "Sua conta é de R6. Para usar o CS2 você precisa de uma key CRISPY.",
};

const R6_GAME: GameDefinition = {
  id: "r6",
  product: GAME_PRODUCTS.r6,
  name: "Rainbow Six Siege",
  shortName: "R6",
  kicker: "Aimbot + macro",
  tagline: "Aimbot e macro de recoil para R6, iniciados pelo Crispy Launcher com bypass integrado.",
  description:
    "O launcher prepara o ambiente, executa o bypass e abre o cheat na ordem certa — sem pedir senha ou key dentro do jogo.",
  accent: "#ff9f43",
  accentSoft: "rgba(255, 159, 67, 0.22)",
  cover:
    "linear-gradient(135deg, rgba(92, 46, 12, 0.9) 0%, rgba(38, 20, 10, 0.96) 55%, rgba(14, 9, 6, 0.99) 100%)",
  keyPrefix: "R6",
  keyExample: "R6-XXXX-XXXX-XXXX",
  badge: "Novo",
  features: [
    "Bypass e cheat iniciados automaticamente",
    "Aimbot + macro de recoil configurável",
    "Key R6 separada da key de CS2",
  ],
  lockedHint: "Sua conta é de CS2. Para usar o R6 você precisa de uma key R6.",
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
