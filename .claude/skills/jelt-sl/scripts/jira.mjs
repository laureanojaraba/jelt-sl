#!/usr/bin/env node
// jelt-sl <-> Jira Cloud sync (REST v2/v3, no dependencies).
//   check | sync [--json] | push [IDs...] [--all] [--review] [--columns] | pull [--inbox <file>] | import [--jql "<JQL>"] [--only-label <label>] [--dry-run] [--no-label]
//   ack <KEY> --cr <CR-xxx> | transition <ID|KEY> "<status>" | comment <ID|KEY> "<text>"
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  TYPES, die, requireRoot, loadConfig, loadEnv, loadState, saveState, listArtifacts, findArtifact,
  writeArtifact, stringifyFrontmatter, nextId, slugify, docsPath, hash, today, parseArgs, dirOf,
} from './lib.mjs';

// Constants go before the `await commands[cmd]()` below: the module runs top to bottom.
const SYNCABLE = ['epic', 'story', 'bug', 'cr'];
const MARKER = '[jelt-sl]';
// Board column for each local status (names in jira.statuses); everything else goes to "todo".
const COLUMN_BY_STATUS = {
  'in-progress': 'inProgress', verifying: 'inProgress', 'qa-rejected': 'inProgress', fixed: 'inProgress', accepted: 'inProgress', refined: 'inProgress',
  done: 'done', cancelled: 'done', verified: 'done', closed: 'done', rejected: 'done',
};
// BA commands in comments (English or Spanish). Jira may add leading spaces or wrap them in formatting.
const APPROVE_RE = /^\W*\/(aprobar|aprobado|approve|approved)\b/i;
const CHANGES_RE = /^\W*\/(cambios|changes)\b\s*([\s\S]*)$/i;
// QA commands in comments, for QA without repository access: /pass, /fail <reason> (also /pasa, /falla).
const PASS_RE = /^\W*\/(pass|passed|qa-pass|pasa)(?![\w-])/i;
const FAIL_RE = /^\W*\/(fail|failed|qa-fail|falla)(?![\w-])\s*([\s\S]*)$/i;
// Acknowledgement of a QA command. It doesn't start with MARKER on purpose: it must not start a new round.
const QA_ACK = '(jelt-sl)';
const HERE = path.dirname(fileURLToPath(import.meta.url));

const args = parseArgs(process.argv.slice(2));
const cmd = args._[0];
const root = requireRoot();
const cfg = loadConfig(root);
loadEnv(root);

const baseUrl = (process.env.JIRA_BASE_URL || cfg.jira.baseUrl || '').replace(/\/$/, '');
const email = process.env.JIRA_EMAIL;
const token = process.env.JIRA_API_TOKEN;
const L = cfg.jira.labels;

const commands = { check, sync, push, pull, import: importIssues, ack, transition, comment };
if (!commands[cmd]) die('Usage: node jira.mjs check | sync [--json] | push [IDs...] [--all] [--review] [--columns] | pull [--inbox <file>] | import [--jql "<JQL>"] [--only-label <label>] [--dry-run] [--no-label] | ack <KEY> --cr <CR> | transition <ID|KEY> "<status>" | comment <ID|KEY> "<text>"');
if (!baseUrl || !email || !token) die('missing JIRA_BASE_URL / JIRA_EMAIL / JIRA_API_TOKEN (in the environment or in .jelt-sl/.env)');
if (cmd !== 'check' && !cfg.jira.projectKey) die('missing jira.projectKey in .jelt-sl/config.json');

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
  console.log(`✔ Authenticated as ${me.displayName} (${me.emailAddress || email})`);
  if (!cfg.jira.projectKey) return console.log('⚠ Set jira.projectKey in .jelt-sl/config.json');
  const p = await api('GET', `/rest/api/2/project/${cfg.jira.projectKey}`);
  console.log(`✔ Project ${p.key}: ${p.name} (${p.style || p.projectTypeKey})`);
  const types = p.issueTypes.map((t) => t.name);
  console.log(`  Issue types: ${types.join(', ')}`);
  for (const [k, v] of Object.entries(cfg.jira.issueTypes)) {
    console.log(`  ${types.includes(v) ? '✔' : '✘'} ${k} -> "${v}"`);
  }
  if (!cfg.jira.enabled) console.log('⚠ jira.enabled=false: set it to true to enable the BA workflow');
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
  if (inQa(a)) labels.push(L.qa || 'qa-review');
  if (a.data.status === 'qa-rejected') labels.push(L.qaRejected || 'qa-rejected');
  for (const ar of areasOf(a)) labels.push(`area-${ar}`);
  return labels;
}

