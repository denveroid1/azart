// Enforce the dependency direction between the application layers.
// Rules:
//   shared -> shared only (never data or features)
//   data -> data/shared (never features)
//   each feature -> its own feature + data/shared (never another feature)
// App.tsx is the composition root and is intentionally outside these checks.
// src/worker.ts is a separate Cloudflare runtime; src/version.ts is a release leaf constant.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const srcRoot = join(root, 'src');
const SOURCE_EXTENSIONS = /\.(?:ts|tsx|js|jsx|mts|cts)$/;
const violations = [];
let scannedFiles = 0;

function collectSourceFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (entry.isFile() && SOURCE_EXTENSIONS.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

function projectPath(filePath) {
  return relative(root, filePath).split(sep).join('/');
}

function resolveImportPath(importer, specifier) {
  if (specifier.startsWith('@/')) {
    return normalizeProjectPath('src/' + specifier.slice(2));
  }
  if (specifier.startsWith('./') || specifier.startsWith('../')) {
    const slash = importer.lastIndexOf('/');
    return normalizeProjectPath(importer.slice(0, slash + 1) + specifier);
  }
  // Also recognize baseUrl-style imports such as "src/shared/...".
  if (specifier.startsWith('src/')) {
    return normalizeProjectPath(specifier);
  }
  return null;
}

function normalizeProjectPath(value) {
  const parts = [];
  for (const part of value.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') parts.pop();
    else parts.push(part);
  }
  return parts.join('/');
}

function getLayer(path) {
  const parts = path.split('/');
  if (parts[0] !== 'src') return null;
  if (parts[1] === 'shared' || parts[1] === 'data') {
    return { name: parts[1], feature: null };
  }
  if (parts[1] === 'features') {
    return { name: 'features', feature: parts[2] || null };
  }
  return null;
}

function collectImports(sourceFile) {
  const imports = [];
  function visit(node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
      imports.push({
        specifier: node.moduleSpecifier.text,
        line: sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1,
      });
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments.length === 1 &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      imports.push({
        specifier: node.arguments[0].text,
        line: sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1,
      });
    } else if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'require' &&
      node.arguments.length === 1 &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      imports.push({
        specifier: node.arguments[0].text,
        line: sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1,
      });
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
  return imports;
}

for (const filePath of collectSourceFiles(srcRoot)) {
  const file = projectPath(filePath);
  const sourceLayer = getLayer(file);
  if (!sourceLayer) continue;

  scannedFiles++;
  const content = readFileSync(filePath, 'utf8');
  const scriptKind =
    file.endsWith('.tsx') || file.endsWith('.jsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sourceFile = ts.createSourceFile(
    filePath,
    content,
    ts.ScriptTarget.Latest,
    true,
    scriptKind,
  );

  for (const item of collectImports(sourceFile)) {
    const targetPath = resolveImportPath(file, item.specifier);
    if (!targetPath) continue;
    const targetLayer = getLayer(targetPath);
    if (!targetLayer) continue;

    let reason = null;
    if (
      sourceLayer.name === 'shared' &&
      (targetLayer.name === 'data' || targetLayer.name === 'features')
    ) {
      reason = 'shared cannot depend on data or features';
    } else if (sourceLayer.name === 'data' && targetLayer.name === 'features') {
      reason = 'data cannot depend on features';
    } else if (
      sourceLayer.name === 'features' &&
      targetLayer.name === 'features' &&
      sourceLayer.feature !== targetLayer.feature
    ) {
      reason = targetLayer.feature
        ? `feature "${sourceLayer.feature}" cannot depend on feature "${targetLayer.feature}"`
        : 'features cannot import the features root barrel';
    }

    if (reason) {
      violations.push(`${file}:${item.line} -> "${item.specifier}": ${reason}`);
    }
  }
}

if (violations.length) {
  console.error(
    `[check-architecture] FAIL: ${violations.length} forbidden dependency(s) in ${scannedFiles} source files:`,
  );
  for (const violation of violations) console.error('  - ' + violation);
  process.exitCode = 1;
} else {
  console.log(
    `[check-architecture] OK: dependency boundaries hold across ${scannedFiles} source files`,
  );
}
