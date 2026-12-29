// Report generation + persistent bug ledger. Every figure comes from the results of the run that just executed.
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import { DIRS, ROOT, stamp } from './paths.mjs';

const LEDGER = join(ROOT, 'knowledge', 'bugs.json');
const HISTORY = join(ROOT, 'knowledge', 'history.json');
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );
const readJson = (p, d) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : d);

/** Proposed severity from what the failure says. It is a proposal for a human to confirm, not a verdict. */
function severityOf(r) {
  const t = `${r.title} ${r.detail}`;
  if (/leak|another shop|isolation|without sign-in|hijack|cross-shop|stack trace|formula/i.test(t))
    return 'CRITICAL';
  if (
    /\b500\b|server error|oversell|negative|double|twice|stock changed|balance|lost|vanish/i.test(t)
  )
    return 'HIGH';
  if (/Timeout|locator|not visible|no visible|empty-state|message/i.test(t)) return 'MEDIUM';
  return 'MEDIUM';
}
const layerOf = (r) =>
  /Timeout|locator|visible|sideways|heading|screen|page|browser|UI/i.test(
    `${r.detail} ${r.title}`,
  ) && !/→ ?(4|5)\d\d|status|HTTP/i.test(r.detail)
    ? 'frontend (UI) — suspected'
    : /HTTP|status|→ ?\d{3}|accepted|refused|got \d{3}|\b500\b/i.test(r.detail)
      ? 'backend/API — suspected'
      : 'undetermined: evidence is not enough to say';

