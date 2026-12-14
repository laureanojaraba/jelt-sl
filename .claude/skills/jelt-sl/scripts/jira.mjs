#!/usr/bin/env node
// Sincronización jelt-sl <-> Jira Cloud (REST v2/v3, sin dependencias).
//   check | push [IDs...] [--all] [--review] [--columns] | pull | import [--jql "<JQL>"] [--dry-run] [--no-label]
//   ack <KEY> --cr <CR-xxx> | transition <ID|KEY> "<estado>" | comment <ID|KEY> "<texto>"
import fs from 'node:fs';
import path from 'node:path';
import {
  TYPES, die, requireRoot, loadConfig, loadEnv, loadState, saveState, listArtifacts, findArtifact,
  writeArtifact, stringifyFrontmatter, nextId, slugify, docsPath, hash, today, parseArgs,
} from './lib.mjs';

// Las constantes van antes del `await commands[cmd]()` de abajo: el módulo se ejecuta de arriba a abajo.
const SYNCABLE = ['epic', 'story', 'bug', 'cr'];
const MARKER = '[jelt-sl]';
// Columna del tablero que corresponde a cada estado local (nombres en jira.statuses); el resto va a "todo".
const COLUMN_BY_STATUS = {
  'in-progress': 'inProgress', verifying: 'inProgress', 'qa-rejected': 'inProgress', fixed: 'inProgress', accepted: 'inProgress', refined: 'inProgress',
  done: 'done', cancelled: 'done', verified: 'done', closed: 'done', rejected: 'done',
};
// Comandos del BA en comentarios. Jira puede anteponer espacios o envolver en formato.
const APPROVE_RE = /^\W*\/(aprobar|aprobado|approve|approved)\b/i;
const CHANGES_RE = /^\W*\/(cambios|changes)\b\s*([\s\S]*)$/i;

const args = parseArgs(process.argv.slice(2));
const cmd = args._[0];
const root = requireRoot();
const cfg = loadConfig(root);
loadEnv(root);

const baseUrl = (process.env.JIRA_BASE_URL || cfg.jira.baseUrl || '').replace(/\/$/, '');
const email = process.env.JIRA_EMAIL;
const token = process.env.JIRA_API_TOKEN;
const L = cfg.jira.labels;

const commands = { check, push, pull, import: importIssues, ack, transition, comment };
if (!commands[cmd]) die('Uso: node jira.mjs check | push [IDs...] [--all] [--review] [--columns] | pull | import [--jql "<JQL>"] [--dry-run] [--no-label] | ack <KEY> --cr <CR> | transition <ID|KEY> "<estado>" | comment <ID|KEY> "<texto>"');
if (!baseUrl || !email || !token) die('faltan JIRA_BASE_URL / JIRA_EMAIL / JIRA_API_TOKEN (en el entorno o en .jelt-sl/.env)');
if (cmd !== 'check' && !cfg.jira.projectKey) die('falta jira.projectKey en .jelt-sl/config.json');

try {
  await commands[cmd]();
} catch (e) {
  die(e.message);
}

