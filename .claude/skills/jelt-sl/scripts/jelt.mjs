#!/usr/bin/env node
// CLI de artefactos jelt-sl: init | status | new | set | hint
import fs from 'node:fs';
import path from 'node:path';
import {
  SKILL_DIR, CONFIG_DIR, TYPES, DEFAULT_CONFIG, die, findRoot, requireRoot, loadConfig, saveConfig,
  listArtifacts, findArtifact, writeArtifact, nextId, slugify, today, parseArgs, docsPath, readText, formatValue, parseValue,
} from './lib.mjs';

const USAGE = `Uso: node jelt.mjs <comando>
  init [--name <proyecto>] [--docs <dir>] [--lang es] [--profile standard|lite]
  status [--json]
  new <epic|story|cr|bug|plan|testspec|review|prd|trd|personas> "<título>" [--epic EP-001] [--story HU-001]
  set <ID> clave=valor [clave=valor...]
  hint [--role ba|dev|qa] [--area <área>] [--json]`;

const args = parseArgs(process.argv.slice(2));
const cmd = args._[0];

const commands = { init, status, new: create, set, hint };
if (!commands[cmd]) die(USAGE);
commands[cmd]();

function init() {
  const root = process.cwd();
  if (findRoot(root) === root) die('este directorio ya está inicializado.');
  const cfg = structuredClone(DEFAULT_CONFIG);
  cfg.name = args.name || path.basename(root);
  if (args.docs) cfg.docsDir = args.docs;
  if (args.lang) cfg.language = args.lang;
  if (args.profile) cfg.profile = args.profile;

  fs.mkdirSync(path.join(root, CONFIG_DIR), { recursive: true });
  saveConfig(root, cfg);
  fs.writeFileSync(
    path.join(root, CONFIG_DIR, '.env.example'),
    'JIRA_BASE_URL=https://tu-sitio.atlassian.net\nJIRA_EMAIL=tu-correo@ejemplo.com\nJIRA_API_TOKEN=\n',
  );
  for (const def of Object.values(TYPES)) fs.mkdirSync(docsPath(root, cfg, def.dir), { recursive: true });

  const gi = path.join(root, '.gitignore');
  const existing = fs.existsSync(gi) ? readText(gi) : '';
  const add = [`${CONFIG_DIR}/.env`, `${CONFIG_DIR}/state.json`].filter((l) => !existing.includes(l));
  if (add.length) fs.appendFileSync(gi, (existing && !existing.endsWith('\n') ? '\n' : '') + add.join('\n') + '\n');

  console.log(`Inicializado jelt-sl en ${root}\n  config: ${CONFIG_DIR}/config.json\n  docs:   ${cfg.docsDir}/`);
}

function collect() {
  const root = requireRoot();
  const cfg = loadConfig(root);
  const arts = listArtifacts(root, cfg);
  const has = (f) => fs.existsSync(docsPath(root, cfg, f));
  return { root, cfg, arts, docs: { prd: has('prd.md'), trd: has('trd.md'), personas: has('personas.md') } };
}

function status() {
  const { cfg, arts, docs } = collect();
  if (args.json) {
    console.log(JSON.stringify({ config: cfg, docs, artifacts: arts.map(({ body, ...a }) => a) }, null, 2));
    return;
  }
  console.log(`# ${cfg.name} — jelt-sl (${cfg.profile}) · Jira: ${cfg.jira.enabled ? cfg.jira.projectKey : 'desactivado'}`);
  console.log(`PRD: ${docs.prd ? '✔' : '✘'}  TRD: ${docs.trd ? '✔' : '✘'}  Personas: ${docs.personas ? '✔' : '✘'}\n`);
  for (const type of Object.keys(TYPES)) {
    const list = arts.filter((a) => a.type === type);
    if (!list.length) continue;
    const counts = {};
    for (const a of list) counts[a.data.status || '?'] = (counts[a.data.status || '?'] || 0) + 1;
    console.log(`## ${type} (${list.length}): ${Object.entries(counts).map(([s, n]) => `${s}=${n}`).join(' ')}`);
    for (const a of list) {
      const extra = [a.data.epic, a.data.story, a.data.jira].filter(Boolean).join(' ');
      console.log(`  ${a.id}  [${a.data.status || '?'}]  ${a.data.title || ''}${extra ? '  · ' + extra : ''}`);
    }
  }
}

