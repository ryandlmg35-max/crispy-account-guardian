import { beforeAll, describe, expect, it } from "vitest";

import { issueAuthToken, verifyAuthToken } from "@/lib/auth-token.server";
import {
  authProductForProduct,
  detectGameFromKeyInput,
  gameById,
  gameForProduct,
  gameFromKeyCode,
  generateGameKeyCode,
  normalizeGameKey,
  productForGame,
  productForPanelGame,
} from "@/lib/games";
import {
  buildPanelManifest,
  issueLaunchTicket,
  verifyLaunchTicket,
} from "@/lib/launcher-ticket.server";

describe("Game separation (CS2 vs R6)", () => {
  beforeAll(() => {
    process.env["LAUNCHER_SECRET"] = "test-launcher-secret-for-r6-ticket-signing";
  });

  it("generates keys with a game-identifying prefix", () => {
    const cs2 = generateGameKeyCode("cs2");
    const r6 = generateGameKeyCode("r6");
    const bloodstrike = generateGameKeyCode("bloodstrike");
    const valorant = generateGameKeyCode("valorant");
    expect(cs2).toMatch(/^CRISPY-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(r6).toMatch(/^R6-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(bloodstrike).toMatch(/^BS-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(valorant).toMatch(/^VAL-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(gameFromKeyCode(cs2)).toBe("cs2");
    expect(gameFromKeyCode(r6)).toBe("r6");
    expect(gameFromKeyCode(bloodstrike)).toBe("bloodstrike");
    expect(gameFromKeyCode(valorant)).toBe("valorant");
  });

  it("normalizes R6 and CRISPY keys from any casing/separator", () => {
    expect(normalizeGameKey("r6abcd2345wxyz")).toBe("R6-ABCD-2345-WXYZ");
    expect(normalizeGameKey("  r6-abcd-2345-wxyz ")).toBe("R6-ABCD-2345-WXYZ");
    expect(normalizeGameKey("crispyabcd2345wxyz")).toBe("CRISPY-ABCD-2345-WXYZ");
    expect(normalizeGameKey("bsabcd2345wxyz")).toBe("BS-ABCD-2345-WXYZ");
    expect(normalizeGameKey("valabcd2345wxyz")).toBe("VAL-ABCD-2345-WXYZ");
    expect(normalizeGameKey("valhabcd2345wxyz")).toBe("VALH-ABCD-2345-WXYZ");
    expect(gameFromKeyCode(normalizeGameKey("r6abcd2345wxyz"))).toBe("r6");
    expect(gameFromKeyCode(normalizeGameKey("bsabcd2345wxyz"))).toBe("bloodstrike");
    expect(gameFromKeyCode(normalizeGameKey("valabcd2345wxyz"))).toBe("valorant");
    expect(gameFromKeyCode(normalizeGameKey("valhabcd2345wxyz"))).toBe("valorant");
  });

  it("maps products and token claims per game", () => {
    expect(productForGame("cs2")).toBe("crispy");
    expect(productForGame("r6")).toBe("r6");
    expect(productForGame("bloodstrike")).toBe("bloodstrike");
    expect(productForGame("valorant")).toBe("valorant");
    expect(authProductForProduct("crispy")).toBe("crispy");
    expect(authProductForProduct("r6")).toBe("r6");
    expect(authProductForProduct("bloodstrike")).toBe("bloodstrike");
    expect(authProductForProduct("valorant")).toBe("valorant");
    expect(gameForProduct("r6")?.shortName).toBe("R6");
    expect(gameForProduct("crispy")?.shortName).toBe("CS2");
    expect(gameForProduct("bloodstrike")?.shortName).toBe("BS");
    expect(gameForProduct("valorant")?.shortName).toBe("VAL");
    expect(gameForProduct("desconhecido")).toBeNull();
    expect(gameById("r6").keyPrefix).toBe("R6");
    expect(gameById("bloodstrike").keyPrefix).toBe("BS");
    expect(gameById("valorant").keyPrefix).toBe("VAL");
  });

  it("detects the game while the key is still being typed", () => {
    expect(detectGameFromKeyInput("r6-abcd")).toBe("r6");
    expect(detectGameFromKeyInput("bs-abcd")).toBe("bloodstrike");
    expect(detectGameFromKeyInput("val-abcd")).toBe("valorant");
    expect(detectGameFromKeyInput("valh-abcd")).toBe("valorant");
    expect(detectGameFromKeyInput("CRISPY-AB")).toBe("cs2");
    expect(detectGameFromKeyInput("xx")).toBeNull();
  });

  it("issues tokens carrying the account product", async () => {
    process.env["SUPABASE_SERVICE_ROLE_KEY"] = "test-service-role-key-for-auth-token-signing";
    const { token } = await issueAuthToken({
      licenseId: "7d6f7e2c-88b7-4e2a-9f27-3f0e5a1c2b3d",
      username: "cliente_r6",
      hwid: "HWID-R6",
      passwordHash: "pbkdf2$210000$c2FsdA==$aGFzaA==",
      product: "r6",
    });
    const payload = await verifyAuthToken(token);
    expect(payload?.prd).toBe("r6");
  });

  it("maps launcher cards to the product needed to unlock them", () => {
    expect(productForPanelGame("cs2")).toBe("crispy");
    expect(productForPanelGame("r6")).toBe("r6");
    expect(productForPanelGame("bloodstrike")).toBe("bloodstrike");
    expect(productForPanelGame("bs")).toBe("bloodstrike");
    expect(productForPanelGame("valorant")).toBe("valorant");
    expect(productForPanelGame("val")).toBe("valorant");
    expect(productForPanelGame("fortnite")).toBeNull();
    expect(productForPanelGame("rust")).toBeNull();
    expect(productForPanelGame("apex")).toBeNull();
    expect(productForPanelGame("pubg")).toBeNull();
    expect(productForPanelGame("cod")).toBeNull();
  });

  it("builds the panel manifest for all products", () => {
    delete process.env["PRIVATE_DOWNLOADS_BUCKET"];
    const cs2 = buildPanelManifest("crispy", "https://exemplo.test/api/public/panel/manifest");
    expect(cs2.product).toBe("cs2");
    if (cs2.product === "cs2") {
      expect(cs2.cheatUrl).toBe("https://exemplo.test/downloads/Crispy.exe");
      expect(cs2.cheatSha256).toBe(
        "1252cd2d4cbe001321d745f6fa3afe56390de76d931bbf2015eaa628e6f38e54",
      );
      expect(cs2.cheatVersion).toBe("1.0");
      expect(cs2.deadstarVersion).toBe("2.0");
      expect(cs2.deadstarLoaderUrl).toBe(
        "https://exemplo.test/downloads/updates/cs2/2.0/480dee8681-DeadstarLoader.exe",
      );
      expect(cs2.deadstarLoaderSha256).toBe(
        "480dee8681abddde8327c599f64a682d9ceaaa40242a7545593cceb918c5df6e",
      );
      expect(cs2.deadstarInjectorUrl).toBe(
        "https://exemplo.test/downloads/updates/cs2/2.0/d2307c6011-cs2.exe",
      );
      expect(cs2.deadstarInjectorSha256).toBe(
        "d2307c60111c4f138ff43883c3e81a151127edc05c6bc81f2328b8277b5bcdfd",
      );
      expect(cs2.deadstarDllUrl).toBe(
        "https://exemplo.test/downloads/updates/cs2/2.0/1e09beb224-ds-cs-internal-dll.dll",
      );
      expect(cs2.deadstarDllSha256).toBe(
        "1e09beb2244ec3c0f75f19000c35a60af7c90e61600f06dadb0de4101693f435",
      );
    }
    const r6 = buildPanelManifest("r6", "https://exemplo.test/api/public/panel/manifest");
    expect(r6.product).toBe("r6");
    if (r6.product === "r6") {
      expect(r6.packageUrl).toContain("dropbox.com");
      expect(r6.bypassUrl).toBe("https://exemplo.test/downloads/CrispyR6Bypass.exe");
    }
    const bloodstrike = buildPanelManifest(
      "bloodstrike",
      "https://exemplo.test/api/public/panel/manifest",
    );
    expect(bloodstrike.product).toBe("bloodstrike");
    if (bloodstrike.product === "bloodstrike") {
      expect(bloodstrike.cheatUrl).toBe(
        "https://exemplo.test/downloads/bloodstrike/BloodStrikePro_nokey.exe",
      );
      expect(bloodstrike.cheatSha256).toBe(
        "b883b7c66bd4e0012ba546670e2da704b5d7c9d2003432b69a2498b367d76bf3",
      );
      expect(bloodstrike.cheatVersion).toBe("1.2");
    }
    const valorant = buildPanelManifest(
      "valorant",
      "https://exemplo.test/api/public/panel/manifest",
    );
    expect(valorant.product).toBe("valorant");
    if (valorant.product === "valorant") {
      expect(valorant.cheatUrl).toBe(
        "https://exemplo.test/downloads/valorant/valorant_patched.exe",
      );
      expect(valorant.cheatSha256).toBe(
        "e2b61bfea31d01f63de80b465d1134b8b013f77ddba516a0f070d5e3d6a96a10",
      );
      expect(valorant.cheatVersion).toBe("1.0");
    }
    const fortnite = buildPanelManifest(
      "fortnite",
      "https://exemplo.test/api/public/panel/manifest",
    );
    expect(fortnite.product).toBe("fortnite");
    if (fortnite.product === "fortnite") {
      expect(fortnite.driverUrl).toBe(
        "https://exemplo.test/downloads/fortnite/fortnite-driver.sys",
      );
      expect(fortnite.dllUrl).toBe("https://exemplo.test/downloads/fortnite/fortnite-usermode.dll");
      expect(fortnite.loaderUrl).toBe(
        "https://exemplo.test/downloads/fortnite/fortnite-loader.exe",
      );
      expect(fortnite.hostUrl).toBe("https://exemplo.test/downloads/fortnite/fortnite-host.exe");
      expect(fortnite.offsetsUrl).toBe("https://exemplo.test/downloads/fortnite/offsets.ini");
      expect(fortnite.kduUrl).toBe("https://exemplo.test/downloads/fortnite/KDU.exe");
      expect(fortnite.kduDllUrl).toBe("https://exemplo.test/downloads/fortnite/drv64.dll");
      expect(fortnite.driverSha256).toHaveLength(64);
      expect(fortnite.dllSha256).toHaveLength(64);
      expect(fortnite.loaderSha256).toHaveLength(64);
      expect(fortnite.hostSha256).toHaveLength(64);
      expect(fortnite.offsetsSha256).toHaveLength(64);
      expect(fortnite.kduSha256).toHaveLength(64);
      expect(fortnite.kduDllSha256).toHaveLength(64);
    }
  });

  it("signs and verifies short-lived launch tickets", async () => {
    const { ticket, expiresAt } = await issueLaunchTicket({
      licenseId: "7d6f7e2c-88b7-4e2a-9f27-3f0e5a1c2b3d",
      username: "cliente_r6",
    });
    expect(expiresAt).toBeGreaterThan(Math.floor(Date.now() / 1000));
    const payload = await verifyLaunchTicket(ticket);
    expect(payload?.sub).toBe("7d6f7e2c-88b7-4e2a-9f27-3f0e5a1c2b3d");
    expect(payload?.prd).toBe("r6");
  });

  it("rejects tampered or expired launch tickets", async () => {
    const { ticket } = await issueLaunchTicket({
      licenseId: "7d6f7e2c-88b7-4e2a-9f27-3f0e5a1c2b3d",
      username: "cliente_r6",
    });
    const [payloadPart, signature] = ticket.split(".");
    expect(await verifyLaunchTicket(`${payloadPart}x.${signature}`)).toBeNull();
    expect(await verifyLaunchTicket(`${payloadPart}.${signature?.slice(0, -2)}AA`)).toBeNull();
    expect(await verifyLaunchTicket("not-a-ticket")).toBeNull();

    const expired = await issueLaunchTicket({
      licenseId: "7d6f7e2c-88b7-4e2a-9f27-3f0e5a1c2b3d",
      username: "cliente_r6",
      ttlSeconds: -10,
    });
    expect(await verifyLaunchTicket(expired.ticket)).toBeNull();
  });
});
