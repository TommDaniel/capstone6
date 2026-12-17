import { HEX_PATH } from "@/ui/HexCell";

/** Marca: célula de mel com um alvéolo dentro. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 27" aria-hidden="true" className={className}>
      <path d={HEX_PATH} className="fill-honey-fill" />
      <path d="M12 8.6 17.4 11.7v6.2L12 21l-5.4-3.1v-6.2z" className="fill-canvas" />
      <path d="M12 12.4 14.4 13.8v2.6L12 17.8l-2.4-1.4v-2.6z" className="fill-honey-fill" />
    </svg>
  );
}
