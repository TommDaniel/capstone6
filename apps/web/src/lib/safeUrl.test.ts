import { safeUrl } from "./safeUrl";

describe("safeUrl", () => {
  it("mantém http e https", () => {
    expect(safeUrl("https://example.com/a?b=1")).toBe("https://example.com/a?b=1");
    expect(safeUrl("http://example.com")).toBe("http://example.com/");
  });

  it.each([
    "javascript:alert(1)",
    " JavaScript:alert(1)",
    "java\tscript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "file:///etc/passwd",
    "mailto:a@b.c",
    "/runs/1",
    "#topo",
    "",
  ])("recusa %j", (url) => {
    expect(safeUrl(url)).toBe("");
  });

  it("recusa vazio e nulo", () => {
    expect(safeUrl(undefined)).toBe("");
    expect(safeUrl(null)).toBe("");
  });
});
