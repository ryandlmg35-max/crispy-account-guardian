const DEVICE_ID_STORAGE_KEY = "crispy:device-id";
const DEVICE_ID_PATTERN = /^[A-Za-z0-9_.:-]{8,128}$/;

function randomDeviceId(): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === "function") {
    return cryptoApi.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (cryptoApi && typeof cryptoApi.getRandomValues === "function") {
    cryptoApi.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function resolvedTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  } catch {
    return "";
  }
}

// Identificador persistente do navegador. É best-effort: limpar o storage
// gera outro ID, por isso o servidor também combina com o fingerprint.
export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "server-render-placeholder";
  try {
    const stored = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (stored && DEVICE_ID_PATTERN.test(stored)) return stored;
    const created = randomDeviceId();
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return randomDeviceId();
  }
}

// Fingerprint estável: evita dados voláteis como user-agent e horário exato.
export function getDeviceFingerprint(): string {
  if (typeof window === "undefined") return "server-render";
  const navigatorRef = window.navigator;
  const memory = (navigatorRef as Navigator & { deviceMemory?: number }).deviceMemory;
  const parts = [
    navigatorRef.platform ?? "",
    navigatorRef.language ?? "",
    (navigatorRef.languages ?? []).join(","),
    String(navigatorRef.hardwareConcurrency ?? ""),
    memory === undefined ? "" : String(memory),
    `${window.screen.width}x${window.screen.height}x${window.screen.colorDepth}`,
    window.devicePixelRatio ? String(Math.round(window.devicePixelRatio * 100)) : "",
    resolvedTimeZone(),
  ];
  return parts.join("|");
}
