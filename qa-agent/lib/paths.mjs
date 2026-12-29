import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const ROOT = resolve(import.meta.dirname, '..');
export const REPORTS = join(ROOT, 'QA-REPORTS');
export const DIRS = {
  fullAudit: join(REPORTS, 'Full-Application-Audit'),
  features: join(REPORTS, 'Feature-Reports'),
  bugs: join(REPORTS, 'Bug-Reports'),
  screenshots: join(REPORTS, 'Screenshots'),
  logs: join(REPORTS, 'Test-Logs'),
  regression: join(REPORTS, 'Regression-Reports'),
};
export function ensureDirs() {
  for (const d of Object.values(DIRS)) mkdirSync(d, { recursive: true });
}
export const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');
