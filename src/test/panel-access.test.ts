import { describe, expect, it } from "vitest";

import { isAllAccessUsername, isRetiredLegacyUsername } from "@/lib/panel-access";

describe("All-access owner account", () => {
  it("does not grant all access to the retired legacy backdoor username or random users", () => {
    expect(isAllAccessUsername("principal")).toBe(false);
    expect(isAllAccessUsername("principal01")).toBe(false);
    expect(isAllAccessUsername("cliente")).toBe(false);
    expect(isAllAccessUsername("")).toBe(false);
    expect(isAllAccessUsername(null)).toBe(false);
    expect(isAllAccessUsername(undefined)).toBe(false);
  });

  it("unlocks all games only for the owner e-mail", () => {
    expect(isAllAccessUsername("ryandlmg35@gmail.com")).toBe(true);
    expect(isAllAccessUsername("  RyanDLMG35@Gmail.com ")).toBe(true);
    expect(isAllAccessUsername("outro@gmail.com")).toBe(false);
  });

  it("marks the retired legacy username", () => {
    expect(isRetiredLegacyUsername("principal")).toBe(true);
    expect(isRetiredLegacyUsername(" Principal ")).toBe(true);
    expect(isRetiredLegacyUsername("ryandlmg35@gmail.com")).toBe(false);
  });
});
