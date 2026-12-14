#!/usr/bin/env node
// Auditoría de solo lectura de un repo existente. No necesita init.
//   node audit.mjs [ruta] [--out <archivo.md>] [--json]
// Recoge hechos objetivos (lenguajes, stack, tests, CI, calidad, git); la interpretación la hace Claude.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseArgs, today } from './lib.mjs';

const args = parseArgs(process.argv.slice(2));
const root = path.resolve(args._[0] || '.');

const IGNORE = new Set([
  'node_modules', '.git', 'dist', 'build', 'out', 'coverage', 'vendor', 'bin', 'obj', '.next', '.nuxt',
  '.angular', '.turbo', '.cache', 'target', '__pycache__', '.venv', 'venv', '.idea', '.vscode', '.jelt-sl',
]);
const LANGS = {
  '.ts': 'TypeScript', '.tsx': 'TypeScript', '.js': 'JavaScript', '.jsx': 'JavaScript', '.mjs': 'JavaScript',
  '.cjs': 'JavaScript', '.vue': 'Vue', '.svelte': 'Svelte', '.py': 'Python', '.cs': 'C#', '.java': 'Java',
  '.kt': 'Kotlin', '.go': 'Go', '.rb': 'Ruby', '.php': 'PHP', '.rs': 'Rust', '.swift': 'Swift', '.dart': 'Dart',
  '.scss': 'SCSS', '.css': 'CSS', '.html': 'HTML', '.sql': 'SQL',
};
const TEST_RE = /(\.|_)(test|spec)s?\.[a-z]+$|Tests?\.cs$|_test\.go$|^test_.*\.py$/i;
const TEST_DIR_RE = /(^|[\\/])(__tests__|tests?|spec|e2e|cypress|playwright)([\\/]|$)/i;
const MANIFESTS = {
  'package.json': 'Node.js', 'composer.json': 'PHP (Composer)', 'requirements.txt': 'Python (pip)',
  'pyproject.toml': 'Python', 'pom.xml': 'Java (Maven)', 'build.gradle': 'Java/Kotlin (Gradle)',
  'go.mod': 'Go', 'Cargo.toml': 'Rust', 'Gemfile': 'Ruby', 'pubspec.yaml': 'Dart/Flutter',
};
const CI_FILES = ['.github/workflows', '.gitlab-ci.yml', 'azure-pipelines.yml', 'Jenkinsfile', 'bitbucket-pipelines.yml', '.circleci'];
const QUALITY_RE = /^(\.eslintrc.*|eslint\.config\.[a-z]+|\.prettierrc.*|prettier\.config\.[a-z]+|tsconfig\.json|\.editorconfig|\.stylelintrc.*|biome\.json|sonar-project\.properties|\.rubocop\.yml|phpstan\.neon|\.flake8|ruff\.toml|Directory\.Build\.props|\.husky)$/;

const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full);
    else if (e.isFile()) files.push(path.relative(root, full));
  }
})(root);

const r = {
  repo: root, date: today(), totals: { files: files.length }, languages: {}, manifests: [], frameworks: [],
  tests: { files: 0, dirs: [] }, ci: [], quality: [], docs: [], env: [], large: [], todos: 0, git: null,
};

const testDirs = new Set();
for (const f of files) {
  const base = path.basename(f);
  const lang = LANGS[path.extname(f).toLowerCase()];
  const isTest = TEST_RE.test(base) || TEST_DIR_RE.test(path.dirname(f));
  if (MANIFESTS[base]) r.manifests.push({ file: f, kind: MANIFESTS[base] });
  if (base.endsWith('.csproj') || base.endsWith('.sln')) r.manifests.push({ file: f, kind: '.NET' });
  if (QUALITY_RE.test(base)) r.quality.push(f);
  if (/^(readme|contributing|changelog|architecture)(\.[a-z]+)?$/i.test(base) || f.startsWith('docs' + path.sep)) r.docs.push(f);
  if (/^\.env(\..+)?$/.test(base)) r.env.push(f);
  if (!lang) continue;
  let text = '';
  try { text = fs.readFileSync(path.join(root, f), 'utf8'); } catch { continue; }
  const lines = text.split('\n').length;
  const L = (r.languages[lang] ||= { files: 0, lines: 0, testFiles: 0 });
  L.files++; L.lines += lines;
  if (isTest) { L.testFiles++; r.tests.files++; testDirs.add(path.dirname(f).split(path.sep).slice(0, 2).join('/')); }
  if (lines > 500 && !isTest) r.large.push({ file: f, lines });
  r.todos += (text.match(/\b(TODO|FIXME|HACK|XXX)\b/g) || []).length;
}
r.tests.dirs = [...testDirs].slice(0, 15);
r.large.sort((a, b) => b.lines - a.lines).splice(15);
for (const c of CI_FILES) if (fs.existsSync(path.join(root, c))) r.ci.push(c);

// Frameworks a partir de dependencias declaradas.
const KNOWN = ['react', 'next', '@angular/core', 'vue', 'nuxt', 'svelte', 'express', 'fastify', '@nestjs/core',
  'koa', 'vite', 'webpack', 'jest', 'vitest', 'mocha', 'cypress', '@playwright/test', 'typescript', 'prisma',
  'typeorm', 'sequelize', 'mongoose', 'tailwindcss', 'laravel/framework', 'symfony/symfony', 'phpunit/phpunit'];
