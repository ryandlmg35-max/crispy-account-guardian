export const CLIENT_TOKEN_STORAGE_KEY = "crispy_client_token";

export function readClientToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(CLIENT_TOKEN_STORAGE_KEY);
    return value && value.length >= 16 ? value : null;
  } catch {
    return null;
  }
}

export function writeClientToken(token: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CLIENT_TOKEN_STORAGE_KEY, token);
  } catch {
    // Armazenamento indisponível (modo privado restrito): a sessão vale só para esta tela.
  }
}

export function clearClientToken(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(CLIENT_TOKEN_STORAGE_KEY);
  } catch {
    // Ignora falha de armazenamento.
  }
}
