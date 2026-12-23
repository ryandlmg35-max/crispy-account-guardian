// language: JavaScript (ESM), file: discord-bot/lib.mjs, target: Node 20+
// Helpers compartilhados pelo bot e pelo CLI de anúncio: env, REST do Discord, embeds e diff de versões.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

export function loadEnv() {
  const path = process.env.DISCORD_ENV_FILE || join(HERE, ".env");
  if (!existsSync(path)) return;
  for (const raw of readFileSync(path, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const value = line
      .slice(eq + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadEnv();

export const API = "https://discord.com/api/v10";
export const token = (process.env.DISCORD_TOKEN ?? "").trim();
export const siteUrl = (process.env.SITE_URL ?? "https://cispycheats.site").replace(/\/+$/, "");
export const siteHost = (() => {
  try {
    return new URL(siteUrl).host;
  } catch {
    return "cispycheats.site";
  }
})();
export const discordInviteUrl = (process.env.DISCORD_INVITE_URL ?? "https://discord.gg/emhXEr5Ntx").trim();
export const updatesChannelId = (process.env.DISCORD_UPDATES_CHANNEL_ID ?? "").trim();
export const updateRoleId = (process.env.DISCORD_UPDATE_ROLE_ID ?? "").trim();
export const adminRoleId = (process.env.DISCORD_ADMIN_ROLE_ID ?? "").trim();
export const adminIds = (process.env.DISCORD_ADMIN_IDS ?? "")
  .split(",")
  .map((id) => id.trim())
  .filter(Boolean);
export const guildId = (process.env.DISCORD_GUILD_ID ?? "").trim();
export const pollSeconds = Math.max(30, Number(process.env.POLL_SECONDS ?? "180") || 180);
export const autoAnnounce = (process.env.AUTO_ANNOUNCE ?? "1") !== "0";

export const GAME_META = {
  cs2: { label: "Counter-Strike 2", short: "CS2", color: 0x4da3ff, icon: "🎯" },
  r6: { label: "Rainbow Six Siege", short: "R6", color: 0xff9f43, icon: "🔫" },
  bloodstrike: { label: "BloodStrike", short: "BloodStrike", color: 0xff4d3d, icon: "🩸" },
  fortnite: { label: "Fortnite", short: "Fortnite", color: 0x9b6bff, icon: "🌪️" },
  launcher: { label: "CrispyLauncher", short: "Launcher", color: 0xd946ef, icon: "🚀" },
  site: { label: "Site Crispy", short: "Site", color: 0x22c55e, icon: "🌐" },
};

export const GAME_ALIASES = {
  cs2: "cs2",
  crispy: "cs2",
  cs: "cs2",
  r6: "r6",
  rainbow: "r6",
  siege: "r6",
  bs: "bloodstrike",
  bloodstrike: "bloodstrike",
  fortnite: "fortnite",
  fn: "fortnite",
  launcher: "launcher",
  crispylauncher: "launcher",
  crispy_launcher: "launcher",
  site: "site",
  website: "site",
};

export function normalizeGame(raw) {
  const key = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
  return GAME_ALIASES[key] ?? (GAME_META[key] ? key : null);
}

export async function discord(path, { method = "GET", body, auth = true, headers = {} } = {}) {
  if (auth && !token) throw new Error("DISCORD_TOKEN não configurado em discord-bot/.env");
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(auth ? { Authorization: `Bot ${token}` } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (response.status === 204) return null;
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (!response.ok) {
    const detail = data?.message ?? text ?? response.statusText;
    const error = new Error(`Discord API ${response.status}: ${detail}`);
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}

export function resolveMention(mention) {
  if (mention === false) return { content: "", allowed_mentions: { parse: [] } };
  if (updateRoleId) {
    return {
      content: `<@&${updateRoleId}>`,
      allowed_mentions: { parse: [], roles: [updateRoleId] },
    };
  }
  return { content: "@here", allowed_mentions: { parse: ["everyone"] } };
}

export function shortSha(sha) {
  if (!sha) return null;
  return `${sha.slice(0, 12)}…`;
}

export function liveVersionFor(snapshot, game) {
  if (!snapshot) return { version: null, sha256: null };
  if (game === "launcher") {
    return {
      version: snapshot.launcher?.version ?? null,
      sha256: snapshot.launcher?.sha256 ?? null,
    };
  }
  const entry = snapshot.games?.[game];
  if (!entry) return { version: null, sha256: null };
  return {
    version: entry.version ?? null,
    sha256: entry.sha256 ?? null,
  };
}

export function buildUpdateEmbed({ game, version, notes, sha256, extraSha, site = siteUrl }) {
  const meta = GAME_META[game] ?? GAME_META.site;
  const fields = [];
  fields.push({
    name: "Versão",
    value: version ? `\`v${version}\`` : "`nova build`",
    inline: true,
  });
  if (sha256) {
    fields.push({
      name: "SHA-256",
      value: `\`${sha256}\``,
      inline: false,
    });
  }
  if (extraSha) fields.push({ name: "SHA-256 do bypass", value: `\`${extraSha}\``, inline: false });
  fields.push({ name: "Baixar / entrar", value: `[${site.replace(/^https?:\/\//, "")}](${site}/conta)`, inline: true });

  return {
    title: `${meta.icon} Atualização — ${meta.label}${version ? ` v${version}` : ""}`,
    description: notes?.trim() || "Nova versão disponível no site. Baixe pelo launcher e atualize antes de jogar.",
    color: meta.color,
    fields,
    footer: { text: `Crispy | ${siteHost}` },
    timestamp: new Date().toISOString(),
    url: `${site}/conta`,
  };
}

export function siteLinkComponents(site = siteUrl) {
  const buttons = [
    { type: 2, style: 5, label: "Abrir o site", url: site },
    { type: 2, style: 5, label: "Área do cliente", url: `${site}/conta` },
  ];
  if (discordInviteUrl) {
    buttons.push({ type: 2, style: 5, label: "Discord", url: discordInviteUrl });
  }
  return [{ type: 1, components: buttons }];
}

export async function postUpdate({
  channelId = updatesChannelId,
  game,
  version = null,
  notes = "",
  sha256 = null,
  extraSha = null,
  mention = true,
} = {}) {
  if (!channelId) {
    throw new Error("Canal de atualizações não configurado (DISCORD_UPDATES_CHANNEL_ID).");
  }
  if (!GAME_META[game]) throw new Error(`Jogo inválido: ${game}`);
  const mentionPayload = resolveMention(mention);
  const embed = buildUpdateEmbed({ game, version, notes, sha256, extraSha });
  const payload = {
    embeds: [embed],
    components: siteLinkComponents(),
    allowed_mentions: mentionPayload.allowed_mentions,
  };
  if (mentionPayload.content) payload.content = mentionPayload.content;
  return discord(`/channels/${channelId}/messages`, { method: "POST", body: payload });
}

export async function postPlainAnnouncement({ channelId = updatesChannelId, message, mention = false }) {
  if (!channelId) {
    throw new Error("Canal de atualizações não configurado (DISCORD_UPDATES_CHANNEL_ID).");
  }
  const mentionPayload = resolveMention(mention);
  const payload = {
    content: mentionPayload.content ? `${mentionPayload.content}\n${message}` : message,
    allowed_mentions: mentionPayload.allowed_mentions,
  };
  return discord(`/channels/${channelId}/messages`, { method: "POST", body: payload });
}

export async function fetchVersions() {
  const response = await fetch(`${siteUrl}/api/public/versions`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`/api/public/versions -> HTTP ${response.status}`);
  const data = await response.json();
  if (!data || data.ok !== true) throw new Error("/api/public/versions resposta inválida");
  return data;
}

export function versionTargets(snapshot) {
  if (!snapshot) return {};
  const targets = {};
  if (snapshot.launcher) {
    targets.launcher = {
      version: snapshot.launcher.version ?? null,
      sha256: snapshot.launcher.sha256 ?? null,
      fingerprint: JSON.stringify(snapshot.launcher),
    };
  }
  for (const [game, entry] of Object.entries(snapshot.games ?? {})) {
    targets[game] = {
      version: entry.version ?? null,
      sha256: entry.sha256 ?? null,
      extraSha: entry.bypassSha256 ?? null,
      fingerprint: JSON.stringify(entry),
    };
  }
  return targets;
}

export function diffVersions(previous, next) {
  const before = versionTargets(previous);
  const after = versionTargets(next);
  const changes = [];
  for (const [target, info] of Object.entries(after)) {
    const old = before[target];
    if (!old || old.fingerprint !== info.fingerprint) {
      changes.push({ target, before: old ?? null, after: info });
    }
  }
  return changes;
}

export const STATE_PATH = process.env.DISCORD_STATE_FILE || join(HERE, "state.json");

export function readState() {
  try {
    if (!existsSync(STATE_PATH)) return null;
    const parsed = JSON.parse(readFileSync(STATE_PATH, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function writeState(state) {
  writeFileSync(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`, "utf8");
}
