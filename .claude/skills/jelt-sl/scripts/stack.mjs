#!/usr/bin/env node
// Detección del stack del proyecto, para cualquier lenguaje. Solo lectura salvo con --write.
//   node stack.mjs [ruta] [--json] [--write] [--claude-md]
// Recorre los manifiestos (composer.json, pyproject.toml, *.csproj, pom.xml, go.mod, Gemfile, package.json…),
// deduce por carpeta el lenguaje, el framework, el área (frontend / backend / fullstack / mobile / library)
// y los comandos de build, lint y pruebas (unit / integration / e2e).
// --write guarda el resultado en .jelt-sl/config.json (clave "stack"); --claude-md imprime las secciones de CLAUDE.md.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, findRoot, loadConfig, saveConfig, die } from './lib.mjs';

const args = parseArgs(process.argv.slice(2));
const root = path.resolve(args._[0] || '.');

const IGNORE = new Set(['node_modules', '.git', 'vendor', 'dist', 'build', 'out', 'bin', 'obj', 'target', '.venv', 'venv',
  '__pycache__', '.next', '.nuxt', '.angular', 'coverage', '.idea', '.vscode', '.jelt-sl', '.claude', 'storage', '.dart_tool']);
const MAX_DEPTH = 3;

const exists = (dir, f) => fs.existsSync(path.join(dir, f));
const read = (dir, f) => { try { return fs.readFileSync(path.join(dir, f), 'utf8'); } catch { return ''; } };
const json = (dir, f) => { try { return JSON.parse(read(dir, f)); } catch { return {}; } };
const firstDir = (dir, list) => list.find((d) => exists(dir, d));

// ---------- Detectores por lenguaje. Cada uno devuelve null o un "módulo" del stack. ----------

function detectNode(dir) {
  if (!exists(dir, 'package.json')) return null;
  const pkg = json(dir, 'package.json');
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  const has = (d) => Boolean(deps[d]);
  const scripts = pkg.scripts || {};
  const pm = exists(dir, 'pnpm-lock.yaml') ? 'pnpm' : exists(dir, 'yarn.lock') ? 'yarn' : exists(dir, 'bun.lockb') || exists(dir, 'bun.lock') ? 'bun' : 'npm';
  const run = (s) => (pm === 'npm' ? `npm run ${s}` : `${pm} ${s}`);
  const x = pm === 'npm' ? 'npx' : pm === 'yarn' ? 'yarn' : pm === 'bun' ? 'bunx' : 'pnpm exec';

  const FW = [
    ['next', 'Next.js', 'fullstack'], ['nuxt', 'Nuxt', 'fullstack'], ['@remix-run/node', 'Remix', 'fullstack'],
    ['@sveltejs/kit', 'SvelteKit', 'fullstack'], ['react-native', 'React Native', 'mobile'], ['expo', 'Expo', 'mobile'],
    ['@angular/core', 'Angular', 'frontend'], ['react', 'React', 'frontend'], ['vue', 'Vue', 'frontend'],
    ['svelte', 'Svelte', 'frontend'], ['@nestjs/core', 'NestJS', 'backend'], ['express', 'Express', 'backend'],
    ['fastify', 'Fastify', 'backend'], ['koa', 'Koa', 'backend'], ['hono', 'Hono', 'backend'],
  ];
  const fw = FW.find(([d]) => has(d));
  // Un package.json que solo tiene herramientas de build (p. ej. Vite dentro de un proyecto Laravel) no es un área propia.
  if (!fw && !scripts.test && !scripts.start && !scripts.dev) return { tooling: true, dir, pm, deps };

  const lang = has('typescript') || exists(dir, 'tsconfig.json') ? 'TypeScript' : 'JavaScript';
  const area = fw ? fw[2] : (pkg.bin || pkg.main || pkg.exports) && !scripts.start ? 'library' : 'backend';

  let unit = '';
  if (has('vitest')) unit = `${x} vitest run`;
  else if (has('jest')) unit = `${x} jest`;
  else if (fw?.[1] === 'Angular' || has('karma')) unit = `${x} ng test --watch=false`;
  else if (has('mocha')) unit = `${x} mocha`;
  else if (scripts.test && !/no test specified/.test(scripts.test)) unit = run('test');

  let e2e = '';
  if (has('@playwright/test')) e2e = `${x} playwright test`;
  else if (has('cypress')) e2e = `${x} cypress run`;
  else if (scripts.e2e || scripts['test:e2e']) e2e = run(scripts.e2e ? 'e2e' : 'test:e2e');

  let integration = '';
  if (has('supertest') || has('@nestjs/testing')) integration = scripts['test:e2e'] && area === 'backend' ? run('test:e2e') : `${unit} (tests *.int.* / *.e2e-spec.*)`;
  if (area === 'backend' && e2e === run('test:e2e')) e2e = '';

  return {
    language: lang, framework: fw?.[1] || (area === 'library' ? 'librería' : 'Node.js'), version: fw ? deps[fw[0]] : '', area,
    commands: {
      install: pm === 'npm' ? 'npm install' : `${pm} install`,
      build: scripts.build ? run('build') : '',
      lint: scripts.lint ? run('lint') : has('eslint') ? `${x} eslint .` : has('@biomejs/biome') ? `${x} biome check .` : '',
      unit, integration, e2e,
      unitOne: !unit ? '' : unit.includes('ng test') ? `${unit} --include <archivo>` : `${unit} <archivo> -t "<nombre>"`,
      start: scripts.dev ? run('dev') : scripts.start ? run('start') : '',
    },
    tests: firstDir(dir, ['tests', 'test', '__tests__', 'src', 'e2e']) || '',
  };
}