function create() {
  const root = requireRoot();
  const cfg = loadConfig(root);
  const type = args._[1];
  const title = args._[2];
  if (!type || !title) die(USAGE);

  // Documentos únicos del proyecto
  if (['prd', 'trd', 'personas'].includes(type)) {
    const file = docsPath(root, cfg, `${type}.md`);
    if (fs.existsSync(file)) die(`${path.relative(root, file)} ya existe; edítalo directamente.`);
    fs.writeFileSync(file, render(type, { title, id: type.toUpperCase() }));
    console.log(path.relative(root, file));
    return;
  }

  if (!TYPES[type]) die(`tipo desconocido: ${type}`);
  if (type === 'story' && !args.epic) die('una historia necesita --epic EP-001');
  const refs = {};
  for (const key of ['epic', 'story']) {
    if (!args[key]) continue;
    const ref = findArtifact(root, cfg, args[key]);
    if (!ref) die(`no existe el artefacto ${args[key]}`);
    refs[key] = ref.id;
  }
  const id = nextId(root, cfg, type);
  const file = docsPath(root, cfg, TYPES[type].dir, `${id}-${slugify(title)}.md`);
  fs.writeFileSync(file, render(type, { id, title, epic: refs.epic || '', story: refs.story || '' }));
  console.log(`${id} ${path.relative(root, file)}`);
}

function render(type, vars) {
  const tpl = path.join(SKILL_DIR, 'assets', 'templates', `${type}.md`);
  if (!fs.existsSync(tpl)) die(`falta la plantilla ${tpl}`);
  const all = { ...vars, date: today() };
  const text = readText(tpl);
  // En el frontmatter los valores se escriben con formatValue (comillas si hace falta) para que se relean igual;
  // en el cuerpo, tal cual.
  const end = text.startsWith('---\n') ? text.indexOf('\n---', 4) : -1;
  const fill = (s, fmt) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => (fmt && all[k] ? formatValue(all[k]) : all[k] ?? ''));
  return end === -1 ? fill(text, false) : fill(text.slice(0, end), true) + fill(text.slice(end), false);
}

function set() {
  const root = requireRoot();
  const cfg = loadConfig(root);
  const [, id, ...pairs] = args._;
  if (!id || !pairs.length) die(USAGE);
  const a = findArtifact(root, cfg, id);
  if (!a) die(`no existe ${id}`);
  for (const p of pairs) {
    const i = p.indexOf('=');
    if (i < 1) die(`par inválido: ${p}`);
    const v = p.slice(i + 1);
    // Listas: areas=[backend, frontend]
    a.data[p.slice(0, i)] = v.startsWith('[') ? parseValue(v) : v;
  }
  a.data.updated = today();
  writeArtifact(a);
  console.log(`${a.id} actualizado: ${pairs.join(' ')}`);
}