for (const m of r.manifests) {
  try {
    const raw = fs.readFileSync(path.join(root, m.file), 'utf8');
    if (m.file.endsWith('package.json') || m.file.endsWith('composer.json')) {
      const j = JSON.parse(raw);
      const deps = { ...j.dependencies, ...j.devDependencies, ...j.require, ...j['require-dev'] };
      for (const k of KNOWN) if (deps[k]) r.frameworks.push(`${k}@${deps[k]}`);
      if (j.scripts) m.scripts = Object.keys(j.scripts);
    } else if (m.file.endsWith('.csproj')) {
      for (const [, pkg, ver] of raw.matchAll(/PackageReference Include="([^"]+)" Version="([^"]+)"/g)) {
        if (/AspNetCore|EntityFramework|xunit|NUnit|MSTest/i.test(pkg)) r.frameworks.push(`${pkg}@${ver}`);
      }
      const tf = raw.match(/<TargetFramework>([^<]+)/)?.[1];
      if (tf) r.frameworks.push(`TargetFramework ${tf}`);
    }
  } catch { /* manifiesto ilegible: se ignora */ }
}
r.frameworks = [...new Set(r.frameworks)];

// Historial git (si existe).
function git(...a) {
  return execFileSync('git', ['-C', root, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}
try {
  const churn = {};
  for (const f of git('log', '--since=12.months', '--name-only', '--pretty=format:').split('\n').filter(Boolean)) {
    churn[f] = (churn[f] || 0) + 1;
  }
  r.git = {
    commits: Number(git('rev-list', '--count', 'HEAD')),
    first: git('log', '--reverse', '--format=%as').split('\n')[0],
    last: git('log', '-1', '--format=%as'),
    authors12m: new Set(git('log', '--since=12.months', '--format=%ae').split('\n').filter(Boolean)).size,
    hotspots: Object.entries(churn).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([file, changes]) => ({ file, changes })),
  };
} catch { r.git = null; }

const srcLines = Object.values(r.languages).reduce((s, l) => s + l.lines, 0);
const srcFiles = Object.values(r.languages).reduce((s, l) => s + l.files - l.testFiles, 0);
r.totals.codeLines = srcLines;
r.totals.testRatio = srcFiles ? +(r.tests.files / srcFiles).toFixed(2) : 0;

if (args.json) { console.log(JSON.stringify(r, null, 2)); process.exit(0); }

const md = [];
md.push(`# Auditoría — ${path.basename(root)}`, '', `Fecha: ${r.date} · Archivos: ${r.totals.files} · Líneas de código: ${srcLines}`, '');
md.push('## Lenguajes', '| Lenguaje | Archivos | Líneas | Tests |', '|---|---|---|---|');
for (const [k, v] of Object.entries(r.languages).sort((a, b) => b[1].lines - a[1].lines)) md.push(`| ${k} | ${v.files} | ${v.lines} | ${v.testFiles} |`);
md.push('', '## Stack', ...(r.manifests.length ? r.manifests.map((m) => `- ${m.kind}: \`${m.file}\`${m.scripts ? ` · scripts: ${m.scripts.join(', ')}` : ''}`) : ['- Sin manifiestos reconocidos']));
md.push('', `**Frameworks y librerías clave:** ${r.frameworks.join(', ') || '—'}`);
md.push('', '## Tests', `- Archivos de test: ${r.tests.files} (ratio test/código: ${r.totals.testRatio})`, `- Ubicaciones: ${r.tests.dirs.join(', ') || '—'}`);
md.push('', '## Calidad y CI', `- CI: ${r.ci.join(', ') || '✘ no detectado'}`, `- Configuración de calidad: ${r.quality.join(', ') || '✘ no detectada'}`, `- TODO/FIXME/HACK: ${r.todos}`);
md.push('', '## Documentación y configuración', `- Docs: ${r.docs.slice(0, 10).join(', ') || '✘ sin README'}`, `- Archivos .env: ${r.env.join(', ') || '—'}${r.env.some((e) => !/example|sample|template/i.test(e)) ? '  ⚠ revisar que no estén versionados con secretos' : ''}`);
md.push('', '## Archivos grandes (>500 líneas)', ...(r.large.length ? r.large.map((l) => `- \`${l.file}\` (${l.lines})`) : ['- Ninguno']));
if (r.git) {
  md.push('', '## Git', `- ${r.git.commits} commits · del ${r.git.first} al ${r.git.last} · ${r.git.authors12m} autor(es) en 12 meses`);
  md.push('- Hotspots (más cambios en 12 meses):', ...r.git.hotspots.map((h) => `  - \`${h.file}\` (${h.changes})`));
} else md.push('', '## Git', '- No es un repo git o no hay historial');
md.push('', '## Interpretación', '<!-- La completa Claude: riesgos, deuda técnica, recomendaciones y cómo afecta al PRD/TRD brownfield. -->', '');

const out = md.join('\n');
if (args.out) { fs.mkdirSync(path.dirname(path.resolve(args.out)), { recursive: true }); fs.writeFileSync(args.out, out); console.log(`Auditoría escrita en ${args.out}`); }
else console.log(out);
