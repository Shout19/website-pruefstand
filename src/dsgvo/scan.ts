import type { Browser, BrowserContext, Page } from 'playwright-core';
import { getDomain } from 'tldts';
import { launchBrowser } from '../browser.ts';
import { rejectConsent, type BannerResult } from './banner.ts';
import { classifyCookie, type CookieFinding, type CookieInfo } from './cookies.ts';
import { findProvider, severityOf, type Category, type Severity } from './providers.ts';

export type Phase = 'before-consent' | 'after-reject';

export interface ScanOptions {
  url: string;
  /** Pages to visit in each phase, including the start page. */
  maxPages?: number;
  chromiumPath?: string;
  /** Extra wait after each page has loaded and was scrolled, in ms. */
  settleMs?: number;
  /** How long to look for a consent banner, in ms. */
  bannerWaitMs?: number;
  /**
   * Answer every third-party request with an empty response instead of
   * sending it. Requests are still recorded. Used by the tests.
   */
  stubThirdParty?: boolean;
  /** Reuse an existing browser (tests). */
  browser?: Browser;
}

export interface RecordedRequest {
  url: string;
  host: string;
  resourceType: string;
  page: string;
  phase: Phase;
}

export interface Finding {
  key: string;
  provider: string;
  category: Category;
  severity: Severity;
  phase: Phase;
  hosts: string[];
  pages: string[];
  requests: number;
  example: string;
  /** Google Consent Mode states seen in the requests (gcs parameter, e.g. G100). */
  consentMode: string[];
}

export interface ScanResult {
  tool: string;
  scannedAt: string;
  startUrl: string;
  finalUrl: string;
  pages: string[];
  banner: BannerResult;
  findings: Finding[];
  cookies: { beforeConsent: CookieFinding[]; afterReject: CookieFinding[] };
  errors: string[];
}

const SKIP_EXTENSIONS = /\.(pdf|jpe?g|png|gif|webp|svg|zip|docx?|xlsx?|pptx?|mp4|mp3|webm|ics|vcf)$/i;
const PRIORITY_LINKS = /kontakt|contact|impressum|imprint|legal|datenschutz|privacy|anfahrt|standort|location|about|ueber|über|team|blog/i;

export function registrableDomain(hostname: string): string {
  return getDomain(hostname) ?? hostname;
}

export function pickLinks(hrefs: string[], start: URL, limit: number): string[] {
  const seen = new Set<string>([normalize(start)]);
  const priority: string[] = [];
  const rest: string[] = [];
  for (const href of hrefs) {
    let url: URL;
    try {
      url = new URL(href, start);
    } catch {
      continue;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;
    if (url.hostname !== start.hostname) continue;
    if (SKIP_EXTENSIONS.test(url.pathname)) continue;
    const key = normalize(url);
    if (seen.has(key)) continue;
    seen.add(key);
    (PRIORITY_LINKS.test(decodeURIComponent(url.pathname)) ? priority : rest).push(key);
  }
  return [...priority, ...rest].slice(0, Math.max(0, limit));
}

function normalize(url: URL): string {
  const copy = new URL(url);
  copy.hash = '';
  return copy.toString();
}

function shortUrl(raw: string): string {
  try {
    const url = new URL(raw);
    const text = url.origin + url.pathname;
    return text.length > 120 ? text.slice(0, 117) + '...' : text;
  } catch {
    return raw.slice(0, 120);
  }
}

async function settle(page: Page, settleMs: number): Promise<void> {
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});
  // Scroll in steps so lazy embeds (maps, videos) and scroll triggers load.
  await page
    .evaluate(async () => {
      const step = Math.max(200, Math.floor(window.innerHeight * 0.8));
      for (let i = 0; i < 40; i++) {
        const before = window.scrollY;
        window.scrollBy(0, step);
        await new Promise((r) => setTimeout(r, 120));
        if (window.scrollY === before) break;
      }
      window.scrollTo(0, 0);
    })
    .catch(() => {});
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {});
  await page.waitForTimeout(settleMs);
}

class Recorder {
  phase: Phase | null = null;
  currentPage = '';
  readonly requests: RecordedRequest[] = [];

  attach(context: BrowserContext): void {
    context.on('request', (request) => {
      if (!this.phase) return;
      const raw = request.url();
      if (!raw.startsWith('http')) return;
      const host = new URL(raw).hostname;
      this.requests.push({ url: raw, host, resourceType: request.resourceType(), page: this.currentPage, phase: this.phase });
    });
  }
}

async function newContext(browser: Browser, recorder: Recorder, isFirstParty: (host: string) => boolean, stub: boolean): Promise<BrowserContext> {
  const context = await browser.newContext({
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    viewport: { width: 1366, height: 900 },
  });
  recorder.attach(context);
  if (stub) {
    await context.route('**/*', (route) => {
      const host = new URL(route.request().url()).hostname;
      if (isFirstParty(host)) return route.continue();
      const type = route.request().resourceType();
      const contentType = type === 'script' ? 'application/javascript' : type === 'stylesheet' ? 'text/css' : 'text/html';
      return route.fulfill({ status: 200, contentType, body: '' });
    });
  }
  return context;
}

async function visit(page: Page, recorder: Recorder, url: string, settleMs: number, errors: string[]): Promise<boolean> {
  recorder.currentPage = url;
  try {
    await page.goto(url, { waitUntil: 'load', timeout: 45_000 });
  } catch (error) {
    errors.push(`${url}: ${(error as Error).message.split('\n')[0]}`);
    return false;
  }
  await settle(page, settleMs);
  return true;
}

