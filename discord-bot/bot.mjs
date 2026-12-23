// language: JavaScript (ESM), file: discord-bot/bot.mjs, target: Node 20+
// Bot do Discord da loja: comandos de admin (/atualizacao, /anuncio, /status) e polling
// em /api/public/versions para anunciar sozinho quando um cheat/launcher atualizar.
import {
  API,
  GAME_META,
  adminIds,
  adminRoleId,
  autoAnnounce,
  diffVersions,
  discord,
  fetchVersions,
  guildId,
  liveVersionFor,
  normalizeGame,
  pollSeconds,
  postPlainAnnouncement,
  postUpdate,
  readState,
  token,
  updatesChannelId,
  versionTargets,
  writeState,
} from "./lib.mjs";

if (!token) {
  console.error("DISCORD_TOKEN ausente. Crie discord-bot/.env (veja discord-bot/README.md).");
  process.exit(1);
}

const app = await discord("/oauth2/applications/@me").catch(async () => {
  const me = await discord("/users/@me");
  return { id: me.id, name: me.username };
}).catch((error) => {
  console.error("Token inválido ou sem acesso à API do Discord:", error.message);
  process.exit(1);
});

const COMMANDS = [
  {
    name: "atualizacao",
    description: "Anuncia uma atualização do cheat/launcher no canal de novidades",
    options: [
      {
        type: 3,
        name: "jogo",
        description: "O que atualizou",
        required: true,
        choices: [
          { name: "CS2 (Crispy)", value: "cs2" },
          { name: "Rainbow Six Siege", value: "r6" },
          { name: "BloodStrike", value: "bloodstrike" },
          { name: "Fortnite", value: "fortnite" },
          { name: "CrispyLauncher", value: "launcher" },
          { name: "Site", value: "site" },
        ],
      },
      { type: 3, name: "versao", description: "Versão nova (ex.: 1.3). Vazio = pega a do site", required: false, max_length: 24 },
      { type: 3, name: "notas", description: "O que mudou nesta atualização", required: false, max_length: 1800 },
      { type: 7, name: "canal", description: "Canal onde anunciar (padrão: canal de novidades)", required: false },
      { type: 5, name: "mencionar", description: "Marcar @here/cargo de novidades? (padrão: sim)", required: false },
    ],
  },
  {
    name: "anuncio",
    description: "Manda um anúncio de texto no canal de novidades",
    options: [
      { type: 3, name: "mensagem", description: "Texto do anúncio", required: true, max_length: 1900 },
      { type: 7, name: "canal", description: "Canal onde anunciar (padrão: canal de novidades)", required: false },
      { type: 5, name: "mencionar", description: "Marcar @here/cargo de novidades? (padrão: não)", required: false },
    ],
  },
  {
    name: "status",
    description: "Mostra as versões atuais dos cheats no site",
  },
];

async function registerCommands() {
  if (guildId) {
    await discord(`/applications/${app.id}/guilds/${guildId}/commands`, {
      method: "PUT",
      body: COMMANDS,
    });
    console.log(`Comandos registrados na guild ${guildId}.`);
  } else {
    await discord(`/applications/${app.id}/commands`, { method: "PUT", body: COMMANDS });
    console.log("Comandos globais registrados (podem levar até 1h para aparecer no Discord).");
  }
}

function getOption(interaction, name) {
  return interaction.data?.options?.find((option) => option.name === name)?.value;
}

function isAdmin(interaction) {
  if (adminIds.includes(interaction.member?.user?.id ?? "")) return true;
  if (adminIds.includes(interaction.user?.id ?? "")) return true;
  if (adminRoleId && (interaction.member?.roles ?? []).includes(adminRoleId)) return true;
  const perms = interaction.member?.permissions;
  if (perms !== undefined) {
    try {
      const bits = BigInt(perms);
      if ((bits & 0x8n) === 0x8n) return true; // ADMINISTRATOR
    } catch {
      // permissões inválidas: cai como não-admin
    }
  }
  return false;
}

async function followUp(interaction, payload) {
  await discord(`/webhooks/${app.id}/${interaction.token}/messages/@original`, {
    method: "PATCH",
    body: payload,
  });
}

