import { fold, highlight, queryTerms } from "./highlight";

describe("highlight", () => {
  it("fold tira acento e caixa sem mudar o comprimento", () => {
    expect(fold("Configuração ÁGIL")).toBe("configuracao agil");
    expect(fold("Configuração ÁGIL")).toHaveLength("Configuração ÁGIL".length);
  });

  it("queryTerms ignora palavras curtas e repetidas e ordena das maiores para as menores", () => {
    expect(queryTerms("Como faço o deploy do deploy em produção?")).toEqual(["producao", "deploy", "como", "faco"]);
  });

  it("marca termos ignorando acento e caixa, preservando o texto original", () => {
    const parts = highlight("A configuração do Deploy fica no README.", "configuracao deploy");
    expect(parts).toEqual([
      { text: "A ", match: false },
      { text: "configuração", match: true },
      { text: " do ", match: false },
      { text: "Deploy", match: true },
      { text: " fica no README.", match: false },
    ]);
  });

  it("sem termos válidos devolve o texto inteiro sem marca", () => {
    expect(highlight("Texto qualquer", "de o")).toEqual([{ text: "Texto qualquer", match: false }]);
  });

  it("junta ocorrências sobrepostas num trecho só", () => {
    expect(highlight("tokenização", "token tokenizacao").filter((part) => part.match)).toEqual([{ text: "tokenização", match: true }]);
  });
});

describe("highlight com emoji", () => {
  it("mantém os índices alinhados depois de caracteres fora do BMP", () => {
    const parts = highlight("🐝 deploy pronto", "deploy");
    expect(parts.map((part) => part.text).join("")).toBe("🐝 deploy pronto");
    expect(parts.find((part) => part.match)?.text).toBe("deploy");
  });
});
