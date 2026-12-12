// UPG-1 (#242): `next lint` was removed in Next.js 16, so lint runs ESLint 9
// directly with the framework's own rule set (the flat-config form of the old
// `.eslintrc.json` "extends": "next").
import next from "eslint-config-next"

const config = [
  {
    // docs/ holds bundled design-system copies, never app code (next lint did not read it either).
    ignores: [".next/**", "node_modules/**", ".claude/**", "docs/**", "next-env.d.ts"],
  },
  ...next,
  {
    rules: {
      // Kept from the old .eslintrc.json.
      "react/no-unescaped-entities": "off",
      // New in the Next.js 16 rule set (React Compiler rules). They are style
      // findings on code that works today; fixing them is UPG-2, not this
      // upgrade, so they warn here and go back to error in UPG-2.
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/static-components": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
      "react-hooks/use-memo": "warn",
      "react-hooks/incompatible-library": "warn",
      "react-hooks/globals": "warn",
      "react-hooks/error-boundaries": "warn",
      "react-hooks/set-state-in-render": "warn",
      "react-hooks/unsupported-syntax": "warn",
      "react-hooks/config": "warn",
      "react-hooks/gating": "warn",
    },
  },
]

export default config