async function handleAtualizacao(interaction) {
  const game = normalizeGame(getOption(interaction, "jogo"));
  if (!game) return followUp(interaction, { content: "Jogo inválido." });
  const channelId = getOption(interaction, "canal") ?? updatesChannelId;
  if (!channelId) {
    return followUp(interaction, {
      content:
        "Nenhum canal configurado. Configure DISCORD_UPDATES_CHANNEL_ID no .env ou passe a opção `canal`.",
    });
  }
  let version = (getOption(interaction, "versao") ?? "").toString().trim() || null;
  let sha256 = null;
  let extraSha = null;
  try {
    const snapshot = await fetchVersions();
    const live = liveVersionFor(snapshot, game);
    if (!version) version = live.version;
    sha256 = live.sha256;
    if (game === "r6") extraSha = snapshot.games?.r6?.bypassSha256 ?? null;
  } catch (error) {
    console.warn("[bot] falha ao consultar /api/public/versions:", error.message);
  }
  const notes = (getOption(interaction, "notas") ?? "").toString().trim();
  const mention = getOption(interaction, "mencionar") !== false;
  const message = await postUpdate({ channelId, game, version, notes, sha256, extraSha, mention });
  return followUp(interaction, {
    content: `Atualização de **${GAME_META[game].label}**${version ? ` v${version}` : ""} anunciada em <#${channelId}>: https://discord.com/channels/${message.guild_id ?? guildId}/${channelId}/${message.id}`,
  });
}

async function handleAnuncio(interaction) {
  const message = (getOption(interaction, "mensagem") ?? "").toString().trim();
  if (!message) return followUp(interaction, { content: "Informe a mensagem." });
  const channelId = getOption(interaction, "canal") ?? updatesChannelId;
  if (!channelId) {
    return followUp(interaction, {
      content:
        "Nenhum canal configurado. Configure DISCORD_UPDATES_CHANNEL_ID no .env ou passe a opção `canal`.",
    });
  }
  const mention = getOption(interaction, "mencionar") === true;
  const sent = await postPlainAnnouncement({ channelId, message, mention });
  return followUp(interaction, { content: `Anúncio enviado em <#${channelId}>: ${sent.id}` });
}

async function handleStatus(interaction) {
  try {
    const snapshot = await fetchVersions();
    const targets = versionTargets(snapshot);
    const lines = Object.entries(targets).map(([target, info]) => {
      const label = GAME_META[target]?.label ?? target;
      const sha = info.sha256 ? ` — \`${info.sha256.slice(0, 12)}…\`` : "";
      return `**${label}**: v${info.version ?? "?"}${sha}`;
    });
    return followUp(interaction, {
      embeds: [
        {
          title: "Versões atuais no site",
          description: lines.join("\n") || "Sem dados.",
          color: 0x5865f2,
          timestamp: new Date().toISOString(),
        },
      ],
    });
  } catch (error) {
    return followUp(interaction, { content: `Não consegui buscar as versões: ${error.message}` });
  }
}

async function handleInteraction(interaction) {
  if (interaction.type !== 2 || !interaction.data) return;
  // Responde imediatamente (deferred, só o autor vê) e depois edita a resposta.
  await discord(`/interactions/${interaction.id}/${interaction.token}/callback`, {
    method: "POST",
    body: { type: 5, data: { flags: 64 } },
  });
  try {
    if (!isAdmin(interaction)) {
      return await followUp(interaction, {
        content: "Só administradores da loja podem usar esse comando.",
      });
    }
    const name = interaction.data.name;
    if (name === "atualizacao") return await handleAtualizacao(interaction);
    if (name === "anuncio") return await handleAnuncio(interaction);
    if (name === "status") return await handleStatus(interaction);
    return await followUp(interaction, { content: "Comando desconhecido." });
  } catch (error) {
    console.error(`[bot] erro no comando ${interaction.data?.name}:`, error);
    try {
      await followUp(interaction, { content: `Erro ao executar: ${error.message}` });
    } catch {
      // nada mais a fazer
    }
  }
}

async function announceChanges(changes) {
  for (const change of changes) {
    const meta = GAME_META[change.target];
    if (!meta) continue;
    const autoSha = change.target === "r6" ? change.after.extraSha ?? null : change.after.sha256 ?? null;
    const oldLabel = change.before?.version ? ` (antes v${change.before.version})` : "";
    const notes = `Nova build de **${meta.label}** detectada automaticamente no site${oldLabel}. Baixe pelo launcher e atualize antes de jogar.`;
    try {
      await postUpdate({
        channelId: updatesChannelId,
        game: change.target,
        version: change.after.version,
        notes,
        sha256: change.after.sha256 ?? null,
        extraSha: autoSha && change.target === "r6" ? autoSha : null,
        mention: true,
      });
      console.log(`[auto] anunciado: ${change.target} ${change.after.version ?? ""}`);
    } catch (error) {
      console.error(`[auto] falha ao anunciar ${change.target}:`, error.message);
    }
  }
}

