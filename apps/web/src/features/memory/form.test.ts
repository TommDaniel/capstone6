import { MEMORY_MAX, validateMemory } from "./form";

describe("validateMemory", () => {
  it("aplica os limites 5..1000 da API", () => {
    expect(validateMemory("abc")).toMatch(/pelo menos 5/);
    expect(validateMemory("  fato válido ")).toBeNull();
    expect(validateMemory("a".repeat(MEMORY_MAX + 1))).toMatch(/até 1\.000/);
  });
});
