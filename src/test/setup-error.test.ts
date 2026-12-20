import { describe, expect, it } from "vitest";
import { getSetupCreationError } from "../lib/setup-error";

describe("setup creation errors", () => {
  it("asks for a new password, not a new email, when the password is weak", () => {
    const message = getSetupCreationError("weak_password");
    expect(message).toContain("senha é fraca");
    expect(message).not.toContain("outro e-mail");
  });

  it("asks for another email only when the account already exists", () => {
    expect(getSetupCreationError("email_exists")).toContain("outro e-mail");
    expect(getSetupCreationError("user_already_exists")).toContain("outro e-mail");
  });

  it("does not expose unknown provider errors", () => {
    expect(getSetupCreationError("unexpected_failure")).toBe(
      "Não foi possível criar o acesso agora. Tente novamente em instantes.",
    );
  });
});
