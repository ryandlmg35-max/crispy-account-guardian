export function getSetupCreationError(code?: string): string {
  if (code === "weak_password") {
    return "Esta senha é fraca ou fácil de adivinhar. Escolha uma senha longa e exclusiva, evitando sequências e senhas comuns.";
  }
  if (code === "email_exists" || code === "user_already_exists") {
    return "Este e-mail já possui uma conta. Use outro e-mail para configurar o administrador.";
  }
  return "Não foi possível criar o acesso agora. Tente novamente em instantes.";
}
