import { draftFromFile, EMPTY_DRAFT, hasErrors, isAcceptedFile, isUrl, MAX_CONTENT_CHARS, titleFromFilename, toIngestInput, validateIngest } from "./form";

describe("formulário de ingestão", () => {
  it("exige título e conteúdo", () => {
    const errors = validateIngest(EMPTY_DRAFT);
    expect(errors.title).toBeDefined();
    expect(errors.content).toBeDefined();
    expect(hasErrors(errors)).toBe(true);
    expect(hasErrors(validateIngest({ title: "Manual", source: "", content: "texto" }))).toBe(false);
  });

  it("recusa conteúdo acima de 200 mil caracteres", () => {
    const errors = validateIngest({ title: "Grande", source: "", content: "a".repeat(MAX_CONTENT_CHARS + 1) });
    expect(errors.content?.[0]).toMatch(/200 mil/);
  });

  it("omite a fonte vazia e apara espaços", () => {
    expect(toIngestInput({ title: "  Manual ", source: "  ", content: " texto " })).toEqual({ title: "Manual", content: "texto" });
    expect(toIngestInput({ title: "Manual", source: "manual.md", content: "x" })).toEqual({ title: "Manual", source: "manual.md", content: "x" });
  });

  it("sugere título e fonte a partir do arquivo sem sobrescrever o que já foi digitado", () => {
    expect(titleFromFilename("manual-de-deploy_v2.md")).toBe("manual de deploy v2");
    expect(draftFromFile(EMPTY_DRAFT, "guia.md", "# Guia")).toEqual({ title: "guia", source: "guia.md", content: "# Guia" });
    expect(draftFromFile({ title: "Meu título", source: "", content: "" }, "guia.md", "x").title).toBe("Meu título");
  });

  it("aceita só .md/.txt e reconhece URLs", () => {
    expect(isAcceptedFile("a.MD")).toBe(true);
    expect(isAcceptedFile("a.pdf")).toBe(false);
    expect(isUrl("https://docs.exemplo.dev/a")).toBe(true);
    expect(isUrl("manual.md")).toBe(false);
  });
});
