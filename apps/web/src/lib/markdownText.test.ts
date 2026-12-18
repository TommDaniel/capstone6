import { escapeMathAsterisks } from "./markdownText";

describe("escapeMathAsterisks", () => {
  it("escapa multiplicação e potência entre números/parênteses", () => {
    expect(escapeMathAsterisks("(12*7)+3 e (12*7)")).toBe("(12\\*7)+3 e (12\\*7)");
    expect(escapeMathAsterisks("2**8 = 256")).toBe("2\\*\\*8 = 256");
    expect(escapeMathAsterisks("(1+2)*(3)")).toBe("(1+2)\\*(3)");
  });

  it("não mexe em ênfase de verdade", () => {
    const text = "réplicas: **3** e *calma* e **negrito**";
    expect(escapeMathAsterisks(text)).toBe(text);
  });

  it("não mexe dentro de código", () => {
    const text = "conta `12*7` e\n```\nx = 2*3\n```\nfora 2*3";
    expect(escapeMathAsterisks(text)).toBe("conta `12*7` e\n```\nx = 2*3\n```\nfora 2\\*3");
  });
});
