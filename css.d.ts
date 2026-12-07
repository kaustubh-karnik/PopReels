// Lets TypeScript resolve plain stylesheet imports such as `import "./globals.css"`.
// Newer TypeScript versions check side-effect imports (noUncheckedSideEffectImports).
declare module "*.css";