async function api(method, url, body) {
  const res = await fetch(baseUrl + url, {
    method,
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${email}:${token}`).toString('base64'),
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${url} -> ${res.status}: ${text.slice(0, 500)}`);
  return text ? JSON.parse(text) : null;
}

async function check() {
  const me = await api('GET', '/rest/api/2/myself');
  console.log(`✔ Autenticado como ${me.displayName} (${me.emailAddress || email})`);
  if (!cfg.jira.projectKey) return console.log('⚠ Configura jira.projectKey en .jelt-sl/config.json');
  const p = await api('GET', `/rest/api/2/project/${cfg.jira.projectKey}`);
  console.log(`✔ Proyecto ${p.key}: ${p.name} (${p.style || p.projectTypeKey})`);
  const types = p.issueTypes.map((t) => t.name);
  console.log(`  Tipos de issue: ${types.join(', ')}`);
  for (const [k, v] of Object.entries(cfg.jira.issueTypes)) {
    console.log(`  ${types.includes(v) ? '✔' : '✘'} ${k} -> "${v}"`);
  }
  if (!cfg.jira.enabled) console.log('⚠ jira.enabled=false: ponlo en true para activar el flujo con el BA');
}

function remoteLink(a) {
  return path.relative(root, a.file).replace(/\\/g, '/');
}

function wantedLabels(a) {
  const labels = [L.managed, a.id];
  if (a.type === 'cr') labels.push(L.cr);
  if (a.data.status === 'ba-review') labels.push(L.review);
  if (a.data.status === 'changes-requested') labels.push(L.changes);
  if (['approved', 'planned', 'in-progress', 'verifying', 'qa-rejected', 'done'].includes(a.data.status)) labels.push(L.approved);
  if (a.data.status === 'verifying') labels.push(L.qa || 'qa-review');
  if (a.data.status === 'qa-rejected') labels.push(L.qaRejected || 'qa-rejected');
  for (const ar of areasOf(a)) labels.push(`area-${ar}`);
  return labels;
}

// Campos que push envía a Jira y su hash (para detectar cambios locales).
function remoteFields(a, pointsField) {
  const summary = `[${a.id}] ${a.data.title || a.id}`;
  const description = mdToWiki(a.body) + `\n\n----\n_Gestionado por jelt-sl · ${remoteLink(a)} · estado local: ${a.data.status}_`;
  const points = a.type === 'story' && a.data.points !== '' ? Number(a.data.points) : NaN;
  const extra = pointsField && Number.isFinite(points) ? { [pointsField]: points } : {};
  // Las áreas solo entran en el hash si existen: así no cambian los hashes de issues ya sincronizados o importados.
  const ar = areasOf(a);
  return { summary, description, extra, h: hash(summary, description, a.data.status, JSON.stringify(extra), ...(ar.length ? [ar.join(',')] : [])) };
}

function areasOf(a) {
  return (Array.isArray(a.data.areas) ? a.data.areas : a.data.areas ? [a.data.areas] : []).map((x) => String(x).toLowerCase()).filter(Boolean);
}

function columnFor(a) {
  return cfg.jira.statuses[COLUMN_BY_STATUS[a.data.status] || 'todo'];
}

// Mueve el issue a la columna de su estado local si no está ya en ella. Devuelve un texto para el log.
async function syncColumn(a) {
  const target = columnFor(a);
  const issue = await api('GET', `/rest/api/2/issue/${a.data.jira}?fields=status`);
  const current = issue.fields.status.name;
  if (current.toLowerCase() === target.toLowerCase()) return '';
  const { transitions } = await api('GET', `/rest/api/2/issue/${a.data.jira}/transitions`);
  const t = transitions.find((x) => [x.name, x.to?.name].some((n) => n?.toLowerCase() === target.toLowerCase()));
  if (!t) return ` · ⚠ no hay transición "${current}" → "${target}"`;
  await api('POST', `/rest/api/2/issue/${a.data.jira}/transitions`, { transition: { id: t.id } });
  return ` · columna: ${current} → ${t.to?.name || target}`;
}

async function push() {
  let targets = listArtifacts(root, cfg).filter((a) => SYNCABLE.includes(a.type));
  if (args._.length > 1) {
    const ids = args._.slice(1).map((s) => s.toUpperCase());
    targets = targets.filter((a) => ids.includes(a.id.toUpperCase()));
  } else if (!args.all) {
    die('indica IDs o --all');
  }
  // Las épicas primero para poder enlazar las historias como hijas.
  targets.sort((x, y) => (x.type === 'epic' ? -1 : 0) - (y.type === 'epic' ? -1 : 0));

  const pointsField = await storyPointsField();

  for (const a of targets) {
    // Team-proposed CRs (status proposed) also go through BA review.
    const enteringReview = args.review && ['draft', 'changes-requested', 'proposed'].includes(a.data.status);
    if (enteringReview) a.data.status = 'ba-review';
    const { summary, description, extra, h } = remoteFields(a, pointsField);

    if (!a.data.jira) {
      const fields = {
        project: { key: cfg.jira.projectKey },
        issuetype: { name: cfg.jira.issueTypes[a.type] },
        summary,
        description,
        labels: wantedLabels(a),
        ...extra,
      };
      // Historia → hija de su épica. Bug/CR → enlace "Relates" a su historia o, si no tiene, a su épica.
      const parentId = a.type === 'story' ? a.data.epic : a.data.story || a.data.epic;
      const parent = parentId && findArtifact(root, cfg, parentId);
      if (a.type === 'story' && parent?.data.jira) fields.parent = { key: parent.data.jira };
      let created;
      try {
        created = await api('POST', '/rest/api/2/issue', { fields });
      } catch (e) {
        if (!fields.parent) throw e;
        delete fields.parent; // proyectos antiguos sin "parent" para épicas
        created = await api('POST', '/rest/api/2/issue', { fields });
        console.log(`  ⚠ ${a.id}: no se pudo enlazar a la épica ${parent.data.jira}`);
      }
      if (parent?.data.jira && a.type !== 'story') {
        await api('POST', '/rest/api/2/issueLink', {
          type: { name: 'Relates' }, inwardIssue: { key: created.key }, outwardIssue: { key: parent.data.jira },
        }).catch(() => {});
      }
      a.data.jira = created.key;
      console.log(`+ ${a.id} -> ${created.key} creado`);
    } else if (a.data.jira_hash !== h) {
      const issue = await api('GET', `/rest/api/2/issue/${a.data.jira}?fields=labels`);
      const keep = issue.fields.labels.filter((l) => ![L.review, L.approved, L.changes, L.rework, L.qa, L.qaRejected].includes(l) && !l.startsWith('area-'));
      const labels = [...new Set([...keep, ...wantedLabels(a)])];
      await api('PUT', `/rest/api/2/issue/${a.data.jira}`, { fields: { summary, description, labels, ...extra } });
      console.log(`~ ${a.id} -> ${a.data.jira} actualizado`);
    } else {
      const moved = args.columns ? await syncColumn(a) : '';
      console.log(`= ${a.id} -> ${a.data.jira} sin cambios${moved}`);
      continue;
    }
    const moved = await syncColumn(a);
    if (moved) console.log(`  ${a.id}${moved}`);
    // Marca el inicio de cada ronda de revisión: los comandos del BA se leen a partir de aquí.
    if (enteringReview) {
      await api('POST', `/rest/api/2/issue/${a.data.jira}/comment`, {
        body: `${MARKER} Enviado a revisión. Responde con un comentario: */aprobar* o */cambios <qué cambiar>*.`,
      });
    }
    await syncLocalApproval(a);
    a.data.jira_hash = h;
    a.data.updated = today();
    writeArtifact(a);
  }
}

// Aprobación hecha en local (/ba approve --local, o proyecto que empezó sin Jira): se deja constancia
// en Jira una sola vez. Las etiquetas ya salen bien de wantedLabels porque el estado local es "approved".
async function syncLocalApproval(a) {
  if (a.data.approval !== 'local') return;
  const who = a.data.approved_by || 'BA';
  const when = a.data.approved_at || today();
  await api('POST', `/rest/api/2/issue/${a.data.jira}/comment`, {
    body: `${MARKER} Aprobada en local por ${who} el ${when} (sin acceso a Jira en ese momento).`,
  });
  a.data.approval = 'local-synced';
  console.log(`  ${a.id}: aprobación local de ${who} registrada en Jira`);
}

// Campo de puntos de historia: su id varía por sitio, se descubre una vez y se guarda en state.json.
async function storyPointsField() {
  const state = loadState(root);
  if (state.storyPointsField !== undefined) return state.storyPointsField;
  const fields = await api('GET', '/rest/api/2/field');
  const f = ['Story point estimate', 'Story Points'].map((n) => fields.find((x) => x.name === n)).find(Boolean);
  state.storyPointsField = f?.id || null;
  saveState(root, state);
  return state.storyPointsField;
}

async function searchAll(jql, fields) {
  const out = [];
  let nextPageToken;
  do {
    const q = new URLSearchParams({ jql, fields: fields.join(','), maxResults: '100' });
    if (nextPageToken) q.set('nextPageToken', nextPageToken);
    const r = await api('GET', `/rest/api/3/search/jql?${q}`);
    out.push(...r.issues);
    nextPageToken = r.isLast ? undefined : r.nextPageToken;
  } while (nextPageToken);
  return out;
}

// Comentarios del BA desde el último comentario de jelt-sl (inicio de la ronda actual).
function roundComments(comments) {
  let start = 0;
  comments.forEach((c, i) => { if (c.body.startsWith(MARKER)) start = i + 1; });
  return comments.slice(start).map((c) => ({ author: c.author.displayName, created: c.created, body: c.body }));
}

async function setLabels(key, remove, add) {
  const issue = await api('GET', `/rest/api/2/issue/${key}?fields=labels`);
  const labels = [...new Set([...issue.fields.labels.filter((l) => !remove.includes(l)), ...add])];
  await api('PUT', `/rest/api/2/issue/${key}`, { fields: { labels } });
}

function setLocalStatus(a, status) {
  if (!a || a.data.status === status) return;
  a.data.status = status;
  a.data.updated = today();
  writeArtifact(a);
}

// Trae aprobaciones, devoluciones y CRs nuevos del BA, por etiqueta o por comando en comentario
// (/aprobar, /cambios). Las aprobaciones se aplican solas; las devoluciones y CRs se devuelven
// en JSON para que Claude cree los CRs con criterio.
async function pull() {
  const state = loadState(root);
  const local = listArtifacts(root, cfg);
  const byKey = Object.fromEntries(local.filter((a) => a.data.jira).map((a) => [a.data.jira, a]));
  const jql = `project = ${cfg.jira.projectKey} AND labels in ("${L.review}", "${L.approved}", "${L.changes}", "${L.cr}") ORDER BY key`;
  const issues = await searchAll(jql, ['summary', 'labels', 'status']);

  const result = { approved: [], changes: [], newCRs: [], since: state.lastPull || null };
  for (const it of issues) {
    let labels = it.fields.labels;
    const a = byKey[it.key];

    if (labels.includes(L.review)) {
      const full = await api('GET', `/rest/api/2/issue/${it.key}?fields=comment`);
      const round = roundComments(full.fields.comment.comments);
      const cmd = [...round].reverse().find((c) => APPROVE_RE.test(c.body) || CHANGES_RE.test(c.body));
      if (!cmd) continue;
      if (APPROVE_RE.test(cmd.body)) {
        await setLabels(it.key, [L.review, L.changes], [L.approved]);
        await api('POST', `/rest/api/2/issue/${it.key}/comment`, { body: `${MARKER} Aprobada por ${cmd.author}. ✔` });
        labels = [L.approved];
      } else {
        await setLabels(it.key, [L.review, L.approved], [L.changes]);
        labels = [L.changes];
      }
    }

    if (labels.includes(L.changes)) {
      const full = await api('GET', `/rest/api/2/issue/${it.key}?fields=summary,comment`);
      const comments = roundComments(full.fields.comment.comments)
        .map((c) => ({ ...c, body: c.body.replace(CHANGES_RE, (_, __, rest) => rest.replace(/\}\}\s*$/, '').trim()) }))
        .filter((c) => c.body);
      setLocalStatus(a, 'changes-requested');
      result.changes.push({ key: it.key, id: a?.id || null, summary: full.fields.summary, comments });
    } else if (labels.includes(L.approved) && a && a.data.status === 'ba-review') {
      setLocalStatus(a, a.type === 'cr' ? 'accepted' : 'approved');
      result.approved.push({ key: it.key, id: a.id });
    } else if (labels.includes(L.cr) && !a) {
      const full = await api('GET', `/rest/api/2/issue/${it.key}?fields=summary,description,comment,reporter`);
      result.newCRs.push({
        key: it.key,
        summary: full.fields.summary,
        reporter: full.fields.reporter?.displayName,
        description: full.fields.description || '',
        comments: full.fields.comment.comments.map((c) => ({ author: c.author.displayName, body: c.body })),
      });
    }
  }
  // Columnas movidas a mano en Jira que no coinciden con el estado local: se informan, no se corrigen solas.
  result.drift = [];
  const managed = await searchAll(`project = ${cfg.jira.projectKey} AND labels = "${L.managed}"`, ['status']);
  for (const it of managed) {
    const a = byKey[it.key];
    if (!a) continue;
    const expected = columnFor(a);
    if (it.fields.status.name.toLowerCase() !== expected.toLowerCase()) {
      result.drift.push({ key: it.key, id: a.id, local: a.data.status, expected, jira: it.fields.status.name });
    }
  }
  state.lastPull = new Date().toISOString();
  saveState(root, state);
  console.log(JSON.stringify(result, null, 2));
}