// Waiting for QA: a delivered story, or a fixed bug to confirm.
function inQa(a) {
  return a.data.status === 'verifying' || (a.type === 'bug' && a.data.status === 'fixed');
}

// Fields that push sends to Jira and their hash (to detect local changes).
function remoteFields(a, pointsField) {
  const summary = `[${a.id}] ${a.data.title || a.id}`;
  // The footer text stays as is (in Spanish): it's part of the hash, and changing it would rewrite every synced issue.
  const description = mdToWiki(a.body) + `\n\n----\n_Gestionado por jelt-sl · ${remoteLink(a)} · estado local: ${a.data.status}_`;
  const points = a.type === 'story' && a.data.points !== '' ? Number(a.data.points) : NaN;
  const extra = pointsField && Number.isFinite(points) ? { [pointsField]: points } : {};
  // Areas only enter the hash when present, so hashes of issues already synced or imported don't change.
  const ar = areasOf(a);
  return { summary, description, extra, h: hash(summary, description, a.data.status, JSON.stringify(extra), ...(ar.length ? [ar.join(',')] : [])) };
}

function areasOf(a) {
  return (Array.isArray(a.data.areas) ? a.data.areas : a.data.areas ? [a.data.areas] : []).map((x) => String(x).toLowerCase()).filter(Boolean);
}

function columnFor(a) {
  return cfg.jira.statuses[COLUMN_BY_STATUS[a.data.status] || 'todo'];
}

// Moves the issue to its local status column if it isn't there yet. Returns a text for the log.
async function syncColumn(a) {
  const target = columnFor(a);
  const issue = await api('GET', `/rest/api/2/issue/${a.data.jira}?fields=status`);
  const current = issue.fields.status.name;
  if (current.toLowerCase() === target.toLowerCase()) return '';
  const { transitions } = await api('GET', `/rest/api/2/issue/${a.data.jira}/transitions`);
  const t = transitions.find((x) => [x.name, x.to?.name].some((n) => n?.toLowerCase() === target.toLowerCase()));
  if (!t) return ` · ⚠ no transition "${current}" → "${target}"`;
  await api('POST', `/rest/api/2/issue/${a.data.jira}/transitions`, { transition: { id: t.id } });
  return ` · column: ${current} → ${t.to?.name || target}`;
}

