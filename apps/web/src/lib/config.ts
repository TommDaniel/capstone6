/** URL base da API. Vem do build (VITE_API_URL) para funcionar igual no Docker e no dev. */
export const API_URL: string = (import.meta.env.VITE_API_URL ?? "http://localhost:8080").replace(/\/+$/, "");