function detectPhp(dir, tooling) {
  if (!exists(dir, 'composer.json')) return null;
  const c = json(dir, 'composer.json');
  const deps = { ...c.require, ...c['require-dev'] };
  const has = (d) => Boolean(deps[d]);
  const fw = has('laravel/framework') ? 'Laravel' : has('symfony/framework-bundle') || has('symfony/symfony') ? 'Symfony'
    : has('cakephp/cakephp') ? 'CakePHP' : has('codeigniter4/framework') ? 'CodeIgniter' : has('slim/slim') ? 'Slim' : 'PHP';
  const pest = has('pestphp/pest');
  const laravel = fw === 'Laravel';
  const unit = laravel ? 'php artisan test --testsuite=Unit' : pest ? 'vendor/bin/pest' : fw === 'Symfony' ? 'php bin/phpunit' : 'vendor/bin/phpunit';
  const integration = laravel ? 'php artisan test --testsuite=Feature' : fw === 'Symfony' ? 'php bin/phpunit tests/Functional' : '';
  // Laravel + Vite con React/Vue/Svelte (Inertia, Livewire con JS) = fullstack en la misma carpeta.
  // Laravel con vistas Blade propias (más que la de bienvenida) también tiene trabajo de frontend.
  const views = laravel && exists(dir, 'resources/views') ? countFiles(path.join(dir, 'resources/views'), /\.blade\.php$/) : 0;
  const area = views > 2 ? 'fullstack' : 'backend';
  const e2e = has('laravel/dusk') ? 'php artisan dusk'
    : tooling?.deps?.['@playwright/test'] ? 'npx playwright test' : tooling?.deps?.cypress ? 'npx cypress run' : '';
  return {
    language: 'PHP', framework: fw, version: deps[{ Laravel: 'laravel/framework', Symfony: 'symfony/framework-bundle' }[fw]] || deps.php || '', area,
    commands: {
      install: 'composer install' + (tooling ? ` && ${tooling.pm} install` : ''),
      build: tooling ? `${tooling.pm === 'npm' ? 'npm run' : tooling.pm} build` : '',
      lint: has('laravel/pint') ? 'vendor/bin/pint --test' : has('phpstan/phpstan') ? 'vendor/bin/phpstan analyse'
        : has('friendsofphp/php-cs-fixer') ? 'vendor/bin/php-cs-fixer fix --dry-run' : has('squizlabs/php_codesniffer') ? 'vendor/bin/phpcs' : '',
      unit, integration, e2e,
      unitOne: laravel ? 'php artisan test --filter "<nombre>"' : `${pest ? 'vendor/bin/pest' : 'vendor/bin/phpunit'} --filter "<nombre>"`,
      start: laravel ? 'php artisan serve' : fw === 'Symfony' ? 'symfony serve' : '',
    },
    tests: firstDir(dir, ['tests']) || '',
  };
}

