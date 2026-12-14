#!/usr/bin/env node
// jelt-sl artifact CLI: init | status | new | set | hint
import fs from 'node:fs';
import path from 'node:path';
import {
  SKILL_DIR, CONFIG_DIR, TYPES, DEFAULT_CONFIG, dirOf, die, findRoot, requireRoot, loadConfig, saveConfig,
  listArtifacts, findArtifact, writeArtifact, nextId, slugify, today, parseArgs, docsPath, readText, formatValue, parseValue,
} from './lib.mjs';

const USAGE = `Usage: node jelt.mjs <command>
  init [--name <project>] [--docs <dir>] [--lang en] [--profile standard|lite]
  status [--json]
  new <epic|story|cr|bug|task|plan|testspec|review|prd|trd|personas> "<title>" [--epic EP-001] [--story HU-001]
  set <ID> key=value [key=value...]
  hint [--role ba|dev|qa] [--area <area>] [--json]`;

const args = parseArgs(process.argv.slice(2));
const cmd = args._[0];

const commands = { init, status, new: create, set, hint };
if (!commands[cmd]) die(USAGE);
commands[cmd]();

function init() {
  const root = process.cwd();
  if (findRoot(root) === root) die('this directory is already initialized.');
  const cfg = structuredClone(DEFAULT_CONFIG);
  cfg.name = args.name || path.basename(root);
  if (args.docs) cfg.docsDir = args.docs;
  if (args.lang) cfg.language = args.lang;
  if (args.profile) cfg.profile = args.profile;
  cfg.dirs = Object.fromEntries(Object.entries(TYPES).map(([t, d]) => [t, d.dir]));

  fs.mkdirSync(path.join(root, CONFIG_DIR), { recursive: true });
  saveConfig(root, cfg);
  fs.writeFileSync(
    path.join(root, CONFIG_DIR, '.env.example'),
    'JIRA_BASE_URL=https://your-site.atlassian.net\nJIRA_EMAIL=you@example.com\nJIRA_API_TOKEN=\n',
  );
  for (const type of Object.keys(TYPES)) fs.mkdirSync(docsPath(root, cfg, dirOf(cfg, type)), { recursive: true });

  const gi = path.join(root, '.gitignore');
  const existing = fs.existsSync(gi) ? readText(gi) : '';
  const add = [`${CONFIG_DIR}/.env`, `${CONFIG_DIR}/state.json`].filter((l) => !existing.includes(l));
  if (add.length) fs.appendFileSync(gi, (existing && !existing.endsWith('\n') ? '\n' : '') + add.join('\n') + '\n');

  console.log(`jelt-sl initialized in ${root}\n  config: ${CONFIG_DIR}/config.json\n  docs:   ${cfg.docsDir}/`);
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
  console.log(`# ${cfg.name} — jelt-sl (${cfg.profile}) · Jira: ${cfg.jira.enabled ? cfg.jira.projectKey : 'disabled'}`);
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

  // One-per-project documents
  if (['prd', 'trd', 'personas'].includes(type)) {
    const file = docsPath(root, cfg, `${type}.md`);
    if (fs.existsSync(file)) die(`${path.relative(root, file)} already exists; edit it directly.`);
    fs.writeFileSync(file, render(type, { title, id: type.toUpperCase() }));
    console.log(path.relative(root, file));
    return;
  }

  if (!TYPES[type]) die(`unknown type: ${type}`);
  if (type === 'story' && !args.epic) die('a story needs --epic EP-001');
  const refs = {};
  for (const key of ['epic', 'story']) {
    if (!args[key]) continue;
    const ref = findArtifact(root, cfg, args[key]);
    if (!ref) die(`artifact ${args[key]} does not exist`);
    refs[key] = ref.id;
  }
  const id = nextId(root, cfg, type);
  const file = docsPath(root, cfg, dirOf(cfg, type), `${id}-${slugify(title)}.md`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, render(type, { id, title, epic: refs.epic || '', story: refs.story || '' }));
  console.log(`${id} ${path.relative(root, file)}`);
}

