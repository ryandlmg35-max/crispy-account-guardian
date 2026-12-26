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
  description?: string;
  features?: string[];
};

export const STORE_GAMES: StoreGame[] = [
  {
    id: "cs2",
    gameId: "cs2",
    name: "Counter-Strike 2",
    short: "CS2",
    status: "available",
    tagline: "Crispy externo · Deadstar · Aimbot · ESP",
    accent: "#4da3ff",
    art: "/games/hero-cs2.jpg",
    artPosition: "78% 32%",
    description:
      "Counter-Strike 2 com duas opções de cheat: o Crispy externo e somente leitura (padrão), que lê o jogo e desenha as informações na tela sem injeção e sem driver, e o Deadstar, uma segunda opção com ESP e aimbot injetados pela DLL no cs2.exe. O CrispyLauncher baixa o cheat escolhido pelo site, confere o SHA-256 e, no Deadstar, configura hosts/certificado e sobe o servidor local automaticamente.",
    features: [
      "Crispy (externo, padrão): aimbot com RCS, smoothing, humanizer, multipoint e FOV por distância",
      "Crispy: ESP e Chams com caixas, skeleton, vida, armas, flags e editor arrastável",
      "Crispy: radar completo, predição de granadas e Bomb Safe Zone",
      "Crispy: movimento e automação com Bunny Hop, Walk Bot e Auto Stop",
      "Crispy: Lua API 5.4 com hot reload e perfis prontos (legit, semi rage)",
      "Crispy: 100% externo e somente leitura, sem injeção e sem driver",
      "Deadstar (segunda opção): ESP com caixas, nomes, vida, distância e arma + aimbot injetados pela DLL",
      "Deadstar: launcher baixa loader, injetor e DLL pelo site e confere o SHA-256 de cada arquivo",
      "Deadstar: hosts (deadstar.club), certificado local e servidor HTTPS configurados automaticamente",
      "Escolha entre Crispy e Deadstar na tela do CS2 no launcher; a mesma key CRISPY libera os dois",
    ],
  },
  {
    id: "bloodstrike",
    gameId: "bloodstrike",
    name: "BloodStrike",
    short: "BS",
    status: "available",
    tagline: "Aimbot · ESP · Predição",
    accent: "#ff4d3d",
    art: "/games/hero-bloodstrike.jpg",
    artPosition: "50% 32%",
    description:
      "Aimbot com predição de tiro, ESP completo de jogadores e itens e menu novo estilo Crispy. O BloodStrikePro abre como administrador, aguarda o BloodStrike.exe e injeta sozinho quando você abre o jogo.",
    features: [
      "Aimbot com FOV, suavização, predição de tiro e bind configurável",
      "ESP de jogadores em visual Neon: caixas, bones, linha, vida, armadura, distância, nome e arma",
      "ESP de itens e loot com distância máxima ajustável",
      "Menu novo estilo Crispy: tema escuro, cards arredondados, logo e acento azul (Aimbot, ESP, Color e Configs)",
      "Controles redesenhados: checkboxes, sliders, dropdowns com rolagem e seletor de cores",
      "Injeção automática: abre como administrador, aguarda o BloodStrike.exe e injeta ao abrir o jogo",
      "Stream proof e watermark configuráveis no menu",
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
    description:
      "Cheat externo e somente leitura para Rainbow Six Siege: lê o jogo e desenha as informações na tela, sem injeção e sem driver.",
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
    gameId: "valorant",
    name: "Valorant",
    short: "VAL",
    status: "available",
    tagline: "Aimbot · Visual · Key preenchida",
    accent: "#ff4655",
    art: "/games/card-valorant-bg.png",
    artPosition: "50% 34%",
    character: "/games/card-valorant-jett.png",
    description:
      "Aimbot e visual para Valorant. O launcher baixa o cheat pelo site, confere o SHA-256 e abre o programa como administrador já com a key da sua conta preenchida — você clica em entender e o menu abre.",
    features: [
      "Aimbot e visual para Valorant",
      "Key da conta já preenchida no programa ao abrir pelo launcher",
      "Launcher baixa pelo site, confere o SHA-256 e abre como administrador",
      "Atualizações publicadas pelo painel chegam sozinhas no próximo Injetar",
      "Liberação por key VAL-XXXX-XXXX-XXXX vinculada à conta",
    ],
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
