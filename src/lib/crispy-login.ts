export type LoginLicense = {
  is_active: boolean;
  expires_at: string | null;
  hwid: string | null;
};

export function getLicenseAccessError(
  license: LoginLicense,
  incomingHwid: string,
  now: Date,
): string | null {
  if (!license.is_active) return "Conta desativada. Entre em contato com o suporte.";
  if (license.expires_at && new Date(license.expires_at).getTime() <= now.getTime()) {
    return "Licença expirada. Renove seu acesso.";
  }
  if (license.hwid && license.hwid !== incomingHwid) {
    return "HWID não autorizado. Solicite a liberação deste computador.";
  }
  return null;
}