// Sugiere el siguiente paso según el estado del proyecto (o la bandeja de un rol con --role).
function hint() {
  if (args.role) return inbox(String(args.role).toLowerCase());
  const { cfg, arts, docs } = collect();
  const of = (type, ...st) => arts.filter((a) => a.type === type && (!st.length || st.includes(a.data.status)));
  const ids = (l) => l.map((a) => a.id).join(', ');
  const jira = cfg.jira.enabled;
  const gate = jira && cfg.requireBaApproval;

  const steps = [];
  if (!docs.prd) steps.push('prd — crear el PRD (entrevista)');
  else if (cfg.profile !== 'lite' && !docs.trd) steps.push('trd — especificación técnica');
  else if (!of('epic').length) steps.push('epic — descomponer el PRD en épicas');
  else {
    const noStories = of('epic').filter((e) => !arts.some((a) => a.type === 'story' && a.data.epic === e.id));
    if (noStories.length) steps.push(`story --epic ${noStories[0].id} — escribir historias (${ids(noStories)} sin historias)`);
    if (jira) {
      const drafts = [...of('epic', 'draft'), ...of('story', 'draft')];
      if (drafts.length) steps.push(`ba-review — enviar a revisión del BA: ${ids(drafts)}`);
      if (of('story', 'ba-review').length || of('epic', 'ba-review').length) steps.push('ba-sync — traer aprobaciones y devoluciones del BA desde Jira');
    }
    const rejected = of('story', 'qa-rejected');
    if (rejected.length) steps.push(`fix — rechazadas por QA: ${ids(rejected)} (/dev fix)`);
    const changes = of('story', 'changes-requested');
    if (changes.length) steps.push(`refine — aplicar CRs a historias devueltas: ${ids(changes)}`);
    const crs = of('cr', 'proposed', 'accepted');
    if (crs.length) steps.push(`refine — procesar change requests: ${ids(crs)}`);
    const bugs = of('bug', 'open');
    if (bugs.length) steps.push(`bug triage — ${ids(bugs)}`);
    const ready = gate ? of('story', 'approved') : of('story', 'approved', 'draft');
    if (ready.length) steps.push(`plan — planificar ${ready[0].id} (${ready.length} lista(s))`);
    const building = of('story', 'planned', 'in-progress');
    if (building.length) steps.push(`implement — ${building[0].id}`);
    const verifying = of('story', 'verifying');
    if (verifying.length) steps.push(`verify — ${ids(verifying)}`);
    const reviewable = of('epic').filter((e) => {
      const st = arts.filter((a) => a.type === 'story' && a.data.epic === e.id);
      return st.length && st.every((s) => ['done', 'cancelled'].includes(s.data.status)) && e.data.status !== 'done';
    });
    if (reviewable.length) steps.push(`review — revisar épica ${reviewable[0].id}`);
  }
  if (!steps.length) steps.push('Todo al día. Siguiente: nueva épica, CR o bug.');
  console.log(`Siguiente paso sugerido: ${steps[0]}`);
  if (steps.length > 1) console.log('También pendiente:\n' + steps.slice(1).map((s) => `  - ${s}`).join('\n'));
}