function detectPython(dir) {
  const files = ['pyproject.toml', 'requirements.txt', 'requirements-dev.txt', 'setup.py', 'Pipfile'];
  if (!files.some((f) => exists(dir, f))) return null;
  const text = files.map((f) => read(dir, f)).join('\n').toLowerCase();
  const has = (d) => new RegExp(`(^|[\\s"'\\[,])${d.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'm').test(text);
  const fw = has('django') ? 'Django' : has('fastapi') ? 'FastAPI' : has('flask') ? 'Flask' : has('streamlit') ? 'Streamlit' : 'Python';
  const r = exists(dir, 'uv.lock') ? 'uv run ' : exists(dir, 'poetry.lock') ? 'poetry run ' : exists(dir, 'Pipfile') ? 'pipenv run ' : '';
  const pytest = has('pytest') || exists(dir, 'pytest.ini') || exists(dir, 'conftest.py');
  const unit = pytest ? `${r}pytest` : fw === 'Django' ? `${r}python manage.py test` : `${r}python -m unittest`;
  const isApp = fw !== 'Python' || exists(dir, 'manage.py');
  return {
    language: 'Python', framework: fw, version: '', area: isApp ? 'backend' : 'library',
    commands: {
      install: r.startsWith('uv') ? 'uv sync' : r.startsWith('poetry') ? 'poetry install' : r.startsWith('pipenv') ? 'pipenv install --dev' : 'pip install -r requirements.txt',
      build: '',
      lint: has('ruff') ? `${r}ruff check .` : has('flake8') ? `${r}flake8` : has('pylint') ? `${r}pylint .` : '',
      unit: pytest ? `${unit} tests/unit` : unit,
      integration: pytest ? `${unit} tests/integration` : '',
      e2e: has('pytest-playwright') || has('playwright') ? `${r}pytest tests/e2e` : has('selenium') ? `${r}pytest tests/e2e` : '',
      unitOne: pytest ? `${r}pytest <archivo>::<test>` : `${unit} <modulo.Clase.test>`,
      start: fw === 'Django' ? `${r}python manage.py runserver` : fw === 'FastAPI' ? `${r}uvicorn <app>:app --reload` : fw === 'Flask' ? `${r}flask run` : '',
    },
    tests: firstDir(dir, ['tests', 'test']) || '',
  };
}

function detectDotnet(dir) {
  const projs = fs.readdirSync(dir).filter((f) => /\.(csproj|fsproj|vbproj|sln|slnx)$/.test(f));
  if (!projs.length) return null;
  // Lee todos los .csproj de la solución (hasta 2 niveles) para saber qué hay.
  const all = [];
  (function walk(d, depth) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (IGNORE.has(e.name)) continue;
      if (e.isDirectory() && depth < 2) walk(path.join(d, e.name), depth + 1);
      else if (/\.(cs|fs)proj$/.test(e.name)) all.push(read(d, e.name));
    }
  })(dir, 0);
  const txt = all.join('\n');
  const fw = /Microsoft\.NET\.Sdk\.Web|AspNetCore/.test(txt) ? 'ASP.NET Core' : /Maui/.test(txt) ? '.NET MAUI' : /Blazor|Sdk\.BlazorWebAssembly/.test(txt) ? 'Blazor' : '.NET';
  const tfm = txt.match(/<TargetFrameworks?>([^<]+)/)?.[1] || '';
  return {
    language: /\.fsproj/.test(projs.join()) ? 'F#' : 'C#', framework: fw, version: tfm, area: fw === 'Blazor' ? 'fullstack' : fw === '.NET MAUI' ? 'mobile' : 'backend',
    commands: {
      install: 'dotnet restore', build: 'dotnet build', lint: 'dotnet format --verify-no-changes',
      unit: 'dotnet test --filter "Category!=Integration&Category!=E2E"',
      integration: /Mvc\.Testing|Testcontainers/.test(txt) ? 'dotnet test --filter "Category=Integration"' : '',
      e2e: /Playwright|Selenium/.test(txt) ? 'dotnet test --filter "Category=E2E"' : '',
      unitOne: 'dotnet test --filter "FullyQualifiedName~<nombre>"',
      start: fw === 'ASP.NET Core' ? 'dotnet run --project <Proyecto.Api>' : '',
    },
    tests: firstDir(dir, ['tests', 'test']) || '',
  };
}

function detectJava(dir) {
  const maven = exists(dir, 'pom.xml');
  const gradleFile = ['build.gradle', 'build.gradle.kts'].find((f) => exists(dir, f));
  if (!maven && !gradleFile) return null;
  const txt = maven ? read(dir, 'pom.xml') : read(dir, gradleFile);
  const kotlin = /kotlin/i.test(txt) || gradleFile?.endsWith('.kts');
  const android = /com\.android\.application|com\.android\.library/.test(txt);
  const fw = android ? 'Android' : /spring-boot/.test(txt) ? 'Spring Boot' : /quarkus/.test(txt) ? 'Quarkus' : /micronaut/.test(txt) ? 'Micronaut' : kotlin ? 'Kotlin' : 'Java';
  const g = exists(dir, 'gradlew') ? './gradlew' : 'gradle';
  const m = exists(dir, 'mvnw') ? './mvnw' : 'mvn';
  return {
    language: kotlin ? 'Kotlin' : 'Java', framework: fw, version: '', area: android ? 'mobile' : 'backend',
    commands: maven ? {
      install: `${m} install -DskipTests`, build: `${m} package -DskipTests`, lint: /checkstyle|spotless/.test(txt) ? `${m} checkstyle:check` : '',
      unit: `${m} test`, integration: /failsafe/.test(txt) ? `${m} verify` : `${m} verify -Pintegration`,
      e2e: /selenium|playwright/i.test(txt) ? `${m} verify -Pe2e` : '', unitOne: `${m} test -Dtest=<Clase>#<metodo>`, start: fw === 'Spring Boot' ? `${m} spring-boot:run` : '',
    } : {
      install: `${g} dependencies`, build: `${g} build -x test`, lint: /ktlint|detekt|spotless|checkstyle/.test(txt) ? `${g} check -x test` : '',
      unit: android ? `${g} testDebugUnitTest` : `${g} test`, integration: android ? `${g} connectedAndroidTest` : /integrationTest/.test(txt) ? `${g} integrationTest` : '',
      e2e: '', unitOne: `${g} test --tests "<Clase.metodo>"`, start: fw === 'Spring Boot' ? `${g} bootRun` : '',
    },
    tests: firstDir(dir, ['src/test']) || '',
  };
}

