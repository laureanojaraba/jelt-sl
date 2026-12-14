// Utilidades compartidas de jelt-sl: config, frontmatter, artefactos e IDs.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CONFIG_DIR = '.jelt-sl';

// IDs con formato PREFIJO-NNN (EP-001, HU-012...).
export const TYPES = {
  epic: { prefix: 'EP', dir: 'epicas' },
  story: { prefix: 'HU', dir: 'historias' },
  cr: { prefix: 'CR', dir: 'cambios' },
  bug: { prefix: 'BUG', dir: 'bugs' },
  plan: { prefix: 'PLAN', dir: 'planes' },
  testspec: { prefix: 'QA', dir: 'pruebas' },
  review: { prefix: 'REV', dir: 'revisiones' },
};

const ID_RE = /^([A-Z]+)-(\d+)/;

export const DEFAULT_CONFIG = {
  name: '',
  language: 'es',
  docsDir: 'jelt',
  profile: 'standard', // standard | lite
  // Rama desde la que salen y a la que vuelven las historias (p. ej. develop en un flujo develop → staging → main).
  git: { integrationBranch: 'main', branches: {} },
  requireBaApproval: true,
  jira: {
    enabled: false,
    baseUrl: '',
    projectKey: '',
    issueTypes: { epic: 'Epic', story: 'Story', bug: 'Bug', cr: 'Task' },
    labels: {
      managed: 'jelt-sl',
      review: 'ba-review',
      approved: 'ba-approved',
      changes: 'ba-changes',
      rework: 'in-rework',
      cr: 'change-request',
      qa: 'qa-review',
      qaRejected: 'qa-rejected',
    },
    statuses: { todo: 'To Do', inProgress: 'In Progress', done: 'Done' },
  },
};

export function die(msg, code = 1) {
  console.error(`jelt-sl: ${msg}`);
  process.exit(code);
}

export function findRoot(start = process.cwd()) {
  let dir = path.resolve(start);
  while (true) {
    if (fs.existsSync(path.join(dir, CONFIG_DIR, 'config.json'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

export function requireRoot() {
  const root = findRoot();
  if (!root) die('no se encontró .jelt-sl/config.json. Ejecuta primero: node <skill>/scripts/jelt.mjs init');
  return root;
}

function deepMerge(base, over) {
  const out = { ...base };
  for (const [k, v] of Object.entries(over || {})) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) ? deepMerge(base[k] || {}, v) : v;
  }
  return out;
}

export function loadConfig(root) {
  const raw = JSON.parse(readText(path.join(root, CONFIG_DIR, 'config.json')));
  return deepMerge(DEFAULT_CONFIG, raw);
}

export function saveConfig(root, cfg) {
  fs.writeFileSync(path.join(root, CONFIG_DIR, 'config.json'), JSON.stringify(cfg, null, 2) + '\n');
}

export function loadState(root) {
  const f = path.join(root, CONFIG_DIR, 'state.json');
  return fs.existsSync(f) ? JSON.parse(readText(f)) : {};
}

export function saveState(root, state) {
  fs.writeFileSync(path.join(root, CONFIG_DIR, 'state.json'), JSON.stringify(state, null, 2) + '\n');
}

// Carga .jelt-sl/.env (KEY=VALUE) sin pisar variables ya definidas.
export function loadEnv(root) {
  const f = path.join(root, CONFIG_DIR, '.env');
  if (!fs.existsSync(f)) return;
  for (const line of readText(f).split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

export function readText(file) {
  return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
}

export function parseValue(v) {
  v = v.trim();
  if (v === '') return '';
  if (v.startsWith('[') && v.endsWith(']')) {
    return v.slice(1, -1).split(',').map((s) => parseValue(s)).filter((s) => s !== '');
  }
  // formatValue escribe con JSON.stringify los valores con caracteres especiales: se leen igual.
  if (v.startsWith('"') && v.endsWith('"')) {
    try { return JSON.parse(v); } catch { /* no era JSON: se quitan las comillas sin más */ }
  }
  // Solo se quitan comillas que envuelven TODO el valor (no la final de 'Login: "rápido"').
  const m = v.match(/^(["'])(.*)\1$/);
  return m ? m[2] : v;
}

export function formatValue(v) {
  if (Array.isArray(v)) return `[${v.join(', ')}]`;
  const s = String(v ?? '');
  return /[:#\[\]]/.test(s) ? JSON.stringify(s) : s;
}

export function parseFrontmatter(text) {
  if (!text.startsWith('---\n')) return { data: {}, body: text };
  const end = text.indexOf('\n---', 4);
  if (end === -1) return { data: {}, body: text };
  const data = {};
  for (const line of text.slice(4, end).split('\n')) {
    const m = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (m) data[m[1]] = parseValue(m[2]);
  }
  return { data, body: text.slice(end + 4).replace(/^\n/, '') };
}

export function stringifyFrontmatter(data, body) {
  const lines = Object.entries(data).map(([k, v]) => `${k}: ${formatValue(v)}`);
  return `---\n${lines.join('\n')}\n---\n${body}`;
}

export function docsPath(root, cfg, ...parts) {
  return path.join(root, cfg.docsDir, ...parts);
}

export function listArtifacts(root, cfg, onlyType) {
  const out = [];
  for (const [type, def] of Object.entries(TYPES)) {
    if (onlyType && type !== onlyType) continue;
    const dir = docsPath(root, cfg, def.dir);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.md')).sort()) {
      const file = path.join(dir, f);
      const { data, body } = parseFrontmatter(readText(file));
      out.push({ type, id: data.id || f.match(ID_RE)?.[0] || f, file, data, body });
    }
  }
  return out;
}

export function findArtifact(root, cfg, idOrKey) {
  const needle = idOrKey.toUpperCase();
  return listArtifacts(root, cfg).find(
    (a) => a.id.toUpperCase() === needle || String(a.data.jira || '').toUpperCase() === needle,
  );
}

export function writeArtifact(a) {
  fs.writeFileSync(a.file, stringifyFrontmatter(a.data, a.body));
}

export function typeFromId(id) {
  const prefix = id.toUpperCase().match(ID_RE)?.[1];
  return Object.entries(TYPES).find(([, d]) => d.prefix === prefix)?.[0];
}

export function nextId(root, cfg, type) {
  const def = TYPES[type];
  let max = 0;
  for (const a of listArtifacts(root, cfg, type)) {
    const n = parseInt(a.id.match(ID_RE)?.[2] || '0', 10);
    if (n > max) max = n;
  }
  return `${def.prefix}-${String(max + 1).padStart(3, '0')}`;
}

export function slugify(s) {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50);
}

export function hash(...parts) {
  return crypto.createHash('sha1').update(parts.join('\u0000')).digest('hex').slice(0, 12);
}

export function today() {
  return new Date().toISOString().slice(0, 10);
}

export function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      // --clave=valor admite "=" dentro del valor (p. ej. --jql="project = ABC").
      const eq = a.indexOf('=');
      const k = eq === -1 ? a.slice(2) : a.slice(2, eq);
      const v = eq === -1 ? undefined : a.slice(eq + 1);
      if (v !== undefined) args[k] = v;
      else if (argv[i + 1] && !argv[i + 1].startsWith('--')) args[k] = argv[++i];
      else args[k] = true;
    } else args._.push(a);
  }
  return args;
}