// Importa issues existentes del proyecto (no gestionados por jelt-sl) como artefactos locales.
// Pensado para repos y proyectos ya en marcha: Epic -> épica, Bug -> bug, Story/Task/otros -> historia.
async function importIssues() {
  const P = cfg.jira.projectKey;
  const jql = args.jql ||
    `project = ${P} AND issuetype != Subtask AND (labels is EMPTY OR labels not in ("${L.managed}", "${L.cr}")) ORDER BY key`;
  const pointsField = await storyPointsField();
  const fields = ['summary', 'issuetype', 'status', 'parent', 'labels', 'priority', ...(pointsField ? [pointsField] : [])];
  const issues = await searchAll(jql, fields);
  const known = new Set(listArtifacts(root, cfg).map((a) => a.data.jira).filter(Boolean));
  const kindOf = (it) => {
    const t = it.fields.issuetype.name.toLowerCase();
    if (t === cfg.jira.issueTypes.epic.toLowerCase()) return 'epic';
    if (t === cfg.jira.issueTypes.bug.toLowerCase()) return 'bug';
    return 'story';
  };
  const todo = issues.filter((it) => !known.has(it.key));
  // Épicas primero para poder enlazar sus hijas.
  todo.sort((x, y) => (kindOf(x) === 'epic' ? -1 : 0) - (kindOf(y) === 'epic' ? -1 : 0));

  if (args['dry-run']) {
    for (const it of todo) console.log(`${it.key}  ${kindOf(it).padEnd(5)}  [${it.fields.status.name}]  ${it.fields.summary}`);
    console.log(`\n${todo.length} issue(s) por importar (${issues.length - todo.length} ya existían en local).`);
    return;
  }

  const created = [];
  for (const it of todo) {
    const type = kindOf(it);
    const full = await api('GET', `/rest/api/2/issue/${it.key}?fields=description`);
    const cat = it.fields.status.statusCategory?.key;
    const status = type === 'bug'
      ? { done: 'closed', indeterminate: 'in-progress' }[cat] || 'open'
      : { done: 'done', indeterminate: 'in-progress' }[cat] || 'draft';
    const id = nextId(root, cfg, type);
    const parentKey = it.fields.parent?.key;
    const parent = parentKey && findArtifact(root, cfg, parentKey);
    const title = it.fields.summary.replace(/^\[[A-Z]+-\d+\]\s*/, '');
    const data = { id, title };
    if (type === 'story') data.epic = parent?.type === 'epic' ? parent.id : '';
    if (type === 'bug') data.story = parent?.type === 'story' ? parent.id : '';
    Object.assign(data, {
      status,
      priority: (it.fields.priority?.name || 'medium').toLowerCase(),
      ...(type === 'story' ? { points: it.fields[pointsField] ?? '' } : {}),
      jira: it.key,
      origin: 'jira-import',
      updated: today(),
    });
    const body = `# ${id} — ${title}

> Importado de Jira ${it.key} (${it.fields.issuetype.name}, estado "${it.fields.status.name}") el ${today()}.
> Pendiente de refinar al formato jelt-sl.

## Descripción original (Jira)
${wikiToMd(full.fields.description || '_(sin descripción)_')}

## Criterios de aceptación
<!-- Por definir en refine: Dado / Cuando / Entonces + Verify -->

## Historial
| Fecha | Cambio | Origen |
|---|---|---|
| ${today()} | Importado | ${it.key} |
`;
    const file = docsPath(root, cfg, TYPES[type].dir, `${id}-${slugify(title)}.md`);
    const a = { type, id, file, data, body };
    // El hash coincide con lo que push enviaría: no se sobrescribe Jira hasta que se edite en local.
    a.data.jira_hash = remoteFields(a, pointsField).h;
    fs.writeFileSync(file, stringifyFrontmatter(a.data, body));
    if (!args['no-label']) await setLabels(it.key, [], [L.managed, id]);
    created.push(`${it.key} -> ${id} (${type}, ${status})`);
  }
  console.log(created.length ? created.join('\n') : 'Nada que importar.');
}