// Bandeja de un rol: qué tiene pendiente cada uno y con qué comando lo atiende.
// Cada rol solo ve los estados que le toca mover (ver "Roles" en SKILL.md).
function inbox(role) {
  const { cfg, arts, docs } = collect();
  if (!['ba', 'dev', 'qa'].includes(role)) die('rol desconocido: usa --role ba|dev|qa');
  // --area: un developer de frontend (o backend…) solo ve lo que toca su área. Lo que aún no tiene áreas
  // asignadas (se asignan en el plan) lo ven todos.
  const area = args.area ? String(args.area).toLowerCase() : '';
  const areasOf = (a) => (Array.isArray(a.data.areas) ? a.data.areas : a.data.areas ? [a.data.areas] : []).map((x) => String(x).toLowerCase());
  const inArea = (a) => !area || !areasOf(a).length || areasOf(a).some((x) => x === area || x.startsWith(area + '-'));
  const of = (type, ...st) => arts.filter((a) => a.type === type && (!st.length || st.includes(a.data.status)) && (role === 'ba' || type === 'epic' || inArea(a)));
  const gate = cfg.jira.enabled && cfg.requireBaApproval;
  const items = []; // { cmd, ids, why }
  const add = (cmd, list, why) => { if (list.length) items.push({ cmd, ids: list.map((a) => a.id), why }); };

  if (role === 'ba') {
    if (!docs.prd) items.push({ cmd: '/ba new <idea del cliente>', ids: [], why: 'no hay PRD: empieza por aquí' });
    const noStories = of('epic').filter((e) => !['done', 'cancelled'].includes(e.data.status)
      && !arts.some((a) => a.type === 'story' && a.data.epic === e.id));
    add('/ba stories <EP>', noStories, 'épicas sin historias');
    add('/ba stories <EP> (refinar AC)', of('story', 'draft'), 'historias en borrador: completar AC y enviar a revisión');
    add('/ba change <ID>', of('story', 'changes-requested'), 'historias devueltas: aplicar el CR');
    add('/ba change', of('cr', 'proposed', 'accepted'), 'change requests por decidir o aplicar');
    if (cfg.jira.enabled) {
      add('(Jira) aprobar con /aprobar · o /ba approve <ID> --local', [...of('epic', 'ba-review'), ...of('story', 'ba-review'), ...of('cr', 'ba-review')], 'pendientes de tu aprobación en Jira');
      add('/ba sync', arts.filter((a) => a.data.approval === 'local'), 'aprobadas en local, pendientes de subir a Jira');
    } else {
      add('/ba approve <ID>', [...of('story', 'ba-review'), ...of('cr', 'ba-review')], 'pendientes de tu aprobación');
    }
  }

  if (role === 'dev') {
    add('/dev fix <ID>', of('story', 'qa-rejected'), 'rechazadas por QA (prioridad)');
    add('/dev fix <BUG>', of('bug', 'open', 'triaged', 'in-progress'), 'bugs por corregir');
    // En curso: se indica qué áreas faltan por construir (built = áreas terminadas).
    const pending = (a) => areasOf(a).filter((x) => !(Array.isArray(a.data.built) ? a.data.built : []).map(String).includes(x));
    const mine = (a) => !areasOf(a).length || (area ? pending(a).some((x) => x === area || x.startsWith(area + '-')) : pending(a).length > 0);
    const building = of('story', 'planned', 'in-progress').filter(mine);
    if (building.length) items.push({
      cmd: area ? `/dev build <ID> ${area}` : '/dev build <ID> [área]',
      ids: building.map((a) => (pending(a).length ? `${a.id} (falta: ${pending(a).join(', ')})` : a.id)),
      why: 'historias planificadas o en curso',
    });
    const ready = of('story', 'in-progress').filter((a) => areasOf(a).length && !pending(a).length);
    add('/dev deliver <ID>', ready, 'todas sus áreas construidas: entregar a QA');
    add('/dev plan <ID>', gate ? of('story', 'approved') : of('story', 'approved', 'draft'), 'historias aprobadas sin plan');
  }

  if (role === 'qa') {
    add('/qa test <ID>', of('story', 'verifying'), 'entregadas por Dev: probar integración/E2E');
    add('/qa test <BUG>', of('bug', 'fixed'), 'bugs corregidos: confirmar');
    const needSpec = of('epic').filter((e) => !['done', 'cancelled'].includes(e.data.status)
      && arts.some((a) => a.type === 'story' && a.data.epic === e.id && !['draft', 'ba-review', 'changes-requested', 'done', 'cancelled'].includes(a.data.status))
      && !arts.some((a) => a.type === 'testspec' && a.data.epic === e.id));
    add('/qa plan <EP>', needSpec, 'épicas con historias aprobadas y sin plan de pruebas');
  }

  if (args.json) return console.log(JSON.stringify({ role, items }, null, 2));
  const title = { ba: 'Business Analyst / Product Owner', dev: 'Developer', qa: 'Quality Assurance' }[role];
  console.log(`# Bandeja ${role.toUpperCase()} — ${title} · ${cfg.name}${area ? ` · área: ${area}` : ''}`);
  if (!items.length) return console.log('Nada pendiente para este rol.');
  for (const it of items) console.log(`- ${it.why}${it.ids.length ? `: ${it.ids.join(', ')}` : ''}\n    → ${it.cmd}`);
}
