/**
 * Contas com acesso total: liberam todos os jogos do launcher e CS2 + R6 no site,
 * independente do produto da key original.
 */
const ALL_ACCESS_USERNAMES = new Set(["principal", "principal01"]);

export function isAllAccessUsername(username: string | null | undefined): boolean {
  if (!username) return false;
  return ALL_ACCESS_USERNAMES.has(username.trim().toLowerCase());
}