function render(type, vars) {
  const tpl = path.join(SKILL_DIR, 'assets', 'templates', `${type}.md`);
  if (!fs.existsSync(tpl)) die(`missing template ${tpl}`);
  const all = { ...vars, date: today() };
  const text = readText(tpl);
  // In the front matter, values are written with formatValue (quoted when needed) so they read back the same;
  // in the body, as is.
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
  if (!a) die(`${id} does not exist`);
  for (const p of pairs) {
    const i = p.indexOf('=');
    if (i < 1) die(`invalid pair: ${p}`);
    const v = p.slice(i + 1);
    // Lists: areas=[backend, frontend]
    a.data[p.slice(0, i)] = v.startsWith('[') ? parseValue(v) : v;
  }
  a.data.updated = today();
  writeArtifact(a);
  console.log(`${a.id} updated: ${pairs.join(' ')}`);
}

// Suggests the next step from the project status (or a role's inbox with --role).
function hint() {
  if (args.role) return inbox(String(args.role).toLowerCase());
  const { cfg, arts, docs } = collect();
  const of = (type, ...st) => arts.filter((a) => a.type === type && (!st.length || st.includes(a.data.status)));
  const ids = (l) => l.map((a) => a.id).join(', ');
  const jira = cfg.jira.enabled;
  const gate = jira && cfg.requireBaApproval;

  const steps = [];
  if (!docs.prd) steps.push('prd — create the PRD (interview)');
  else if (cfg.profile !== 'lite' && !docs.trd) steps.push('trd — technical specification');
  else if (!of('epic').length) steps.push('epic — break the PRD down into epics');
  else {
    const noStories = of('epic').filter((e) => !arts.some((a) => a.type === 'story' && a.data.epic === e.id));
    if (noStories.length) steps.push(`story --epic ${noStories[0].id} — write stories (${ids(noStories)} have no stories)`);
    if (jira) {
      const drafts = [...of('epic', 'draft'), ...of('story', 'draft')];
      if (drafts.length) steps.push(`ba-review — send to BA review: ${ids(drafts)}`);
      if (of('story', 'ba-review').length || of('epic', 'ba-review').length) steps.push('sync — /sync: bring in BA approvals and send-backs from Jira');
    }
    const rejected = of('story', 'qa-rejected');
    if (rejected.length) steps.push(`fix — rejected by QA: ${ids(rejected)} (/dev fix)`);
    const changes = of('story', 'changes-requested');
    if (changes.length) steps.push(`refine — apply CRs to stories sent back: ${ids(changes)}`);
    const crs = of('cr', 'proposed', 'accepted');
    if (crs.length) steps.push(`refine — process change requests: ${ids(crs)}`);
    const bugs = of('bug', 'open');
    if (bugs.length) steps.push(`bug triage — ${ids(bugs)}`);
    const ready = gate ? of('story', 'approved') : of('story', 'approved', 'draft');
    if (ready.length) steps.push(`plan — plan ${ready[0].id} (${ready.length} ready)`);
    const building = of('story', 'planned', 'in-progress');
    if (building.length) steps.push(`implement — ${building[0].id}`);
    const verifying = of('story', 'verifying');
    if (verifying.length) steps.push(`verify — ${ids(verifying)}`);
    const reviewable = of('epic').filter((e) => {
      const st = arts.filter((a) => a.type === 'story' && a.data.epic === e.id);
      return st.length && st.every((s) => ['done', 'cancelled'].includes(s.data.status)) && e.data.status !== 'done';
    });
    if (reviewable.length) steps.push(`review — review epic ${reviewable[0].id}`);
  }
  if (!steps.length) steps.push('All up to date. Next: a new epic, CR or bug.');
  console.log(`Suggested next step: ${steps[0]}`);
  if (steps.length > 1) console.log('Also pending:\n' + steps.slice(1).map((s) => `  - ${s}`).join('\n'));
}