async function push(opts = {}) {
  const lines = [];
  const log = (line) => { lines.push(line); if (!opts.quiet) console.log(line); };
  let targets = listArtifacts(root, cfg).filter((a) => SYNCABLE.includes(a.type));
  if (args._.length > 1) {
    const ids = args._.slice(1).map((s) => s.toUpperCase());
    targets = targets.filter((a) => ids.includes(a.id.toUpperCase()));
  } else if (!args.all) {
    die('give IDs or --all');
  }
  // Epics first so stories can be linked as their children.
  targets.sort((x, y) => (x.type === 'epic' ? -1 : 0) - (y.type === 'epic' ? -1 : 0));

  const pointsField = await storyPointsField();

  for (const a of targets) {
    // Team-proposed CRs (status proposed) also go through BA review.
    const enteringReview = args.review && ['draft', 'changes-requested', 'proposed'].includes(a.data.status);
    if (enteringReview) a.data.status = 'ba-review';
    const { summary, description, extra, h } = remoteFields(a, pointsField);

    let hadQa = false;
    if (!a.data.jira) {
      const fields = {
        project: { key: cfg.jira.projectKey },
        issuetype: { name: cfg.jira.issueTypes[a.type] },
        summary,
        description,
        labels: wantedLabels(a),
        ...extra,
      };
      // Story → child of its epic. Bug/CR → "Relates" link to its story or, if none, to its epic.
      const parentId = a.type === 'story' ? a.data.epic : a.data.story || a.data.epic;
      const parent = parentId && findArtifact(root, cfg, parentId);
      if (a.type === 'story' && parent?.data.jira) fields.parent = { key: parent.data.jira };
      let created;
      try {
        created = await api('POST', '/rest/api/2/issue', { fields });
      } catch (e) {
        if (!fields.parent) throw e;
        delete fields.parent; // old projects without "parent" for epics
        created = await api('POST', '/rest/api/2/issue', { fields });
        log(`  ⚠ ${a.id}: could not link to epic ${parent.data.jira}`);
      }
      if (parent?.data.jira && a.type !== 'story') {
        await api('POST', '/rest/api/2/issueLink', {
          type: { name: 'Relates' }, inwardIssue: { key: created.key }, outwardIssue: { key: parent.data.jira },
        }).catch(() => {});
      }
      a.data.jira = created.key;
      log(`+ ${a.id} -> ${created.key} created`);
    } else if (a.data.jira_hash !== h) {
      const issue = await api('GET', `/rest/api/2/issue/${a.data.jira}?fields=labels`);
      hadQa = issue.fields.labels.includes(L.qa);
      const keep = issue.fields.labels.filter((l) => ![L.review, L.approved, L.changes, L.rework, L.qa, L.qaRejected].includes(l) && !l.startsWith('area-'));
      const labels = [...new Set([...keep, ...wantedLabels(a)])];
      await api('PUT', `/rest/api/2/issue/${a.data.jira}`, { fields: { summary, description, labels, ...extra } });
      log(`~ ${a.id} -> ${a.data.jira} updated`);
    } else {
      const moved = args.columns ? await syncColumn(a) : '';
      if (!opts.quiet || moved) log(`= ${a.id} -> ${a.data.jira} unchanged${moved}`);
      continue;
    }
    const moved = await syncColumn(a);
    if (moved) log(`  ${a.id}${moved}`);
    // Marks the start of each review round: BA commands are read from here on.
    if (enteringReview) {
      await api('POST', `/rest/api/2/issue/${a.data.jira}/comment`, {
        body: `${MARKER} Sent for review. Reply with a comment: */approve* or */changes <what to change>*.`,
      });
    }
    // Marks the start of each QA round: QA commands (/pass, /fail) are read from here on.
    if (inQa(a) && !hadQa) {
      await api('POST', `/rest/api/2/issue/${a.data.jira}/comment`, {
        body: `${MARKER} Ready for QA. Reply with a comment: */pass* or */fail <what fails>*.`,
      });
    }
    await syncLocalApproval(a);
    a.data.jira_hash = h;
    a.data.updated = today();
    writeArtifact(a);
  }
  return lines;
}

// Approval made locally (/ba approve --local, or a project that started without Jira): it's recorded
// in Jira once. Labels already come out right from wantedLabels because the local status is "approved".
async function syncLocalApproval(a) {
  if (a.data.approval !== 'local') return;
  const who = a.data.approved_by || 'BA';
  const when = a.data.approved_at || today();
  await api('POST', `/rest/api/2/issue/${a.data.jira}/comment`, {
    body: `${MARKER} Approved locally by ${who} on ${when} (no Jira access at the time).`,
  });
  a.data.approval = 'local-synced';
  console.log(`  ${a.id}: local approval by ${who} recorded in Jira`);
}

// Story points field: its id varies per site, so it's discovered once and stored in state.json.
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

// BA comments since the last jelt-sl comment (start of the current round).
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