export function buildFindings(requests: RecordedRequest[], isFirstParty: (host: string) => boolean): Finding[] {
  const groups = new Map<string, Finding>();
  for (const request of requests) {
    if (isFirstParty(request.host)) continue;
    const provider = findProvider(new URL(request.url));
    const key = `${request.phase}:${provider?.id ?? registrableDomain(request.host)}`;
    let finding = groups.get(key);
    if (!finding) {
      finding = {
        key: provider?.id ?? registrableDomain(request.host),
        provider: provider?.name ?? registrableDomain(request.host),
        category: provider?.category ?? 'unknown',
        severity: severityOf(provider),
        phase: request.phase,
        hosts: [],
        pages: [],
        requests: 0,
        example: shortUrl(request.url),
        consentMode: [],
      };
      groups.set(key, finding);
    }
    finding.requests++;
    const gcs = new URL(request.url).searchParams.get('gcs');
    if (gcs && /^G1[01][01]$/.test(gcs) && !finding.consentMode.includes(gcs)) finding.consentMode.push(gcs);
    if (!finding.hosts.includes(request.host)) finding.hosts.push(request.host);
    if (request.page && !finding.pages.includes(request.page)) finding.pages.push(request.page);
  }
  const order: Record<Severity, number> = { critical: 0, review: 1, info: 2 };
  return [...groups.values()].sort((a, b) => order[a.severity] - order[b.severity] || a.provider.localeCompare(b.provider));
}

function cookieKey(c: CookieInfo): string {
  return `${c.domain}|${c.name}`;
}

export async function scanDsgvo(options: ScanOptions): Promise<ScanResult> {
  const start = new URL(options.url);
  const maxPages = Math.max(1, options.maxPages ?? 5);
  const settleMs = options.settleMs ?? 2000;
  const errors: string[] = [];
  const siteDomains = new Set<string>([registrableDomain(start.hostname)]);
  const isFirstParty = (host: string) => siteDomains.has(registrableDomain(host));

  const browser = options.browser ?? (await launchBrowser(options.chromiumPath));
  const recorder = new Recorder();
  let finalUrl = start.toString();
  let pages: string[] = [];
  let banner: BannerResult = { clicked: false };
  let cookiesBefore: CookieInfo[] = [];
  let cookiesAfterReject: CookieInfo[] = [];

  try {
    // Phase 1: fresh visitor, no interaction with the consent banner.
    const ctx1 = await newContext(browser, recorder, isFirstParty, options.stubThirdParty ?? false);
    const page1 = await ctx1.newPage();
    recorder.phase = 'before-consent';
    const ok = await visit(page1, recorder, start.toString(), settleMs, errors);
    if (!ok) throw new Error(`Startseite nicht erreichbar: ${errors.at(-1)}`);
    finalUrl = page1.url();
    siteDomains.add(registrableDomain(new URL(finalUrl).hostname));
    const hrefs = await page1.$$eval('a[href]', (as) => as.map((a) => (a as HTMLAnchorElement).href)).catch(() => []);
    const subpages = pickLinks(hrefs, new URL(finalUrl), maxPages - 1);
    pages = [finalUrl];
    for (const url of subpages) {
      if (await visit(page1, recorder, url, settleMs, errors)) pages.push(url);
    }
    cookiesBefore = (await ctx1.cookies()).map(({ name, domain }) => ({ name, domain }));
    recorder.phase = null;
    await ctx1.close();

    // Phase 2: fresh visitor clicks "reject", then visits the same pages again.
    const ctx2 = await newContext(browser, recorder, isFirstParty, options.stubThirdParty ?? false);
    const page2 = await ctx2.newPage();
    recorder.currentPage = finalUrl;
    await page2.goto(finalUrl, { waitUntil: 'load', timeout: 45_000 }).catch((e: Error) => errors.push(`${finalUrl}: ${e.message.split('\n')[0]}`));
    await page2.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});
    const knownCookies = new Set((await ctx2.cookies()).map(cookieKey));
    recorder.phase = 'after-reject';
    banner = await rejectConsent(page2, options.bannerWaitMs ?? 6000);
    if (banner.clicked) {
      await settle(page2, settleMs);
      for (const url of pages) await visit(page2, recorder, url, settleMs, errors);
      cookiesAfterReject = (await ctx2.cookies())
        .map(({ name, domain }) => ({ name, domain }))
        .filter((c) => !knownCookies.has(cookieKey(c)));
    } else {
      // Nothing to compare: drop what was recorded while searching.
      for (let i = recorder.requests.length - 1; i >= 0; i--) {
        if (recorder.requests[i]!.phase === 'after-reject') recorder.requests.splice(i, 1);
      }
    }
    recorder.phase = null;
    await ctx2.close();
  } finally {
    if (!options.browser) await browser.close();
  }

  return {
    tool: 'website-pruefstand dsgvo',
    scannedAt: new Date().toISOString(),
    startUrl: start.toString(),
    finalUrl,
    pages,
    banner,
    findings: buildFindings(recorder.requests, isFirstParty),
    cookies: {
      beforeConsent: cookiesBefore.map((c) => classifyCookie(c, isFirstParty)),
      afterReject: cookiesAfterReject.map((c) => classifyCookie(c, isFirstParty)),
    },
    errors,
  };
}
