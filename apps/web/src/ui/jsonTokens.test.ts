import { tokenizeJson } from "./jsonTokens";

describe("tokenizeJson", () => {
  it("separa chaves, strings, números e literais sem perder texto", () => {
    const source = JSON.stringify({ tool: "calculator", value: 8, ok: true, none: null }, null, 2);
    const tokens = tokenizeJson(source);
    expect(tokens.map((t) => t.text).join("")).toBe(source);
    expect(tokens.find((t) => t.text === '"tool"')?.className).toBe("text-borage");
    expect(tokens.find((t) => t.text === '"calculator"')?.className).toBe("text-sage");
    expect(tokens.find((t) => t.text === "8")?.className).toBe("text-honey");
    expect(tokens.find((t) => t.text === "true")?.className).toBe("text-lavender");
  });
});