// Pulls BA approvals, send-backs and new CRs, by label or by comment command
// (/approve, /changes). Approvals are applied automatically; send-backs and CRs are returned
// as JSON so Claude creates the CRs with judgment.
async function pull(opts = {}) {
  const state = loadState(root);
  const local = listArtifacts(root, cfg);
  const byKey = Object.fromEntries(local.filter((a) => a.data.jira).map((a) => [a.data.jira, a]));
  const jql = `project = ${cfg.jira.projectKey} AND labels in ("${L.review}", "${L.approved}", "${L.changes}", "${L.cr}", "${L.qa}") ORDER BY key`;
  const issues = await searchAll(jql, ['summary', 'labels', 'status']);

  const result = { approved: [], changes: [], newCRs: [], qaPassed: [], qaFailed: [], since: state.lastPull || null };
  for (const it of issues) {
    let labels = it.fields.labels;
    const a = byKey[it.key];

    if (labels.includes(L.qa) && a && inQa(a)) {
      await pullQa(it.key, a, result);
      continue;
    }

    if (labels.includes(L.review)) {
      const full = await api('GET', `/rest/api/2/issue/${it.key}?fields=comment`);
      const round = roundComments(full.fields.comment.comments);
      const cmd = [...round].reverse().find((c) => APPROVE_RE.test(c.body) || CHANGES_RE.test(c.body));
      if (!cmd) continue;
      if (APPROVE_RE.test(cmd.body)) {
        await setLabels(it.key, [L.review, L.changes], [L.approved]);
        await api('POST', `/rest/api/2/issue/${it.key}/comment`, { body: `${MARKER} Approved by ${cmd.author}. ✔` });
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
  // Columns moved by hand in Jira that don't match the local status: reported, not fixed automatically.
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
  if (args.inbox) writeInbox(String(args.inbox), result);
  if (!opts.quiet) console.log(JSON.stringify(result, null, 2));
  return result;
}

// One command for everyone: pull (BA and QA decisions) → import the new issues labeled jelt-new → push
// local changes (statuses, labels, new bugs, local approvals). What needs a person's judgment
// (send-backs, new CRs, columns moved by hand) is listed at the end and is not applied here.
async function sync() {
  const inboxFile = path.join(cfg.docsDir || 'jelt', 'jira-inbox.md');
  // Keep the scheduled sync's inbox file current if there is one (it's removed when nothing is pending).
  if (fs.existsSync(path.join(root, inboxFile))) args.inbox = inboxFile;
  const pulled = await pull({ quiet: true });
  const imported = await importIssues({ quiet: true, onlyLabel: L.new || 'jelt-new' });
  args.all = true;
  const pushed = await push({ quiet: true });
  const decide = {
    changes: pulled.changes, newCRs: pulled.newCRs, drift: pulled.drift,
  };
  if (args.json) return console.log(JSON.stringify({ pulled, imported, pushed, decide }, null, 2));

  const out = [];
  const section = (title, items) => { if (items.length) out.push(title, ...items.map((x) => `  ${x}`), ''); };
  section('⇣ From Jira', [
    ...pulled.approved.map((x) => `✔ approved by the BA: ${x.id} (${x.key})`),
    ...pulled.qaPassed.map((x) => `✔ passed by QA (${x.by}): ${x.id} (${x.key})`),
    ...pulled.qaFailed.map((x) => `✘ failed by QA (${x.by}): ${x.id} (${x.key})${x.bug ? ` → ${x.bug}` : ''}: ${oneLine(x.reason).slice(0, 80)}`),
    ...imported.map((x) => `+ new: ${x}`),
  ]);
  section('⇡ To Jira', pushed);
  section('⚠ Needs a decision', [
    ...decide.changes.map((x) => `sent back by the BA: ${x.id || '?'} (${x.key}): ${oneLine(x.comments.map((c) => c.body).join(' / ')).slice(0, 100)}`),
    ...decide.newCRs.map((x) => `new change request: ${x.key} "${oneLine(x.summary)}"${x.reporter ? ` (${x.reporter})` : ''}`),
    ...decide.drift.map((x) => `column moved by hand: ${x.id} (${x.key}): local "${x.local}", Jira "${x.jira}"`),
  ]);
  console.log(out.length ? out.join('\n').trimEnd() : '✔ Everything is in sync. Nothing new in Jira.');
}

// QA result given in Jira (/pass or /fail). Only acts while the local item is still waiting for QA, so
// running it again (or from CI before the PR is merged) gives the same result. Jira labels are fixed by the
// next push, from the new local status.
async function pullQa(key, a, result) {
  const full = await api('GET', `/rest/api/2/issue/${key}?fields=comment`);
  const round = roundComments(full.fields.comment.comments);
  let at = -1;
  round.forEach((c, i) => { if (PASS_RE.test(c.body) || FAIL_RE.test(c.body)) at = i; });
  if (at === -1) return;
  const cmd = round[at];
  const acked = round.slice(at + 1).some((c) => c.body.startsWith(QA_ACK));
  const ack = async (text) => {
    if (!acked) await api('POST', `/rest/api/2/issue/${key}/comment`, { body: `${QA_ACK} ${text}` });
  };

  if (PASS_RE.test(cmd.body)) {
    const status = a.type === 'bug' ? 'verified' : 'done';
    addHistory(a, `QA OK (in Jira) → ${status}`, `${cmd.author} · ${key}`);
    setLocalStatus(a, status);
    await ack(`QA result recorded: passed (${cmd.author}). ✔`);
    result.qaPassed.push({ key, id: a.id, by: cmd.author });
    return;
  }

  const reason = cmd.body.replace(FAIL_RE, (_, __, rest) => rest.replace(/\}\}\s*$/, '').trim()) || 'No details given in Jira.';
  if (a.type === 'bug') {
    // A fixed bug that still fails goes back to Dev; no new bug.
    addHistory(a, `QA: still fails (in Jira): ${oneLine(reason)}`, `${cmd.author} · ${key}`);
    setLocalStatus(a, 'in-progress');
    await ack(`QA result recorded: still fails (${cmd.author}). Back to Dev.`);
    result.qaFailed.push({ key, id: a.id, by: cmd.author, reason });
    return;
  }
  const bug = createQaBug(a, reason, cmd.author, key);
  addHistory(a, `QA rejected (in Jira) → ${bug}`, `${cmd.author} · ${key}`);
  setLocalStatus(a, 'qa-rejected');
  await ack(`QA result recorded: rejected (${cmd.author}). Back to Dev with ${bug}.`);
  result.qaFailed.push({ key, id: a.id, by: cmd.author, reason, bug });
}

function oneLine(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}

// Creates the BUG linked to a story rejected in Jira, with QA's text as the actual result.
function createQaBug(story, reason, author, key) {
  const title = `QA: ${oneLine(reason).slice(0, 70)}`;
  const out = execFileSync(process.execPath, [path.join(HERE, 'jelt.mjs'), 'new', 'bug', title, '--story', story.id], { cwd: root, encoding: 'utf8' });
  const id = out.trim().split(/\s+/)[0];
  const bug = findArtifact(root, cfg, id);
  bug.body = bug.body
    .replace('## Steps to reproduce\n1. ', `## Steps to reproduce\n1. See the acceptance criteria of ${story.id}.`)
    .replace('## Actual result\n', `## Actual result\n${reason}\n\n_Reported in Jira by ${author} on ${key}._\n`);
  addHistory(bug, 'Rejected by QA in Jira', `${author} · ${key}`);
  bug.data.severity = 'high';
  writeArtifact(bug);
  return id;
}

// Adds a row to the artifact's "History" table (if it has one). Doesn't write the file.
function addHistory(a, change, origin) {
  const lines = a.body.split('\n');
  const h = lines.findIndex((l) => /^##\s+(History|Historial)\b/.test(l));
  if (h === -1) return;
  let end = h + 1;
  while (end < lines.length && (lines[end].startsWith('|') || !lines[end].trim()) && !lines[end].startsWith('##')) end++;
  while (end > h + 1 && !lines[end - 1].startsWith('|')) end--;
  lines.splice(end, 0, `| ${today()} | ${change.replace(/\|/g, '/')} | ${origin.replace(/\|/g, '/')} |`);
  a.body = lines.join('\n');
}

// --inbox <file>: for the scheduled sync (CI), where nobody reads the JSON. Writes what still needs a person
// (send-backs, new CRs, drift) as Markdown, with no timestamps so an unchanged inbox gives no diff.
// With nothing pending, the file is removed.
function writeInbox(file, r) {
  const p = path.resolve(root, file);
  if (!r.changes.length && !r.newCRs.length && !r.drift.length) {
    if (fs.existsSync(p)) fs.unlinkSync(p);
    return;
  }
  const one = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const md = ['# Jira inbox', '', '> Written by the scheduled Jira sync. Anyone on the team processes it with `/sync`;',
    '> the next sync removes what has been handled.', ''];
  if (r.changes.length) {
    md.push('## Sent back by the BA (to turn into CRs)', '');
    for (const c of r.changes) {
      md.push(`- **${c.key}**${c.id ? ` (${c.id})` : ''} — ${one(c.summary)}`);
      for (const k of c.comments) md.push(`  - ${one(k.author)}: ${one(k.body)}`);
    }
    md.push('');
  }
  if (r.newCRs.length) {
    md.push('## New change requests from Jira', '');
    for (const c of r.newCRs) md.push(`- **${c.key}** — ${one(c.summary)}${c.reporter ? ` (by ${one(c.reporter)})` : ''}`);
    md.push('');
  }
  if (r.drift.length) {
    md.push('## Columns moved by hand in Jira', '', '| Issue | Local status | Expected column | Jira column |', '|---|---|---|---|');
    for (const d of r.drift) md.push(`| ${d.key} (${d.id}) | ${d.local} | ${d.expected} | ${d.jira} |`);
    md.push('');
  }
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, md.join('\n'));
}

// Imports existing project issues (not managed by jelt-sl) as local artifacts.
// Meant for repos and projects already under way: Epic -> epic, Bug -> bug, Story/Task/other -> story.
async function importIssues(opts = {}) {
  const P = cfg.jira.projectKey;
  // --only-label <label>: only issues the BA marked for jelt-sl (used by the scheduled sync).
  const onlyLabel = opts.onlyLabel || args['only-label'];
  const only = onlyLabel ? `AND labels = "${onlyLabel}" ` : '';
  const jql = args.jql ||
    `project = ${P} AND issuetype != Subtask ${only}AND (labels is EMPTY OR labels not in ("${L.managed}", "${L.cr}")) ORDER BY key`;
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
  // Epics first so their children can be linked.
  todo.sort((x, y) => (kindOf(x) === 'epic' ? -1 : 0) - (kindOf(y) === 'epic' ? -1 : 0));

  if (args['dry-run']) {
    for (const it of todo) console.log(`${it.key}  ${kindOf(it).padEnd(5)}  [${it.fields.status.name}]  ${it.fields.summary}`);
    console.log(`\n${todo.length} issue(s) to import (${issues.length - todo.length} already existed locally).`);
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

> Imported from Jira ${it.key} (${it.fields.issuetype.name}, status "${it.fields.status.name}") on ${today()}.
> Pending refinement into the jelt-sl format.

## Original description (Jira)
${wikiToMd(full.fields.description || '_(no description)_')}

## Acceptance criteria
<!-- To be defined in refine: Given / When / Then + Verify -->

## History
| Date | Change | Origin |
|---|---|---|
| ${today()} | Imported | ${it.key} |
`;
    const file = docsPath(root, cfg, dirOf(cfg, type), `${id}-${slugify(title)}.md`);
    const a = { type, id, file, data, body };
    // The hash matches what push would send: Jira isn't overwritten until the item is edited locally.
    a.data.jira_hash = remoteFields(a, pointsField).h;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, stringifyFrontmatter(a.data, body));
    if (!args['no-label']) await setLabels(it.key, [], [L.managed, id]);
    created.push(`${it.key} -> ${id} (${type}, ${status})`);
  }
  if (!opts.quiet) console.log(created.length ? created.join('\n') : 'Nothing to import.');
  return created;
}

// Minimal Jira wiki markup -> Markdown conversion.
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

// Marks a send-back as handled: removes ba-changes, adds in-rework and comments the CR.
async function ack() {
  const key = resolveKey(args._[1]);
  if (!args.cr) die('give --cr CR-xxx');
  const issue = await api('GET', `/rest/api/2/issue/${key}?fields=labels`);
  const labels = [...new Set([...issue.fields.labels.filter((l) => l !== L.changes && l !== L.review), L.rework])];
  await api('PUT', `/rest/api/2/issue/${key}`, { fields: { labels } });
  const msg = args.message || 'Feedback received. It is recorded as a change request and will be sent back for review when done.';
  await api('POST', `/rest/api/2/issue/${key}/comment`, { body: `[jelt-sl] ${args.cr}: ${msg}` });
  console.log(`✔ ${key}: send-back recorded as ${args.cr}`);
}

async function transition() {
  const key = resolveKey(args._[1]);
  const target = args._[2];
  if (!target) die('give the target status');
  const { transitions } = await api('GET', `/rest/api/2/issue/${key}/transitions`);
  const t = transitions.find((x) => [x.name, x.to?.name].some((n) => n?.toLowerCase() === target.toLowerCase()));
  if (!t) die(`no transition to "${target}". Available: ${transitions.map((x) => x.to?.name).join(', ')}`);
  await api('POST', `/rest/api/2/issue/${key}/transitions`, { transition: { id: t.id } });
  console.log(`✔ ${key} -> ${t.to?.name}`);
}

async function comment() {
  const key = resolveKey(args._[1]);
  const text = args._.slice(2).join(' ');
  if (!text) die('give the text');
  await api('POST', `/rest/api/2/issue/${key}/comment`, { body: `[jelt-sl] ${mdToWiki(text)}` });
  console.log(`✔ comment added on ${key}`);
}

function resolveKey(idOrKey) {
  if (!idOrKey) die('give a local ID or a Jira key');
  const a = findArtifact(root, cfg, idOrKey);
  if (a && !a.data.jira) die(`${a.id} is not in Jira yet; run push first`);
  return a ? a.data.jira : idOrKey.toUpperCase();
}

// Minimal Markdown -> Jira wiki markup conversion.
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
    if (/^\s*\|?\s*:?-{3,}/.test(line) && line.includes('|')) continue; // table separator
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
