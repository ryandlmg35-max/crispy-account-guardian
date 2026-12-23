import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { isAllAccessUsername } from "@/lib/panel-access";

beforeEach(() => {
  delete process.env["ALL_ACCESS_USERNAMES"];
});

afterEach(() => {
  delete process.env["ALL_ACCESS_USERNAMES"];
});

describe("All-access allowlist", () => {
  it("does not grant all access to any hardcoded username by default", () => {
    expect(isAllAccessUsername("principal")).toBe(false);
    expect(isAllAccessUsername("principal01")).toBe(false);
    expect(isAllAccessUsername("")).toBe(false);
    expect(isAllAccessUsername(null)).toBe(false);
    expect(isAllAccessUsername(undefined)).toBe(false);
  });

  it("unlocks only usernames explicitly listed in ALL_ACCESS_USERNAMES", () => {
    process.env["ALL_ACCESS_USERNAMES"] = " Admin , suporte ";
    expect(isAllAccessUsername("admin")).toBe(true);
    expect(isAllAccessUsername(" Suporte ")).toBe(true);
    expect(isAllAccessUsername("principal")).toBe(false);
    expect(isAllAccessUsername("principal01")).toBe(false);
    expect(isAllAccessUsername("cliente")).toBe(false);
  });

  it("ignores empty entries in ALL_ACCESS_USERNAMES", () => {
    process.env["ALL_ACCESS_USERNAMES"] = " , ,";
    expect(isAllAccessUsername("")).toBe(false);
    expect(isAllAccessUsername("principal")).toBe(false);
  });

  it("never grants all access to the retired legacy backdoor username", () => {
    process.env["ALL_ACCESS_USERNAMES"] = "principal, admin";
    expect(isAllAccessUsername("principal")).toBe(false);
    expect(isAllAccessUsername("admin")).toBe(true);
  });
});
