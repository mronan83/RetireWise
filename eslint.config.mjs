import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // The theme's variables hold whole colours, so hsl(var(--border)) is not a
  // colour. A browser drops it without a word, and chart labels went black on
  // black for it (#90). Write var(--border).
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...["Literal[value=/(hsl|rgb)a?\\(\\s*var\\(/]", "TemplateElement[value.raw=/(hsl|rgb)a?\\(\\s*var\\(/]"].map((selector) => ({
          selector,
          message: "The theme's variables are whole colours: write var(--name), not hsl(var(--name)).",
        })),
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
