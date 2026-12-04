import { describe, expect, it } from "vitest";
import { passwordErrorMessage } from "./passwordError";

describe("passwordErrorMessage", () => {
  it("traduz só a recusa de senha comum", () => {
    const rejected = new Error("Invalid `password` param: Password must be between 8 and 265 characters long, and should not be one of the commonly used password.");
    expect(passwordErrorMessage(rejected)).toMatch(/muito comum/);
    expect(passwordErrorMessage(new Error("Invalid credentials"))).toBeUndefined();
    expect(passwordErrorMessage(undefined)).toBeUndefined();
  });
});
