import type { GameId } from "./games";

export type StoreGameStatus = "available" | "soon";

export type StoreGame = {
  id: string;
  /** Presente apenas quando o jogo tem cheat ativo e rota própria de detalhe. */
  gameId?: GameId;
  name: string;
  short: string;
  status: StoreGameStatus;
  tagline: string;
  accent: string;
  art?: string;
  artPosition?: string;
  character?: string;
  gradient?: string;
  features?: string[];
};

export const STORE_GAMES: StoreGame[] = [
  {
    id: "cs2",
    gameId: "cs2",
    name: "Counter-Strike 2",
    short: "CS2",
    status: "available",
    tagline: "Aimbot · ESP · Lua API",
    accent: "#4da3ff",
    art: "/games/hero-cs2.jpg",
    artPosition: "78% 32%",
    features: [
      "Aimbot com RCS, smoothing, humanizer, multipoint e FOV por distância",
      "ESP e Chams com caixas, skeleton, vida, armas, flags e editor arrastável",
      "Radar completo, predição de granadas e Bomb Safe Zone",
      "Movimento e automação: Bunny Hop, Walk Bot e Auto Stop",
      "Lua API 5.4 com hot reload e perfis prontos (legit, semi rage)",
      "100% externo e somente leitura, sem injeção e sem driver",
    ],
  },
  {
    id: "r6",
    gameId: "r6",
    name: "Rainbow Six Siege",
    short: "R6",
    status: "available",
    tagline: "Aimbot · Macro de recoil",
    accent: "#ff9f43",
    art: "/games/hero-r6.jpg",
    artPosition: "48% 26%",
    features: [
      "Aimbot configurável com FOV, suavização e hotkeys",
      "Macro de recoil por operador no menu CRISPY MACRO",
      "HUD e teclas ajustáveis para cada arma",
      "Bypass silencioso abre o R6 direto no menu, sem tela de login",
      "Fecha automaticamente quando a licença expira",
      "100% externo e somente leitura, sem injeção e sem driver",
    ],
  },
  {
    id: "valorant",
    name: "Valorant",
    short: "VAL",
    status: "soon",
    tagline: "Em breve",
    accent: "#ff4655",
    art: "/games/card-valorant-bg.png",
    character: "/games/card-valorant-jett.png",
  },
  {
    id: "fortnite",
    name: "Fortnite",
    short: "FN",
    status: "soon",
    tagline: "Em breve",
    accent: "#2f7df6",
    character: "/games/card-fortnite-char.png",
    gradient: "linear-gradient(135deg, #061a3d 0%, #0944a6 46%, #040c1a 100%)",
  },
  {
    id: "rust",
    name: "Rust",
    short: "RUST",
    status: "soon",
    tagline: "Em breve",
    accent: "#cd552f",
    art: "/games/hero-rust.jpg",
    artPosition: "58% 34%",
  },
  {
    id: "apex",
    name: "Apex Legends",
    short: "APEX",
    status: "soon",
    tagline: "Em breve",
    accent: "#e94f3c",
    art: "/games/hero-apex.jpg",
    artPosition: "78% 24%",
  },
  {
    id: "pubg",
    name: "PUBG",
    short: "PUBG",
    status: "soon",
    tagline: "Em breve",
    accent: "#f2a900",
    art: "/games/hero-pubg.jpg",
    artPosition: "56% 44%",
  },
  {
    id: "cod",
    name: "Call of Duty",
    short: "COD",
    status: "soon",
    tagline: "Em breve",
    accent: "#7dd3fc",
    art: "/games/hero-cod.jpg",
    artPosition: "68% 30%",
  },
];

export function findStoreGame(id: string): StoreGame | null {
  const normalized = id.trim().toLowerCase();
  return STORE_GAMES.find((game) => game.id === normalized) ?? null;
}

export function availableStoreGame(id: string): StoreGame | null {
  const game = findStoreGame(id);
  return game && game.status === "available" && game.gameId ? game : null;
}
