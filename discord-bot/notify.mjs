// language: JavaScript (ESM), file: discord-bot/notify.mjs, target: Node 20+
// Envia um anúncio de atualização direto pelo terminal (sem precisar do bot conectado).
// Uso: node discord-bot/notify.mjs <cs2|r6|bloodstrike|fortnite|launcher|site> [versao] [notas...] [--no-mention] [--canal=ID]
import { GAME_META, fetchVersions, liveVersionFor, normalizeGame, postUpdate, updatesChannelId } from "./lib.mjs";

const args = process.argv.slice(2);
const flags = {};
const positional = [];
for (const arg of args) {
  if (arg.startsWith("--")) {
    const [key, ...rest] = arg.slice(2).split("=");
    flags[key] = rest.length ? rest.join("=") : true;
  } else {
    positional.push(arg);
  }
}

if (flags.status) {
  const snapshot = await fetchVersions();
  console.log(JSON.stringify(snapshot, null, 2));
  process.exit(0);
}

const game = normalizeGame(positional[0]);
if (!game) {
  console.error(
    "Uso: node discord-bot/notify.mjs <cs2|r6|bloodstrike|fortnite|launcher|site> [versao] [notas...] [--no-mention] [--canal=ID]",
  );
  process.exit(1);
}

let version = positional[1]?.trim() || null;
const notes = positional.slice(2).join(" ").trim();
let sha256 = null;
let extraSha = null;
try {
  const snapshot = await fetchVersions();
  const live = liveVersionFor(snapshot, game);
  if (!version) version = live.version;
  sha256 = live.sha256;
  if (game === "r6") extraSha = snapshot.games?.r6?.bypassSha256 ?? null;
} catch (error) {
  console.warn("Aviso: não consegui pegar a versão/hash do site:", error.message);
}

const channelId = typeof flags.canal === "string" ? flags.canal : updatesChannelId;
if (!channelId) {
  console.error("Configure DISCORD_UPDATES_CHANNEL_ID em discord-bot/.env ou passe --canal=ID.");
  process.exit(1);
}

const sent = await postUpdate({
  channelId,
  game,
  version,
  notes,
  sha256,
  extraSha,
  mention: flags["no-mention"] !== true,
});
console.log(
  `Anunciado ${GAME_META[game].label}${version ? ` v${version}` : ""} no canal ${channelId} (msg ${sent.id}).`,
);