async function pollOnce() {
  let snapshot;
  try {
    snapshot = await fetchVersions();
  } catch (error) {
    console.warn("[poll] /api/public/versions indisponível:", error.message);
    return;
  }
  const previous = readState();
  const stamp = { ...snapshot, fetchedAt: new Date().toISOString() };
  if (!previous) {
    writeState(stamp);
    console.log(
      `[poll] linha de base salva (${Object.keys(versionTargets(snapshot)).length} alvos).`,
    );
    return;
  }
  const changes = diffVersions(previous, stamp);
  if (changes.length === 0) return;
  console.log(
    `[poll] mudanças detectadas: ${changes.map((c) => `${c.target} ${c.before?.version ?? "?"} -> ${c.after.version ?? "?"}`).join(", ")}`,
  );
  if (autoAnnounce && updatesChannelId) {
    await announceChanges(changes);
  } else if (autoAnnounce && !updatesChannelId) {
    console.warn("[auto] mudanças detectadas, mas DISCORD_UPDATES_CHANNEL_ID não configurado.");
  }
  writeState(stamp);
}

// ---------- Gateway ----------

let socket = null;
let heartbeatTimer = null;
let shouldReconnect = true;
let retryDelay = 2000;

function startPolling() {
  void pollOnce();
  const timer = setInterval(() => void pollOnce(), pollSeconds * 1000);
  return timer;
}

async function connectGateway() {
  const gateway = await discord("/gateway/bot");
  const url = `${gateway.url}/?v=10&encoding=json`;
  let heartbeatInterval = 41250;
  let lastSeq = null;
  socket = new WebSocket(url);

  const send = (payload) => {
    if (socket?.readyState === 1) socket.send(JSON.stringify(payload));
  };
  const heartbeat = () => send({ op: 1, d: lastSeq });

  socket.addEventListener("open", () => {
    console.log("[gateway] conectado.");
  });

  socket.addEventListener("message", (event) => {
    let payload;
    try {
      payload = JSON.parse(event.data);
    } catch {
      return;
    }
    if (payload.s !== null && payload.s !== undefined) lastSeq = payload.s;
    switch (payload.op) {
      case 10:
        heartbeatInterval = payload.d.heartbeat_interval;
        clearInterval(heartbeatTimer);
        heartbeatTimer = setInterval(heartbeat, heartbeatInterval);
        send({
          op: 2,
          d: {
            token,
            intents: 513, // GUILDS | GUILD_MESSAGES
            properties: { os: process.platform, browser: "crispy-discord-bot", device: "crispy-discord-bot" },
          },
        });
        break;
      case 1:
        heartbeat();
        break;
      case 7:
        socket.close();
        break;
      case 9:
        socket.close();
        break;
      case 0:
        if (payload.t === "READY") {
          retryDelay = 2000;
          const user = payload.d?.user;
          console.log(`[gateway] pronto como ${user?.username ?? "bot"} (${app.id}).`);
        } else if (payload.t === "INTERACTION_CREATE") {
          void handleInteraction(payload.d);
        }
        break;
      default:
        break;
    }
  });

  socket.addEventListener("close", (event) => {
    clearInterval(heartbeatTimer);
    if (!shouldReconnect) return;
    console.warn(`[gateway] fechado (${event.code}). Reconectando em ${retryDelay / 1000}s...`);
    setTimeout(() => {
      retryDelay = Math.min(retryDelay * 2, 30_000);
      void connectGateway().catch((error) => {
        console.error("[gateway] falha ao reconectar:", error.message);
        setTimeout(() => void connectGateway().catch(() => {}), 15_000);
      });
    }, retryDelay);
  });

  socket.addEventListener("error", () => {
    // close cuida da reconexão
  });
}

process.on("SIGINT", () => {
  shouldReconnect = false;
  console.log("Encerrando...");
  socket?.close();
  process.exit(0);
});
process.on("SIGTERM", () => {
  shouldReconnect = false;
  socket?.close();
  process.exit(0);
});

await registerCommands();
startPolling();
await connectGateway();
console.log(`[bot] polling a cada ${pollSeconds}s em /api/public/versions (auto_announce=${autoAnnounce}).`);