export function writeReports(run) {
  mkdirSync(join(ROOT, 'knowledge'), { recursive: true });
  const ledger = readJson(LEDGER, { bugs: [], seq: 0 });
  const history = readJson(HISTORY, { runs: [] });
  const now = new Date().toISOString();
  const sig = (r) => `${r.feature}::${r.title}`;

  const newBugs = [];
  const seenAgain = [];
  const resolved = [];
  for (const r of run.results) {
    const existing = ledger.bugs.find((b) => b.signature === sig(r));
    if (r.status === 'FAIL') {
      if (existing) {
        existing.lastSeen = now;
        existing.occurrences += 1;
        if (existing.status === 'Resolved') existing.status = 'Reopened';
        existing.latest = {
          detail: r.detail,
          screenshot: r.shot ? basename(r.shot) : null,
          run: run.id,
        };
        seenAgain.push(existing);
      } else {
        const bug = {
          id: `QA-${String(++ledger.seq).padStart(3, '0')}`,
          signature: sig(r),
          feature: r.feature,
          title: r.title,
          severity: severityOf(r),
          priority: severityOf(r) === 'CRITICAL' || severityOf(r) === 'HIGH' ? 'High' : 'Normal',
          // "Confirmed" here = failed on two consecutive attempts in the same run. It does not mean the test itself is right.
          status: r.confirmed ? 'Confirmed' : 'Open',
          environment:
            'QA stack: throwaway PostgreSQL, API :4110, web :5174 (Vite dev), Google Chrome via Playwright',
          steps: [`Run test: ${r.title}`],
          expected: 'The behaviour described by the test title',
          actual: r.detail,
          evidence: r.shot ? [basename(r.shot)] : [],
          suspectedLayer: layerOf(r),
          frequency: r.frequency || '1/1',
          firstSeen: now,
          lastSeen: now,
          occurrences: 1,
          latest: { detail: r.detail, screenshot: r.shot ? basename(r.shot) : null, run: run.id },
        };
        ledger.bugs.push(bug);
        newBugs.push(bug);
      }
    } else if (
      r.status === 'PASS' &&
      existing &&
      ['Open', 'Confirmed', 'Reopened', 'Fixed', 'Retesting'].includes(existing.status)
    ) {
      existing.status = 'Resolved';
      existing.resolvedAt = now;
      existing.resolvedInRun = run.id;
      resolved.push(existing);
    }
  }
  writeFileSync(LEDGER, JSON.stringify(ledger, null, 2));

  const by = (s) => run.results.filter((r) => r.status === s);
  const features = [...new Set(run.results.map((r) => r.feature))];
  const summary = {
    id: run.id,
    command: run.scope,
    startedAt: new Date(run.startedAt).toISOString(),
    minutes: +(((run.finishedAt || Date.now()) - run.startedAt) / 60000).toFixed(1),
    budgetMinutes: +((run.deadline - run.startedAt) / 60000).toFixed(0),
    screensDiscovered: run.discovery?.length ?? 0,
    featureAreasTested: features.length,
    tests: run.results.length,
    passed: by('PASS').length,
    flaky: run.results.filter((r) => r.flaky).length,
    failed: by('FAIL').length,
    blocked: by('BLOCKED').length,
    newBugs: newBugs.length,
    resolvedNow: resolved.length,
    openBugsInLedger: ledger.bugs.filter(
      (b) => !['Resolved', 'Cannot Reproduce'].includes(b.status),
    ).length,
  };
  const openBugs = ledger.bugs.filter((b) => !['Resolved', 'Cannot Reproduce'].includes(b.status));
  const sev = (s) => openBugs.filter((b) => b.severity === s).length;

  // ---- Markdown ----
  const md = [];
  md.push(
    `# QA report ${run.id}`,
    '',
    `**Command:** ${run.scope}  `,
    `**Date:** ${summary.startedAt}  `,
    `**Duration:** ${summary.minutes} min (budget ${summary.budgetMinutes} min)`,
    '',
  );
  md.push('## Summary', '', '| | |', '|---|---|');
  for (const [k, v] of Object.entries({
    'Screens discovered': summary.screensDiscovered,
    'Feature areas tested this run': summary.featureAreasTested,
    'Test cases run': summary.tests,
    Passed: summary.passed,
    'Passed only on retry (flaky)': summary.flaky,
    Failed: summary.failed,
    Blocked: summary.blocked,
    'New bugs this run': summary.newBugs,
    'Bugs resolved this run (test now passes)': summary.resolvedNow,
    'Open bugs in ledger': `${summary.openBugsInLedger} (critical ${sev('CRITICAL')}, high ${sev('HIGH')}, medium ${sev('MEDIUM')}, low ${sev('LOW')})`,
  }))
    md.push(`| ${k} | ${v} |`);
  md.push(
    '',
    '> Severity is **proposed by the agent from the failure text** and needs a human to confirm. "Confirmed" means the test failed twice in a row; it does not prove the test itself is right.',
    '',
  );
  md.push('## Results by feature area', '');
  for (const f of features) {
    const rs = run.results.filter((r) => r.feature === f);
    md.push(`### ${f}`, `${rs.filter((r) => r.status === 'PASS').length}/${rs.length} passed`, '');
    for (const r of rs)
      md.push(
        `- ${r.status === 'PASS' ? '✅' : r.status === 'FAIL' ? '❌' : '⛔'} ${r.title}${r.flaky ? ' _(flaky)_' : ''}${r.status !== 'PASS' ? `  \n  ${String(r.detail).slice(0, 300)}` : ''}`,
      );
    md.push('');
  }
  if (newBugs.length || seenAgain.length) {
    md.push('## Bugs', '');
    for (const b of [...newBugs, ...seenAgain])
      md.push(
        `- **${b.id}** [${b.severity}] ${b.title} — ${b.status}${newBugs.includes(b) ? ' (NEW)' : ` (seen ${b.occurrences}×)`}`,
      );
    md.push('');
  }
  if (run.notes.length) {
    md.push('## Observations (not failures)', '');
    for (const n of run.notes)
      md.push(`- [${n.severity}] ${n.feature}: ${n.title}${n.detail ? ' — ' + n.detail : ''}`);
    md.push('');
  }
  md.push(
    '## Not covered by this run',
    '',
    '- Real printers, WhatsApp sending, email delivery, payment providers.',
    '- Safari/Firefox (Chrome only), real phones (a 375px browser window is used).',
    '- The `workspaces` migration on real production data.',
    '- Visual design judgement beyond layout/overflow checks.',
    '',
  );

  const dir = /entire|whole|full|complete|everything/i.test(run.scope)
    ? DIRS.fullAudit
    : DIRS.features;
  const base = join(dir, run.id);
  writeFileSync(`${base}.md`, md.join('\n'));

  // ---- HTML ----
  const rows = run.results
    .map(
      (r) =>
        `<tr class="${r.status}"><td>${esc(r.status)}${r.flaky ? ' (flaky)' : ''}</td><td>${esc(r.feature)}</td><td>${esc(r.title)}</td><td>${esc(String(r.detail ?? '').slice(0, 300))}</td></tr>`,
    )
    .join('');
  const html = `<!doctype html><meta charset="utf-8"><title>${esc(run.id)}</title><style>body{font:14px system-ui;margin:24px;color:#14302a}table{border-collapse:collapse;width:100%}td,th{border:1px solid #d5e2dc;padding:6px 8px;text-align:left;vertical-align:top}.PASS td:first-child{color:#0a7a4f}.FAIL{background:#fff1f0}.FAIL td:first-child{color:#b42318;font-weight:700}.BLOCKED{background:#fffbea}.k{display:inline-block;margin:0 16px 12px 0}.k b{font-size:22px;display:block}</style>
<h1>QA report ${esc(run.id)}</h1><p>Command: <b>${esc(run.scope)}</b> · ${esc(summary.startedAt)} · ${summary.minutes} min</p>
<div><span class="k"><b>${summary.tests}</b>tests</span><span class="k"><b>${summary.passed}</b>passed</span><span class="k"><b>${summary.failed}</b>failed</span><span class="k"><b>${summary.blocked}</b>blocked</span><span class="k"><b>${summary.newBugs}</b>new bugs</span><span class="k"><b>${summary.openBugsInLedger}</b>open bugs</span><span class="k"><b>${summary.screensDiscovered}</b>screens discovered</span></div>
<p><i>Severity is proposed by the agent and needs human confirmation.</i></p>
<table><tr><th>Status</th><th>Feature area</th><th>Test</th><th>Detail</th></tr>${rows}</table>`;
  writeFileSync(`${base}.html`, html);

  // ---- Per-bug files, test log, history ----
  for (const b of [...newBugs, ...seenAgain]) {
    writeFileSync(
      join(DIRS.bugs, `${b.id}.md`),
      [
        `# ${b.id} — ${b.title}`,
        '',
        `- **Feature:** ${b.feature}`,
        `- **Severity (proposed):** ${b.severity}  ·  **Priority:** ${b.priority}  ·  **Status:** ${b.status}`,
        `- **Environment:** ${b.environment}`,
        `- **Frequency:** ${b.frequency} on first sighting; seen in ${b.occurrences} run(s)`,
        `- **First seen:** ${b.firstSeen}  ·  **Last seen:** ${b.lastSeen}`,
        '',
        '## Steps to reproduce',
        ...b.steps.map((s, i) => `${i + 1}. ${s}`),
        '',
        '## Expected',
        b.expected,
        '',
        '## Actual',
        b.latest.detail,
        '',
        '## Evidence',
        ...(b.evidence.length
          ? b.evidence.map((e) => `- Screenshots/${e}`)
          : ['- none (API-level failure)']),
        '',
        '## Suspected layer',
        b.suspectedLayer,
        '',
        '_Suspected means: inferred from the failure text; it is not proven._',
      ].join('\n'),
    );
  }
  writeFileSync(
    join(DIRS.logs, `${run.id}.json`),
    JSON.stringify(
      { summary, results: run.results, notes: run.notes, screens: run.discovery },
      null,
      2,
    ),
  );
  history.runs.push(summary);
  writeFileSync(HISTORY, JSON.stringify(history, null, 2));

  return { markdown: `${base}.md`, html: `${base}.html`, summary, newBugs, resolved };
}

export { stamp };