// A role's inbox: what each role has pending and which command handles it.
// Each role only sees the statuses it moves (see "Roles" in SKILL.md).
function inbox(role) {
  const { cfg, arts, docs } = collect();
  if (!['ba', 'dev', 'qa'].includes(role)) die('unknown role: use --role ba|dev|qa');
  // --area: a frontend (or backend…) developer only sees what touches their area. Items without areas yet
  // (they're assigned in the plan) are visible to everyone.
  const area = args.area ? String(args.area).toLowerCase() : '';
  const areasOf = (a) => (Array.isArray(a.data.areas) ? a.data.areas : a.data.areas ? [a.data.areas] : []).map((x) => String(x).toLowerCase());
  const inArea = (a) => !area || !areasOf(a).length || areasOf(a).some((x) => x === area || x.startsWith(area + '-'));
  const of = (type, ...st) => arts.filter((a) => a.type === type && (!st.length || st.includes(a.data.status)) && (role === 'ba' || type === 'epic' || inArea(a)));
  const gate = cfg.jira.enabled && cfg.requireBaApproval;
  const items = []; // { cmd, ids, why }
  const add = (cmd, list, why) => { if (list.length) items.push({ cmd, ids: list.map((a) => a.id), why }); };

  if (role === 'ba') {
    if (!docs.prd) items.push({ cmd: '/ba new <customer idea>', ids: [], why: 'no PRD yet: start here' });
    const noStories = of('epic').filter((e) => !['done', 'cancelled'].includes(e.data.status)
      && !arts.some((a) => a.type === 'story' && a.data.epic === e.id));
    add('/ba stories <EP>', noStories, 'epics without stories');
    add('/ba stories <EP> (refine AC) → /ba review <ID>', of('story', 'draft'), 'draft stories: complete the AC and send for review');
    add('/ba change <ID>', of('story', 'changes-requested'), 'stories sent back: apply the CR');
    add('/ba change', of('cr', 'proposed', 'accepted'), 'change requests to decide on or apply');
    if (cfg.jira.enabled) {
      add('(Jira) approve with an /approve comment · or /ba approve <ID> --local', [...of('epic', 'ba-review'), ...of('story', 'ba-review'), ...of('cr', 'ba-review')], 'waiting for your approval in Jira');
      add('/sync', arts.filter((a) => a.data.approval === 'local'), 'approved locally, pending Jira sync');
    } else {
      add('/ba approve <ID>', [...of('story', 'ba-review'), ...of('cr', 'ba-review')], 'waiting for your approval');
    }
  }

  if (role === 'dev') {
    add('/dev fix <ID>', of('story', 'qa-rejected'), 'rejected by QA (priority)');
    add('/dev fix <BUG>', of('bug', 'open', 'triaged', 'in-progress'), 'bugs to fix');
    // In progress: shows which areas are still to be built (built = finished areas).
    const pending = (a) => areasOf(a).filter((x) => !(Array.isArray(a.data.built) ? a.data.built : []).map(String).includes(x));
    const mine = (a) => !areasOf(a).length || (area ? pending(a).some((x) => x === area || x.startsWith(area + '-')) : pending(a).length > 0);
    const building = of('story', 'planned', 'in-progress').filter(mine);
    if (building.length) items.push({
      cmd: area ? `/dev build <ID> ${area}` : '/dev build <ID> [area]',
      ids: building.map((a) => (pending(a).length ? `${a.id} (missing: ${pending(a).join(', ')})` : a.id)),
      why: 'planned or in-progress stories',
    });
    const ready = of('story', 'in-progress').filter((a) => areasOf(a).length && !pending(a).length);
    add('/dev deliver <ID>', ready, 'all areas built: hand over to QA');
    add('/dev plan <ID>', gate ? of('story', 'approved') : of('story', 'approved', 'draft'), 'approved stories without a plan');
    add('/dev quick <TASK>', of('task', 'in-progress', 'qa-rejected'), 'quick tasks in progress');
  }

  if (role === 'qa') {
    add('/qa test <ID>', of('story', 'verifying'), 'delivered by Dev: integration/E2E testing');
    add('/qa test <BUG>', of('bug', 'fixed'), 'fixed bugs: confirm');
    add('/qa test <TASK>', of('task', 'verifying'), 'quick tasks Dev asked QA to check');
    const needSpec = of('epic').filter((e) => !['done', 'cancelled'].includes(e.data.status)
      && arts.some((a) => a.type === 'story' && a.data.epic === e.id && !['draft', 'ba-review', 'changes-requested', 'done', 'cancelled'].includes(a.data.status))
      && !arts.some((a) => a.type === 'testspec' && a.data.epic === e.id));
    add('/qa plan <EP>', needSpec, 'epics with approved stories and no test plan');
  }

  if (args.json) return console.log(JSON.stringify({ role, items }, null, 2));
  const title = { ba: 'Business Analyst / Product Owner', dev: 'Developer', qa: 'Quality Assurance' }[role];
  console.log(`# ${role.toUpperCase()} inbox — ${title} · ${cfg.name}${area ? ` · area: ${area}` : ''}`);
  if (!items.length) return console.log('Nothing pending for this role.');
  for (const it of items) console.log(`- ${it.why}${it.ids.length ? `: ${it.ids.join(', ')}` : ''}\n    → ${it.cmd}`);
}
