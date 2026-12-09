import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },
  {
    // Next keeps the previous page mounted but hidden: queries that can match hidden
    // elements must go through visible() (e2e/visible.ts). Role queries skip them.
    files: ["e2e/**/*.ts"],
    ignores: ["e2e/visible.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.type='MemberExpression'][callee.property.name=/^(getByText|getByLabel|getByPlaceholder|getByTestId|getByAltText|getByTitle|locator)$/]:not(CallExpression[callee.name='visible'] > CallExpression)",
          message:
            "Wrap text, label and CSS locators in visible() from e2e/visible.ts: the hidden previous page can match too.",
        },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
    "docs/**",
  ]),
]);

export default eslintConfig;
