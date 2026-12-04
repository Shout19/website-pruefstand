import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import type { Browser } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { launchBrowser } from '../src/browser.ts';
import { hasCritical, renderMarkdown } from '../src/dsgvo/report.ts';
import { scanDsgvo } from '../src/dsgvo/scan.ts';

// Serves test/fixtures on localhost. Third-party requests are answered by
// the scanner itself (stubThirdParty), so the tests never leave the machine.
const FIXTURES = join(import.meta.dirname, 'fixtures');
let server: Server;
let base: string;
let browser: Browser;

beforeAll(async () => {
  server = createServer(async (req, res) => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname.replace(/^\/+/, '') || 'clean.html';
    try {
      const body = await readFile(join(FIXTURES, path.replace(/\.\./g, '')));
      res.writeHead(200, { 'content-type': path.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8' });
      res.end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  browser = await launchBrowser();
});

afterAll(async () => {
  await browser?.close();
  server?.close();
});

const scan = (page: string, maxPages = 1) =>
  scanDsgvo({ url: `${base}/${page}`, maxPages, settleMs: 100, bannerWaitMs: 1500, stubThirdParty: true, browser });

describe('scanDsgvo', () => {
  it('finds nothing on a clean page and its subpage without third parties', async () => {
    const result = await scan('clean.html', 1);
    expect(result.findings).toEqual([]);
    expect(result.banner.clicked).toBe(false);
    expect(hasCritical(result)).toBe(false);
  });

  it('follows links to a contact page and finds a lazy Google Maps embed', async () => {
    const result = await scan('clean.html', 3);
    expect(result.pages).toEqual([`${base}/clean.html`, `${base}/kontakt.html`]);
    const maps = result.findings.find((f) => f.key === 'google-maps-embed');
    expect(maps).toMatchObject({ phase: 'before-consent', severity: 'critical', pages: [`${base}/kontakt.html`] });
  });

  it('reports fonts, analytics and tracking cookies before consent', async () => {
    const result = await scan('leaky.html');
    const keys = result.findings.map((f) => f.key);
    expect(keys).toContain('google-fonts');
    expect(keys).toContain('google-tag-manager');
    expect(result.cookies.beforeConsent).toContainEqual(expect.objectContaining({ name: '_ga', severity: 'critical' }));
    expect(hasCritical(result)).toBe(true);
  });

  it('catches a banner that loads the pixel even after "reject"', async () => {
    const result = await scan('banner-ignored.html');
    expect(result.banner).toMatchObject({ clicked: true, method: 'button-text', buttonText: 'Alle ablehnen' });
    expect(result.findings.filter((f) => f.phase === 'before-consent')).toEqual([]);
    const after = result.findings.filter((f) => f.phase === 'after-reject');
    expect(after.map((f) => f.key)).toEqual(['meta']);
    expect(result.cookies.afterReject).toContainEqual(expect.objectContaining({ name: '_fbp', severity: 'critical' }));
  });

  it('passes a banner that respects "reject"', async () => {
    const result = await scan('banner-correct.html');
    expect(result.banner).toMatchObject({ clicked: true, method: 'cmp-selector', cmp: 'Cookiebot' });
    expect(result.findings).toEqual([]);
    expect(result.cookies.afterReject.filter((c) => c.severity === 'critical')).toEqual([]);
    expect(hasCritical(result)).toBe(false);
  });

  it('names a consent tool that shows no visible banner', async () => {
    const result = await scan('cmp-hidden.html');
    expect(result.banner).toEqual({ clicked: false, detectedCmp: 'Usercentrics' });
    expect(renderMarkdown(result)).toContain('Einwilligungs-Tool erkannt (Usercentrics)');
  });

  it('renders a German Markdown report', async () => {
    const markdown = renderMarkdown(await scan('banner-ignored.html'));
    expect(markdown).toContain('# DSGVO-Prüfung: 127.0.0.1');
    expect(markdown).toContain('Geklickt: „Alle ablehnen“');
    expect(markdown).toContain('🔴 kritisch | Meta (Facebook)');
    expect(markdown).toContain('keine Rechtsberatung');
  });
});