// Conversión mínima Jira wiki markup -> Markdown.
function wikiToMd(wiki) {
  let inCode = false;
  return wiki.replace(/\r\n/g, '\n').split('\n').map((line) => {
    if (/^\{(code|noformat)(:[^}]*)?\}\s*$/.test(line)) {
      const lang = line.match(/^\{code:([^}|]+)/)?.[1] || '';
      inCode = !inCode;
      return inCode ? '```' + lang : '```';
    }
    if (inCode) return line;
    const h = line.match(/^h([1-6])\.\s+(.*)$/);
    if (h) return `${'#'.repeat(+h[1])} ${wikiInline(h[2])}`;
    const ul = line.match(/^(\*+|-)\s+(.*)$/);
    if (ul) return `${'  '.repeat(ul[1] === '-' ? 0 : ul[1].length - 1)}- ${wikiInline(ul[2])}`;
    const ol = line.match(/^(#+)\s+(.*)$/);
    if (ol) return `${'  '.repeat(ol[1].length - 1)}1. ${wikiInline(ol[2])}`;
    if (/^\|\|/.test(line)) {
      const cells = line.replace(/^\|\||\|\|\s*$/g, '').split('||').map(wikiInline);
      return `| ${cells.join(' | ')} |\n|${cells.map(() => '---').join('|')}|`;
    }
    if (/^\|/.test(line)) return `| ${line.replace(/^\||\|\s*$/g, '').split('|').map(wikiInline).join(' | ')} |`;
    if (/^bq\.\s/.test(line)) return `> ${wikiInline(line.slice(4))}`;
    return wikiInline(line);
  }).join('\n');
}

function wikiInline(s) {
  return s
    .replace(/\{\{([^}]+)\}\}/g, '`$1`')
    .replace(/(^|\W)\*([^*\s][^*]*)\*(?=\W|$)/g, '$1**$2**')
    .replace(/(^|\W)_([^_\s][^_]*)_(?=\W|$)/g, '$1*$2*')
    .replace(/\[([^|\]]+)\|([^\]]+)\]/g, '[$1]($2)');
}

