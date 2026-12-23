/**
 * Contas com acesso total (todos os jogos do launcher e CS2 + R6 + BloodStrike no site),
 * independente do produto da key original.
 *
 * Acesso total é exclusivo do e-mail do dono do projeto. Não existe senha no código nem
 * username/senha padrão: a conta precisa existir em `license_users` com senha própria.
 */
const OWNER_ALL_ACCESS_USERNAMES = new Set(["ryandlmg35@gmail.com"]);
const RETIRED_LEGACY_USERNAME = "principal";

/** Conta antiga de backdoor (senha conhecida em histórico público): bloqueada em todo o app. */
export function isRetiredLegacyUsername(username: string | null | undefined): boolean {
  if (!username) return false;
  return username.trim().toLowerCase() === RETIRED_LEGACY_USERNAME;
}

export function isAllAccessUsername(username: string | null | undefined): boolean {
  if (!username) return false;
  const normalized = username.trim().toLowerCase();
  if (!normalized || isRetiredLegacyUsername(normalized)) return false;
  return OWNER_ALL_ACCESS_USERNAMES.has(normalized);
}