function detectGo(dir) {
  if (!exists(dir, 'go.mod')) return null;
  const txt = read(dir, 'go.mod');
  const fw = /gin-gonic/.test(txt) ? 'Gin' : /labstack\/echo/.test(txt) ? 'Echo' : /gofiber/.test(txt) ? 'Fiber' : /go-chi/.test(txt) ? 'Chi' : 'Go';
  return {
    language: 'Go', framework: fw, version: txt.match(/^go\s+(\S+)/m) ? `(go ${txt.match(/^go\s+(\S+)/m)[1]})` : '', area: 'backend',
    commands: {
      install: 'go mod download', build: 'go build ./...', lint: exists(dir, '.golangci.yml') || exists(dir, '.golangci.yaml') ? 'golangci-lint run' : 'go vet ./...',
      unit: 'go test -short ./...', integration: 'go test -run Integration ./...', e2e: '', unitOne: 'go test ./<paquete> -run <TestNombre>', start: 'go run .',
    },
    tests: '',
  };
}

function detectRuby(dir) {
  if (!exists(dir, 'Gemfile')) return null;
  const txt = read(dir, 'Gemfile');
  const rails = /['"]rails['"]/.test(txt);
  const rspec = /rspec/.test(txt) || exists(dir, 'spec');
  return {
    language: 'Ruby', framework: rails ? 'Rails' : /sinatra/.test(txt) ? 'Sinatra' : 'Ruby', version: '', area: rails ? 'fullstack' : 'backend',
    commands: {
      install: 'bundle install', build: '', lint: /rubocop/.test(txt) ? 'bundle exec rubocop' : '',
      unit: rspec ? 'bundle exec rspec spec/models spec/services' : 'bin/rails test',
      integration: rspec ? 'bundle exec rspec spec/requests' : rails ? 'bin/rails test test/integration' : '',
      e2e: rspec ? (/capybara/.test(txt) ? 'bundle exec rspec spec/system' : '') : rails ? 'bin/rails test:system' : '',
      unitOne: rspec ? 'bundle exec rspec <archivo>:<linea>' : 'bin/rails test <archivo>:<linea>', start: rails ? 'bin/rails server' : '',
    },
    tests: firstDir(dir, ['spec', 'test']) || '',
  };
}

function detectDart(dir) {
  if (!exists(dir, 'pubspec.yaml')) return null;
  const flutter = /flutter:/.test(read(dir, 'pubspec.yaml'));
  const t = flutter ? 'flutter' : 'dart';
  return {
    language: 'Dart', framework: flutter ? 'Flutter' : 'Dart', version: '', area: flutter ? 'mobile' : 'backend',
    commands: {
      install: `${t} pub get`, build: flutter ? 'flutter build apk' : 'dart compile exe bin/main.dart', lint: `${t} analyze`,
      unit: `${t} test`, integration: flutter && exists(dir, 'integration_test') ? 'flutter test integration_test' : '', e2e: '',
      unitOne: `${t} test <archivo> --name "<nombre>"`, start: flutter ? 'flutter run' : 'dart run',
    },
    tests: 'test',
  };
}

function detectRust(dir) {
  if (!exists(dir, 'Cargo.toml')) return null;
  const txt = read(dir, 'Cargo.toml');
  const fw = /axum/.test(txt) ? 'Axum' : /actix-web/.test(txt) ? 'Actix' : /rocket/.test(txt) ? 'Rocket' : /leptos|yew|dioxus/.test(txt) ? 'Rust (WASM)' : 'Rust';
  return {
    language: 'Rust', framework: fw, version: '', area: /leptos|yew|dioxus/.test(txt) ? 'frontend' : 'backend',
    commands: {
      install: 'cargo fetch', build: 'cargo build', lint: 'cargo clippy -- -D warnings',
      unit: 'cargo test --lib', integration: 'cargo test --test "*"', e2e: '', unitOne: 'cargo test <nombre>', start: 'cargo run',
    },
    tests: exists(dir, 'tests') ? 'tests' : '',
  };
}

// Sitios estáticos o plantillas sin manifiesto.
function detectStatic(dir) {
  if (!exists(dir, 'index.html')) return null;
  return { language: 'HTML/CSS/JS', framework: 'estático', version: '', area: 'frontend', commands: { install: '', build: '', lint: '', unit: '', integration: '', e2e: '', unitOne: '', start: '' }, tests: '' };
}

function countFiles(d, re, depth = 0) {
  let n = 0;
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.isDirectory() && depth < 4) n += countFiles(path.join(d, e.name), re, depth + 1);
    else if (re.test(e.name)) n++;
  }
  return n;
}