// Marca una devolución como atendida: quita ba-changes, pone in-rework y comenta el CR.
async function ack() {
  const key = resolveKey(args._[1]);
  if (!args.cr) die('indica --cr CR-xxx');
  const issue = await api('GET', `/rest/api/2/issue/${key}?fields=labels`);
  const labels = [...new Set([...issue.fields.labels.filter((l) => l !== L.changes && l !== L.review), L.rework])];
  await api('PUT', `/rest/api/2/issue/${key}`, { fields: { labels } });
  const msg = args.message || 'Feedback recibido. Se registra como change request y se reenviará a revisión al terminar.';
  await api('POST', `/rest/api/2/issue/${key}/comment`, { body: `[jelt-sl] ${args.cr}: ${msg}` });
  console.log(`✔ ${key}: devolución registrada como ${args.cr}`);
}

async function transition() {
  const key = resolveKey(args._[1]);
  const target = args._[2];
  if (!target) die('indica el estado destino');
  const { transitions } = await api('GET', `/rest/api/2/issue/${key}/transitions`);
  const t = transitions.find((x) => [x.name, x.to?.name].some((n) => n?.toLowerCase() === target.toLowerCase()));
  if (!t) die(`no hay transición a "${target}". Disponibles: ${transitions.map((x) => x.to?.name).join(', ')}`);
  await api('POST', `/rest/api/2/issue/${key}/transitions`, { transition: { id: t.id } });
  console.log(`✔ ${key} -> ${t.to?.name}`);
}

