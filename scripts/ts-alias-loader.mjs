// Resolve the TypeScript path alias used by the app when Node runs the tests directly.
// Vite and TypeScript read the same @/* -> src/* mapping from their own config;
// Node's native test runner needs this small ESM resolver hook; register-alias.mjs
// installs it (`node --import ./scripts/register-alias.mjs ...`, see the `test` script).
export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('@/')) {
    const target = new URL('../src/' + specifier.slice(2), import.meta.url).href;
    return nextResolve(target, context);
  }
  return nextResolve(specifier, context);
}
