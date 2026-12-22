import { describe, expect, it } from "vitest";

import { isAllAccessUsername } from "@/lib/panel-access";

describe("all-access accounts", () => {
  it("unlocks all games only for principal", () => {
    expect(isAllAccessUsername("principal")).toBe(true);
    expect(isAllAccessUsername(" Principal ")).toBe(true);
    expect(isAllAccessUsername("principal01")).toBe(false);
    expect(isAllAccessUsername("principal02")).toBe(false);
    expect(isAllAccessUsername("outro")).toBe(false);
    expect(isAllAccessUsername("")).toBe(false);
    expect(isAllAccessUsername(null)).toBe(false);
  });
});
