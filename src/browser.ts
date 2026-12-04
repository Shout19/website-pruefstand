import { existsSync } from 'node:fs';
import { chromium, type Browser } from 'playwright-core';

const SYSTEM_CHROMIUM_PATHS = [
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
];

/**
 * Starts Chromium. Order: explicit path, CHROMIUM_PATH, a system install,
 * then a browser downloaded with `npx playwright-core install chromium`.
 */
export async function launchBrowser(executablePath?: string): Promise<Browser> {
  const path =
    executablePath ?? process.env.CHROMIUM_PATH ?? SYSTEM_CHROMIUM_PATHS.find((p) => existsSync(p));
  return chromium.launch({ executablePath: path, headless: true });
}
