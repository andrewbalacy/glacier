import { expect, it } from "vitest";
import { parseTerminalSymbol } from "./range-selector";

it("preserves supported symbols without accepting arbitrary input", () => {
  for (const symbol of ["SOL-USD", "ETH-USD", "BTC-USD"]) {
    expect(parseTerminalSymbol(symbol)).toBe(symbol);
  }
  expect(parseTerminalSymbol("UNKNOWN")).toBe("BTC-USD");
});
