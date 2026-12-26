export type NewsTag = "Atualização" | "Notícia" | "Manutenção";

export type NewsEntry = {
  id: string;
  date: string;
  tag: NewsTag;
  title: string;
  summary: string;
  items: string[];
};

export const NEWS_ENTRIES: NewsEntry[] = [
  {
    id: "2026-12-26-cs2-deadstar",
    date: "2026-12-26",
    tag: "Atualização",
    title: "Deadstar chegou como segunda opção no CS2",
    summary:
      "O Counter-Strike 2 no Crispy agora tem duas opções de cheat: o Crispy externo e somente leitura continua sendo o padrão, e o Deadstar entra como segunda opção com ESP e aimbot injetados pelo loader + DLL. Os dois usam a mesma key CRISPY e você escolhe qual usar no CrispyLauncher 1.3.",
    items: [
      "Crispy (opção padrão): continua externo e somente leitura, com aimbot, ESP, radar, Lua API e utilidades, sem injeção e sem driver.",
      "Deadstar (segunda opção): ESP com caixas, nomes, vida, distância e arma e aimbot injetados pela DLL no cs2.exe.",
      "No CrispyLauncher 1.3, abra o CS2 e escolha entre Crispy (externo) e Deadstar (injetado) antes de clicar em Injetar.",
      "No Deadstar, o launcher baixa o loader, o injetor (cs2.exe) e a DLL (ds-cs-internal-dll.dll) pelo site e confere o SHA-256 de cada arquivo.",
      "Quando a opção Deadstar é usada, o launcher configura hosts (deadstar.club → 127.0.0.1), instala o certificado local e sobe o servidor HTTPS do Deadstar.",
      "Tutorial do Deadstar com imagens e PDF na página do CS2 e Restaurar sistema (Deadstar) em Configurações no launcher.",
      "Crispy e Deadstar podem ser atualizados separadamente pelo painel admin; as atualizações chegam no próximo Injetar.",
    ],
  },
  {
    id: "2026-12-23-valorant-disponivel",
    date: "2026-12-23",
    tag: "Atualização",
    title: "Valorant chegou ao Crispy",
    summary:
      "Valorant agora está disponível no site, no painel e no CrispyLauncher: a key VAL-XXXX-XXXX-XXXX libera o cheat no launcher, que baixa o executável pelo site, confere o SHA-256 e abre como administrador já com a key preenchida.",
    items: [
      "Cheat de Valorant com aimbot e visual liberado no launcher e no painel.",
      "Key grátis de teste de 3 horas na criação de conta, além dos planos diário, semanal, mensal e lifetime.",
      "Launcher baixa o valorant_patched.exe, valida o hash e abre como administrador; clique em entender e o menu abre.",
      "Atualizações de valorant_patched.exe podem ser publicadas pelo painel admin e chegam sozinhas no próximo Injetar.",
      "Antes de usar, desative o antivírus, o Isolamento do núcleo (HVCI) e deixe o Vanguard fechado/offline; no jogo, configure a cor dos bonecos para roxo.",
    ],
  },
  {
    id: "2026-12-23-site-seguro-key-gratis",
    date: "2026-12-23",
    tag: "Atualização",
    title: "Site novo, conta sem key e download protegido",
    summary:
      "A home ganhou visual mais organizado com seção de como funciona e Discord oficial. Cadastro agora funciona sem key, o download do launcher exige licença ativa e a key grátis fica travada em um computador por HWID.",
    items: [
      "Home reformulada: destaques de key grátis e Pix, seção Como funciona, banner da comunidade e FAQ ampliada.",
      "Crie sua conta sem key e resgate depois uma key grátis (1 dia no CS2, 3 horas no R6, BloodStrike e Valorant) ou paga na área do cliente.",
      "Download do CrispyLauncher.exe e do painel liberado só para contas com key ativa — links diretos de download foram fechados.",
      "Key grátis limitada a um computador: o HWID do launcher é vinculado no primeiro login e outra conta de teste no mesmo PC é recusada.",
      "Login com e-mail, senha mínima de 6 caracteres, acesso total reservado ao dono e conta legada principal bloqueada.",
      "Botão Abrir pasta de downloads removido do CrispyLauncher.",
    ],
  },
  {
    id: "2026-12-23-bloodstrike-menu-crispy",
    date: "2026-12-23",
    tag: "Atualização",
    title: "BloodStrike 1.2: menu novo no estilo Crispy",
    summary:
      "O BloodStrike recebeu um build novo com o menu totalmente redesenhado: tema escuro, cards arredondados, logo do Crispy e acento azul, mantendo o ESP Neon e o aimbot com predição. A versão 1.2 já está disponível pelo CrispyLauncher.",
    items: [
      "Novo menu do BloodStrike com visual escuro, cards arredondados, acento azul e logo do Crispy, seguindo o tema do painel do site.",
      "Abas Aimbot, ESP, Color e Configs redesenhadas, com cabeçalhos em pílula, ícones próprios e leitura mais limpa.",
      "Checkboxes, sliders, dropdowns e seletor de cores ganharam novos estados de hover, brilho e seleção; o Aim Keybind abre dropdown com rolagem.",
      "Funcionalidades preservadas: ESP Neon de jogadores, itens e loot, aimbot com FOV, suavização, predição de tiro e bind configurável.",
      "Atualização entregue automaticamente: no CrispyLauncher, selecione BloodStrike e clique em Injetar — a versão 1.2 é baixada e validada pelo hash antes de abrir.",
    ],
  },
  {
    id: "2026-12-23-bloodstrike-esp-neon",
    date: "2026-12-23",
    tag: "Atualização",
    title: "BloodStrike: ESP renovado com visual Neon",
    summary:
      "O cheat de BloodStrike recebeu uma atualização completa no ESP, com leitura mais limpa, traços refinados e paleta neon de alto contraste. A nova versão já está disponível pelo CrispyLauncher.",
    items: [
      "Nova renderização do ESP com caixas e linhas de conexão mais finas e nítidas, mantendo a leitura clara em qualquer cenário.",
      "Paleta neon de alto contraste aplicada a caixas, bones, linha, vida, armadura, distância, nome e arma.",
      "ESP de itens e loot reorganizado, com prioridade visual e distância máxima ajustável.",
      "Rastreamento mais estável e predição refinada para alvos em movimento.",
      "Atualização entregue automaticamente: no CrispyLauncher, selecione BloodStrike e clique em Injetar — a nova versão é baixada e validada pelo hash antes de abrir.",
    ],
  },
  {
    id: "2026-12-20-area-cliente",
    date: "2026-12-20",
    tag: "Atualização",
    title: "Nova área do cliente Crispy",
    summary:
      "O site ganhou um tema azul/preto, a logo oficial do Crispy e uma área exclusiva para quem já tem licença.",
    items: [
      "Perfil com informações da licença, HWID vinculado e alteração de senha.",
      "Aba de download com o executável principal Crispy.exe e ícone personalizado.",
      "Notícias e atualizações para acompanhar as novidades do cheat.",
      "Resgate de keys para renovar o plano sem precisar criar outra conta.",
      "Congelamento de licença: o prazo fica pausado enquanto estiver congelado, até 3 vezes por licença.",
    ],
  },
  {
    id: "2026-12-20-login-protegido",
    date: "2026-12-20",
    tag: "Atualização",
    title: "Crispy.exe com login online assinado",
    summary:
      "O executável agora valida a sessão com criptografia ECDSA P-256 e mantém a licença ativa por heartbeat.",
    items: [
      "Login online assinado pelo servidor e vinculado ao HWID do computador.",
      "Heartbeat a cada 60 segundos com renovação de token.",
      "Tolerância offline de 5 minutos antes de encerrar a sessão.",
      "Selo de integridade no executável: qualquer alteração no código bloqueia a execução.",
      "Conta congelada não consegue entrar nem manter a sessão aberta no Crispy.exe.",
    ],
  },
  {
    id: "2026-12-20-tema",
    date: "2026-12-20",
    tag: "Notícia",
    title: "Visual azul/preto em todo o site",
    summary:
      "Todas as páginas foram reformuladas para seguir o mesmo tema azul e preto do menu do Crispy.",
    items: [
      "Paleta azul/preto aplicada no login, cadastro, painel administrativo e área do cliente.",
      "Logo oficial do Crispy no site, no favicon e no executável.",
      "Página de criação de conta mais limpa, sem textos desnecessários.",
    ],
  },
];

export function formatNewsDate(value: string): string {
  const parsed = new Date(`${value}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "long" }).format(parsed);
}