// Carpeta del frontend JS cuando vive dentro de un backend (Laravel, Rails, Django…).
const EMBEDDED_FRONT = ['resources/js', 'app/javascript', 'app/frontend', 'frontend', 'assets/js', 'static/src', 'src'];

// ---------- Recorrido ----------
const modules = [];
(function walk(dir, depth) {
  let node = detectNode(dir);
  const pj = exists(dir, 'package.json') ? json(dir, 'package.json') : null;
  const js = pj ? { pm: exists(dir, 'pnpm-lock.yaml') ? 'pnpm' : exists(dir, 'yarn.lock') ? 'yarn' : 'npm', deps: { ...pj.dependencies, ...pj.devDependencies } } : null;
  const found = [detectPhp(dir, js), detectPython(dir), detectDotnet(dir), detectJava(dir), detectGo(dir),
    detectRuby(dir), detectDart(dir), detectRust(dir)].filter(Boolean);
  if (node && !node.tooling && found.length) {
    // package.json junto a un backend de otro lenguaje: si lleva un framework de UI es el frontend embebido
    // (en su subcarpeta); si no, solo es tooling (Vite, Tailwind) y se suma al build del backend.
    if (['frontend', 'fullstack'].includes(node.area)) {
      node.area = 'frontend';
      node.sub = EMBEDDED_FRONT.find((d) => exists(dir, d)) || '';
      found.forEach((f) => { if (f.area === 'fullstack') f.area = 'backend'; });
    } else node = { tooling: true };
  }
  if (node && !node.tooling) found.push(node);
  if (!found.length && depth === 0 && !node) { const s = detectStatic(dir); if (s) found.push(s); }
  for (const m of found) {
    const rel = path.relative(root, dir).replace(/\\/g, '/') || '.';
    const { sub, ...rest } = m;
    modules.push({ ...rest, path: sub ? (rel === '.' ? sub : `${rel}/${sub}`) : rel, cwd: rel });
  }
  // Si esta carpeta ya es un proyecto .NET/Java/etc., sus subcarpetas son parte de él (salvo que tengan otro lenguaje).
  if (depth >= MAX_DEPTH) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory() && !IGNORE.has(e.name) && !e.name.startsWith('.')) walk(path.join(dir, e.name), depth + 1);
  }
})(root, 0);

