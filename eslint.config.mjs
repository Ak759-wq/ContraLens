import tseslint from "typescript-eslint";
export default [
  {
    files: ["**/*.{tsx,ts,cjs}"],
    languageOptions: { parser: tseslint.parser },
    plugins: { "@typescript-eslint": tseslint.plugin },
    rules: {
      "no-dupe-keys": "error",
      "no-duplicate-case": "error",
      "no-empty": ["error", { allowEmptyCatch: true }],
      "no-unsafe-optional-chaining": "error",
      "no-unreachable": "error",
      "no-constant-condition": "error",
      "no-self-assign": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { args: "none", caughtErrors: "none" },
      ],
    },
  },
];