async function comment() {
  const key = resolveKey(args._[1]);
  const text = args._.slice(2).join(' ');
  if (!text) die('indica el texto');
  await api('POST', `/rest/api/2/issue/${key}/comment`, { body: `[jelt-sl] ${mdToWiki(text)}` });
  console.log(`✔ comentario añadido en ${key}`);
}

function resolveKey(idOrKey) {
  if (!idOrKey) die('indica un ID local o una clave de Jira');
  const a = findArtifact(root, cfg, idOrKey);
  if (a && !a.data.jira) die(`${a.id} aún no está en Jira; ejecuta push primero`);
  return a ? a.data.jira : idOrKey.toUpperCase();
}

// Conversión mínima Markdown -> Jira wiki markup.
function mdToWiki(md) {
  const out = [];
  const lines = md.split('\n');
  let inCode = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = line.match(/^```(\w*)/);
    if (fence) {
      out.push(inCode ? '{code}' : fence[1] ? `{code:${fence[1]}}` : '{code}');
      inCode = !inCode;
      continue;
    }
    if (inCode) { out.push(line); continue; }
    if (/^\s*\|?\s*:?-{3,}/.test(line) && line.includes('|')) continue; // separador de tabla
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) { out.push(`h${h[1].length}. ${inline(h[2])}`); continue; }
    const li = line.match(/^(\s*)[-*]\s+(\[[ xX]\]\s+)?(.*)$/);
    if (li) {
      const depth = Math.floor(li[1].length / 2) + 1;
      const box = li[2] ? (li[2].includes(' ]') ? '☐ ' : '☑ ') : '';
      out.push(`${'*'.repeat(depth)} ${box}${inline(li[3])}`);
      continue;
    }
    const ol = line.match(/^(\s*)\d+\.\s+(.*)$/);
    if (ol) { out.push(`${'#'.repeat(Math.floor(ol[1].length / 2) + 1)} ${inline(ol[2])}`); continue; }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const cells = line.trim().slice(1, -1).split('|').map((c) => inline(c.trim()));
      const header = /^\s*\|?\s*:?-{3,}/.test(lines[i + 1] || '');
      out.push(header ? `||${cells.join('||')}||` : `|${cells.join('|')}|`);
      continue;
    }
    if (/^>\s?/.test(line)) { out.push(`bq. ${inline(line.replace(/^>\s?/, ''))}`); continue; }
    out.push(inline(line));
  }
  return out.join('\n');
}

function inline(s) {
  return s
    .replace(/`([^`]+)`/g, '{{$1}}')
    .replace(/\*\*([^*]+)\*\*/g, '\u0001$1\u0001')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*(?!\*)/g, '$1_$2_')
    .replace(/\u0001/g, '*')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '[$1|$2]');
}