// Quita duplicados: un subproyecto del mismo lenguaje dentro de otro (p. ej. los .csproj de una solución,
// o los módulos de Maven) se considera parte del padre.
const kept = modules.filter((m) => !modules.some((p) => p !== m && p.language === m.language
  && (p.cwd === '.' ? m.cwd !== '.' : m.cwd.startsWith(p.cwd + '/'))));

// Nombres de área únicos: backend, frontend… y si hay dos del mismo tipo, backend-api, backend-worker…
const areas = {};
for (const m of kept) {
  let name = m.area;
  if (kept.filter((k) => k.area === m.area).length > 1) name = `${m.area}-${path.basename(m.path === '.' ? root : m.path)}`;
  const { area, path: p, cwd, ...rest } = m;
  areas[name] = { kind: area, path: p, cwd, ...rest, tests: m.tests ? (cwd === '.' ? m.tests : `${cwd}/${m.tests}`) : '' };
}
const kinds = new Set(Object.values(areas).map((a) => a.kind));
const type = kinds.has('fullstack') || (kinds.has('frontend') && kinds.has('backend')) ? 'fullstack'
  : kinds.size === 1 ? [...kinds][0] : kinds.size ? [...kinds].join('+') : 'desconocido';
const stack = { type, detected: new Date().toISOString().slice(0, 10), areas };

// ---------- Salida ----------
if (args.write) {
  const r = findRoot(root);
  if (!r) die('no hay .jelt-sl/config.json: ejecuta primero jelt.mjs init');
  const cfg = loadConfig(r);
  // Conserva lo que el usuario haya ajustado a mano (comandos o rutas) en áreas que siguen existiendo.
  for (const [name, a] of Object.entries(cfg.stack?.areas || {})) {
    if (areas[name] && a.manual) areas[name] = a;
  }
  cfg.stack = stack;
  saveConfig(r, cfg);
}

if (args.json) { console.log(JSON.stringify(stack, null, 2)); process.exit(0); }

if (args['claude-md']) {
  const out = ['## Stack', `Project type: **${type}**`, ''];
  out.push('| Area | Folder | Language | Framework |', '|---|---|---|---|');
  for (const [n, a] of Object.entries(areas)) out.push(`| ${n} | \`${a.path}\` | ${a.language} | ${a.framework}${a.version ? ' ' + a.version : ''} |`);
  out.push('', '## Commands', 'Run them from the directory shown for each area. **Unit = Dev · Integration and E2E = QA.**', '');
  for (const [n, a] of Object.entries(areas)) {
    out.push(`### ${n} (run in \`${a.cwd}\`)`, '| Action | Command |', '|---|---|');
    const label = { install: 'Install', build: 'Build', lint: 'Lint', unit: 'Unit tests (Dev)', unitOne: 'Single unit test',
      integration: 'Integration tests (QA)', e2e: 'E2E tests (QA)', start: 'Run' };
    for (const [k, l] of Object.entries(label)) out.push(`| ${l} | ${a.commands[k] ? '`' + a.commands[k] + '`' : 'TODO'} |`);
    out.push('');
  }
  out.push('## Repository map', '| Area | Folders | Tests in |', '|---|---|---|');
  for (const [n, a] of Object.entries(areas)) out.push(`| ${n} | \`${a.path}\` | ${a.tests ? '`' + a.tests + '`' : 'TODO'} |`);
  console.log(out.join('\n'));
  process.exit(0);
}

console.log(`Tipo de proyecto: ${type}`);
if (!Object.keys(areas).length) console.log('No se reconoció ningún stack. Rellena CLAUDE.md a mano.');
for (const [n, a] of Object.entries(areas)) {
  console.log(`\n[${n}] ${a.path} — ${a.language} · ${a.framework}${a.version ? ' ' + a.version : ''}`);
  for (const [k, v] of Object.entries(a.commands)) if (v) console.log(`  ${k.padEnd(12)} ${v}`);
  const missing = ['unit', 'integration', 'e2e'].filter((k) => !a.commands[k]);
  if (missing.length) console.log(`  ⚠ sin detectar: ${missing.join(', ')} (ver references/stacks.md)`);
}
if (args.write) console.log('\n✔ Guardado en .jelt-sl/config.json → stack');
