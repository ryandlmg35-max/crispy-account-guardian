function hashString(value: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let index = 0; index < value.length; index += 1) {
    const character = value.charCodeAt(index);
    h1 = Math.imul(h1 ^ character, 0x01000193);
    h2 = Math.imul(h2 ^ character, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16)}${(h2 >>> 0).toString(16)}`;
}

function canvasSignature(): string {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 240;
    canvas.height = 60;
    const context = canvas.getContext("2d");
    if (!context) return "";
    context.textBaseline = "top";
    context.font = "16px Arial";
    context.fillStyle = "#f60";
    context.fillRect(0, 0, 120, 40);
    context.fillStyle = "#069";
    context.fillText("Crispy-Account-Guardian-2026", 2, 4);
    context.fillStyle = "rgba(102, 204, 0, 0.7)";
    context.fillText("Crispy-Account-Guardian-2026", 4, 18);
    return hashString(canvas.toDataURL("image/png"));
  } catch {
    return "";
  }
}

function webglSignature(): string {
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl");
    if (!context) return "";
    const debugInfo = context.getExtension("WEBGL_debug_renderer_info");
    const vendor = debugInfo
      ? context.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL)
      : context.getParameter(context.VENDOR);
    const renderer = debugInfo
      ? context.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)
      : context.getParameter(context.RENDERER);
    return hashString([vendor, renderer, context.getParameter(context.VERSION)].join("~"));
  } catch {
    return "";
  }
}

function resolvedTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  } catch {
    return "";
  }
}

// Fingerprint estável por navegador/máquina. Independe de localStorage e
// cookies, então limpar dados do site ou abrir aba anônima não gera outro PC.
export function getDeviceFingerprint(): string {
  if (typeof window === "undefined") return "server-render";
  const navigatorRef = window.navigator;
  const memory = (navigatorRef as Navigator & { deviceMemory?: number }).deviceMemory;
  const parts = [
    "v1",
    navigatorRef.platform ?? "",
    navigatorRef.language ?? "",
    (navigatorRef.languages ?? []).join(","),
    String(navigatorRef.hardwareConcurrency ?? ""),
    memory === undefined ? "" : String(memory),
    `${window.screen.width}x${window.screen.height}x${window.screen.colorDepth}x${window.screen.pixelDepth}`,
    window.devicePixelRatio ? String(Math.round(window.devicePixelRatio * 100)) : "",
    resolvedTimeZone(),
    String(navigatorRef.maxTouchPoints ?? 0),
    canvasSignature(),
    webglSignature(),
  ];
  return parts.join("|");
}
