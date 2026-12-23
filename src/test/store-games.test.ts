import { describe, expect, it } from "vitest";

import { availableStoreGame, findStoreGame, STORE_GAMES } from "@/lib/store-games";

describe("store games", () => {
  it("lists nine games with four available", () => {
    expect(STORE_GAMES).toHaveLength(9);
    const available = STORE_GAMES.filter((game) => game.status === "available");
    expect(available.map((game) => game.id)).toEqual(["cs2", "bloodstrike", "r6", "valorant"]);
    for (const game of available) {
      expect(game.gameId).toBe(game.id);
      expect(game.features?.length ?? 0).toBeGreaterThan(0);
      expect(game.art).toMatch(/^\/games\//);
    }
  });

  it("finds games case-insensitively and only exposes detail for available ones", () => {
    expect(findStoreGame("CS2")?.name).toBe("Counter-Strike 2");
    expect(findStoreGame("r6")?.short).toBe("R6");
    expect(findStoreGame("valorant")?.status).toBe("available");
    expect(availableStoreGame("valorant")?.gameId).toBe("valorant");
    expect(findStoreGame("fortnite")?.status).toBe("soon");
    expect(availableStoreGame("fortnite")).toBeNull();
    expect(availableStoreGame("cs2")?.gameId).toBe("cs2");
    expect(availableStoreGame("nao-existe")).toBeNull();
  });
});
