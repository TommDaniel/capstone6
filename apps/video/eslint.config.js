import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

// Mesmas regras de qualidade do resto do monorepo (docs/REGRAS.md §1): CCN ≤ 10 e nada de `any`.
export default tseslint.config(
  { ignores: ["out", "build", "node_modules", "public"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.strict],
    files: ["**/*.{ts,tsx}"],
    languageOptions: { ecmaVersion: 2023, globals: globals.browser },
    plugins: { "react-hooks": reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      complexity: ["error", 10],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "max-depth": ["error", 3],
    },
  },
  {
    extends: [js.configs.recommended],
    files: ["scripts/**/*.mjs", "*.js"],
    languageOptions: { ecmaVersion: 2023, sourceType: "module", globals: { ...globals.node, ...globals.browser } },
    rules: { complexity: ["error", 10], "max-depth": ["error", 3] },
  },
);
