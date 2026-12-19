// ESLint 9 flat config (DEC-032): recommended + sonarjs como advertencias (DEC-034).
import js from "@eslint/js";
import globals from "globals";
import sonarjs from "eslint-plugin-sonarjs";

const asWarnings = (rules) =>
  Object.fromEntries(Object.entries(rules).map(([rule, level]) => [rule, level === "off" || level === 0 ? "off" : "warn"]));

export default [
  { ignores: ["node_modules/", "logs/", "coverage/", "public/"] },
  js.configs.recommended,
  {
    plugins: { sonarjs },
    languageOptions: { ecmaVersion: 2024, sourceType: "module", globals: { ...globals.node } },
    rules: {
      ...asWarnings(sonarjs.configs.recommended.rules),
      "no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true, caughtErrors: "none" }],
    },
  },
  {
    files: ["test/**/*.js"],
    languageOptions: { globals: { ...globals.jest } },
    // Datos de prueba (contraseñas e IPs ficticias) y guardianes que leen el repo: no son código de producción.
    rules: {
      "sonarjs/no-hardcoded-passwords": "off",
      "sonarjs/no-hardcoded-ip": "off",
      "sonarjs/no-os-command-from-path": "off",
      "sonarjs/no-nested-conditional": "off",
    },
  },
  { files: ["**/*.cjs"], languageOptions: { sourceType: "commonjs" } },
];
