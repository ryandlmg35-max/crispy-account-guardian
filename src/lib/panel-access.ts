/**
 * Contas com acesso total (todos os jogos do launcher e CS2 + R6 + BloodStrike no site),
 * independente do produto da key original.
 *
 * A lista vem exclusivamente do ambiente (`ALL_ACCESS_USERNAMES`, separada por vírgula).
 * Sem a variável configurada nenhuma conta recebe acesso total — não existe usuário master
 * hardcoded nem senha padrão no código.
 */
const RETIRED_LEGACY_USERNAME = "principal";

/** Conta antiga de backdoor (senha conhecida em histórico público): bloqueada em todo o app. */
export function isRetiredLegacyUsername(username: string | null | undefined): boolean {
  if (!username) return false;
  return username.trim().toLowerCase() === RETIRED_LEGACY_USERNAME;
}

function allAccessUsernames(): Set<string> {
  const raw = process.env["ALL_ACCESS_USERNAMES"] ?? "";
  return new Set(
    raw
      .split(",")
      .map((name) => name.trim().toLowerCase())
      .filter((name) => name.length > 0 && !isRetiredLegacyUsername(name)),
  );
}

export function isAllAccessUsername(username: string | null | undefined): boolean {
  if (!username) return false;
  const normalized = username.trim().toLowerCase();
  if (!normalized || isRetiredLegacyUsername(normalized)) return false;
  return allAccessUsernames().has(normalized);
}
