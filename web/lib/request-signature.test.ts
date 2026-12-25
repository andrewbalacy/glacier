import { expect, it } from "vitest";
import { signMarketRead } from "./request-signature";

it("matches the API signature and rejects missing or ambiguous identity", () => {
  const key = "a".repeat(64);
  const path = "/analytics?symbol=SOL-USD&limit=30";
  const signed = signMarketRead(path, "192.0.2.1", key, 1700000000, "b".repeat(32));
  expect(signed.split(".").pop()).toBe("8c6a1011b1712ad1b54852f60b338000bd094b604a07deffe610bdc0c7211e92");
  expect(signed).not.toContain("192.0.2.1");
  for (const ip of [null, "", "192.0.2.1, 192.0.2.2"]) {
    expect(() => signMarketRead(path, ip, key)).toThrow();
  }
  expect(() => signMarketRead(path, "::1", undefined)).toThrow();
  expect(signMarketRead(path, "::1", key)).not.toBe(signMarketRead(path, "::1", key));
});
