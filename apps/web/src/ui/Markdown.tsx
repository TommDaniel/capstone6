import { ImageOff } from "lucide-react";
import { memo, type ComponentPropsWithoutRef, type ReactElement, type ReactNode } from "react";
import ReactMarkdown, { type Components, type ExtraProps } from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import { escapeMathAsterisks } from "@/lib/markdownText";
import { safeUrl } from "@/lib/safeUrl";
import { cn } from "./cn";

/**
 * Texto do modelo em markdown, renderizado com segurança.
 *
 * O que: negrito, itálico, listas, código, citações, tabelas (GFM) e links viram elementos com a tipografia
 * do favo (`.md-favo` em `index.css`).
 * Por quê: com modelos reais a resposta vem em markdown e o painel mostrava `**` e `-` crus.
 * Como (segurança, o conteúdo é NÃO confiável):
 * - `react-markdown` monta elementos React a partir da árvore (nada de `innerHTML`) e não usamos `rehype-raw`.
 *   HTML escrito no texto (`<script>`, `<img onerror>`) vira **texto literal** (`remarkHtmlAsText`): nada some
 *   da resposta e nada executa. `skipHtml` fica ligado como segunda trava.
 * - `urlTransform` = `safeUrl`: só `http`/`https` sobrevivem; link com outro esquema vira texto simples.
 * - Imagens nunca são carregadas (rastreamento, conteúdo inesperado): viram um link "imagem: alt".
 *
 * `variant`:
 * - `prose` (Resposta do run): títulos do modelo viram h3–h6, abaixo do h2 da seção.
 * - `compact` (steps, conversa anterior): títulos viram parágrafo em negrito, para não poluir o sumário
 *   de títulos da página com cada resposta intermediária.
 */
export type MarkdownVariant = "prose" | "compact";

interface MarkdownProps {
  children: string;
  variant?: MarkdownVariant;
  className?: string;
}

type AnchorProps = ComponentPropsWithoutRef<"a"> & ExtraProps;
type ImageProps = ComponentPropsWithoutRef<"img"> & ExtraProps;
/** Blocos só usam os filhos (o resto das props do mdast nunca chega ao DOM). */
type BlockProps = { children?: ReactNode };

function SafeLink({ href, children }: AnchorProps) {
  if (!href) return <span className="md-dead-link">{children}</span>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="sr-only"> (abre em nova aba)</span>
    </a>
  );
}

function ImageAsLink({ src, alt }: ImageProps) {
  const label = alt?.trim() ? `imagem: ${alt.trim()}` : "imagem";
  const href = typeof src === "string" ? src : "";
  const content = (
    <>
      <ImageOff aria-hidden="true" className="inline size-3.5 align-[-2px]" strokeWidth={1.75} />
      {label}
    </>
  );
  if (!href) return <span className="md-image">{content}</span>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="md-image">
      {content}
      <span className="sr-only"> (não carregada; abre em nova aba)</span>
    </a>
  );
}

function ScrollTable({ children }: BlockProps) {
  return (
    // tabIndex: a tabela rola na horizontal; sem foco, quem usa teclado não alcança as colunas (WCAG 2.1.1).
    <div className="md-table" tabIndex={0} role="region" aria-label="Tabela da resposta">
      <table>{children}</table>
    </div>
  );
}

function CodeBlock({ children }: BlockProps) {
  return <pre tabIndex={0}>{children}</pre>;
}

/** h1 do modelo → h3 (a seção já é h2), e assim por diante até h6. */
function shiftedHeading(level: number) {
  const Tag = `h${Math.min(level + 2, 6)}` as "h3" | "h4" | "h5" | "h6";
  return function Heading({ children }: BlockProps) {
    return <Tag className={`md-h md-h${Math.min(level, 3)}`}>{children}</Tag>;
  };
}

function flatHeading(level: number) {
  return function Heading({ children }: BlockProps) {
    return <p className={`md-h md-h${Math.min(level, 3)}`}>{children}</p>;
  };
}

function headings(make: (level: number) => (props: BlockProps) => ReactElement): Components {
  return { h1: make(1), h2: make(2), h3: make(3), h4: make(4), h5: make(5), h6: make(6) };
}

const BASE: Components = { a: SafeLink, img: ImageAsLink, table: ScrollTable, pre: CodeBlock };

const COMPONENTS: Record<MarkdownVariant, Components> = {
  prose: { ...BASE, ...headings(shiftedHeading) },
  compact: { ...BASE, ...headings(flatHeading) },
};

/** Forma mínima de um nó mdast (só o que o plugin abaixo lê). */
interface MdNode {
  type: string;
  value?: string;
  children?: MdNode[];
}

/** Troca nós `html` por `text`: o React escapa texto, então a tag aparece escrita e nunca vira elemento. */
function remarkHtmlAsText() {
  const visit = (node: MdNode) => {
    if (node.type === "html") node.type = "text";
    node.children?.forEach(visit);
  };
  return visit;
}

/** GFM (tabelas, ~~riscado~~, autolink) e quebra de linha simples como `<br>` (o modelo escreve assim). */
const REMARK_PLUGINS = [remarkGfm, remarkBreaks, remarkHtmlAsText];

/** `memo`: o detalhe do run re-renderiza a cada evento SSE; o parse só refaz quando o texto muda. */
export const Markdown = memo(function Markdown({ children, variant = "prose", className }: MarkdownProps) {
  return (
    <div className={cn("md-favo", variant === "compact" && "md-compact", className)}>
      <ReactMarkdown remarkPlugins={REMARK_PLUGINS} components={COMPONENTS[variant]} urlTransform={safeUrl} skipHtml>
        {escapeMathAsterisks(children)}
      </ReactMarkdown>
    </div>
  );
});
