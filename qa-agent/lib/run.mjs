/* eslint-disable no-console -- this is a command-line tool; console is its output */
// Test recording. Every result comes from code that actually executed; nothing is pre-filled.
import { join } from 'node:path';
import { DIRS, stamp } from './paths.mjs';

export class Run {
  constructor({ id, scope, budgetMs }) {
    this.id = id;
    this.scope = scope;
    this.startedAt = Date.now();
    this.deadline = Date.now() + budgetMs;
    this.results = [];
    this.notes = []; // observations that are not pass/fail (usability, informational)
    this.currentFeature = null;
  }
  get timeLeft() {
    return this.deadline - Date.now();
  }
  note(feature, severity, title, detail = '') {
    this.notes.push({ feature, severity, title, detail });
  }

  /**
   * Run one test case. `fn(t)` must throw (e.g. via `ok`/`eq`) when behaviour is wrong.
   * A failure is re-run once: failing twice => confirmed, passing the second time => flaky (reported, not hidden).
   */
  async tc(feature, title, fn, meta = {}) {
    globalThis.__QA_CURRENT = `${feature} › ${title}`;
    if (globalThis.__QA_API_EXIT) {
      this.results.push({
        feature,
        title,
        status: 'BLOCKED',
        detail: 'The API process had crashed earlier in this run, so this test could not run',
        ms: 0,
      });
      return;
    }
    if (this.timeLeft <= 0) {
      this.results.push({
        feature,
        title,
        status: 'BLOCKED',
        detail: 'Time budget used up before this test ran',
        ms: 0,
      });
      return;
    }
    const attempt = async () => {
      const t0 = Date.now();
      const t = { page: null, shots: [], issues: [] };
      try {
        await fn(t);
        const hard = t.issues.filter((i) => i.hard);
        if (hard.length)
          throw new Error(
            `App reported errors during this test: ${hard.map((h) => h.text).join(' | ')}`,
          );
        return { ok: true, ms: Date.now() - t0, t };
      } catch (e) {
        let shot;
        if (t.page && !t.page.isClosed()) {
          shot = join(
            DIRS.screenshots,
            `FAIL-${stamp()}-${Math.random().toString(36).slice(2, 6)}.png`,
          );
          await t.page.screenshot({ path: shot, fullPage: false }).catch(() => (shot = undefined));
        }
        return {
          ok: false,
          ms: Date.now() - t0,
          error: String(e.message || e)
            .split('\n')
            .slice(0, 4)
            .join(' ')
            .slice(0, 600),
          shot,
          t,
        };
      } finally {
        if (t.close) await t.close().catch(() => {});
      }
    };
    let r = await attempt();
    let frequency = '1/1';
    if (!r.ok) {
      const r2 = await attempt();
      if (r2.ok) {
        this.results.push({
          feature,
          title,
          status: 'PASS',
          flaky: true,
          ms: r.ms + r2.ms,
          detail: `Failed once then passed on retry (flaky): ${r.error}`,
          ...meta,
        });
        return;
      }
      frequency = '2/2';
      r = r2.shot ? r2 : { ...r2, shot: r.shot };
    }
    this.results.push(
      r.ok
        ? { feature, title, status: 'PASS', ms: r.ms, ...meta }
        : {
            feature,
            title,
            status: 'FAIL',
            ms: r.ms,
            detail: r.error,
            shot: r.shot,
            frequency,
            confirmed: true,
            ...meta,
          },
    );
    const last = this.results.at(-1);
    console.log(
      `  ${last.status === 'PASS' ? '✓' : '✗'} [${feature}] ${title}${last.status === 'FAIL' ? ' — ' + last.detail.slice(0, 140) : ''}`,
    );
  }

  blocked(feature, title, why) {
    this.results.push({ feature, title, status: 'BLOCKED', detail: why, ms: 0 });
    console.log(`  ⊘ [${feature}] ${title} — BLOCKED: ${why}`);
  }
}

export class AssertionError extends Error {}
export const ok = (cond, msg) => {
  if (!cond) throw new AssertionError(msg);
};
export const eq = (actual, expected, msg) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new AssertionError(
      `${msg}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
};
