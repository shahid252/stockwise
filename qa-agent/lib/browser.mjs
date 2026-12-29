import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';

const CHROME_PATHS = {
  darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  win32: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  linux: '/usr/bin/google-chrome',
};

export function chromePath() {
  const p = process.env.QA_CHROME_PATH || CHROME_PATHS[process.platform];
  if (!p || !existsSync(p)) {
    throw new Error('Google Chrome not found. Set QA_CHROME_PATH to its executable.');
  }
  return p;
}

/** Launch the installed Google Chrome (no browser download). Headless unless QA_HEADED=1. */
export async function launchBrowser() {
  return chromium.launch({
    executablePath: chromePath(),
    headless: process.env.QA_HEADED !== '1',
    slowMo: Number(process.env.QA_SLOWMO) || 0,
    args:
      process.env.QA_HEADED === '1' ? ['--window-size=1360,900', '--window-position=40,40'] : [],
  });
}

export const VIEWPORTS = {
  laptop: { width: 1280, height: 800 },
  phone: { width: 375, height: 812 },
};
