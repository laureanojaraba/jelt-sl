// Shared jelt-sl utilities: config, front matter, artifacts and IDs.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CONFIG_DIR = '.jelt-sl';

// IDs with the PREFIX-NNN format (EP-001, HU-012...).
export const TYPES = {
  epic: { prefix: 'EP', dir: 'epics' },
  story: { prefix: 'HU', dir: 'stories' },
  cr: { prefix: 'CR', dir: 'changes' },
  bug: { prefix: 'BUG', dir: 'bugs' },
  plan: { prefix: 'PLAN', dir: 'plans' },
  testspec: { prefix: 'QA', dir: 'test-specs' },
  review: { prefix: 'REV', dir: 'reviews' },
  task: { prefix: 'TASK', dir: 'tasks' },
};

// Folder names used by projects created before 1.0. A config without "dirs" is one of those projects,
// so it keeps these names and nothing has to be moved.
export const LEGACY_DIRS = {
  epic: 'epicas', story: 'historias', cr: 'cambios', bug: 'bugs', plan: 'planes', testspec: 'pruebas', review: 'revisiones', task: 'tareas',
};

// Folder of a type in this project.
export function dirOf(cfg, type) {
  return cfg.dirs?.[type] || TYPES[type].dir;
}

const ID_RE = /^([A-Z]+)-(\d+)/;

export const DEFAULT_CONFIG = {
  name: '',
  language: 'en',
  docsDir: 'jelt',
  profile: 'standard', // standard | lite
  // Branch stories start from and merge back into (e.g. develop in a develop → staging → main flow).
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
      new: 'jelt-new',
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
  if (!root) die('.jelt-sl/config.json not found. Run first: node <skill>/scripts/jelt.mjs init');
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
  const cfg = deepMerge(DEFAULT_CONFIG, raw);
  if (!raw.dirs) cfg.dirs = { ...LEGACY_DIRS }; // project created before 1.0
  return cfg;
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

// Loads .jelt-sl/.env (KEY=VALUE) without overriding variables that are already set.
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
  // formatValue writes values with special characters using JSON.stringify: read them back the same way.
  if (v.startsWith('"') && v.endsWith('"')) {
    try { return JSON.parse(v); } catch { /* not JSON: just strip the quotes */ }
  }
  // Only strip quotes that wrap the WHOLE value (not the closing one of 'Login: "fast"').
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
    const dir = docsPath(root, cfg, dirOf(cfg, type));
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
      // --key=value allows "=" inside the value (e.g. --jql="project = ABC").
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
