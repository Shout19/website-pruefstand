import type { Frame, Locator, Page } from 'playwright-core';

export interface BannerResult {
  clicked: boolean;
  /** How the button was found. */
  method?: 'cmp-selector' | 'button-text';
  /** Consent tool, if a known selector matched. */
  cmp?: string;
  /** Visible text of the clicked button. */
  buttonText?: string;
  /** Frame URL, if the button was inside an iframe. */
  frameUrl?: string;
  /** Consent tool found in the page even though no button could be clicked. */
  detectedCmp?: string;
}

// Root elements of common consent tools. Present even if the banner is hidden.
export const CMP_ROOTS: { cmp: string; selector: string }[] = [
  { cmp: 'Cookiebot', selector: '#CybotCookiebotDialog' },
  { cmp: 'Usercentrics', selector: '#usercentrics-cmp-ui, #usercentrics-root' },
  { cmp: 'OneTrust', selector: '#onetrust-consent-sdk' },
  { cmp: 'Borlabs Cookie', selector: '#BorlabsCookieBox, #BorlabsCookieBoxWrap' },
  { cmp: 'Complianz', selector: '#cmplz-cookiebanner-container' },
  { cmp: 'CookieYes', selector: '.cky-consent-container' },
  { cmp: 'Real Cookie Banner', selector: '[id^="real-cookie-banner"]' },
  { cmp: 'Klaro', selector: '#klaro' },
  { cmp: 'consentmanager', selector: '#cmpbox' },
  { cmp: 'iubenda', selector: '#iubenda-cs-banner' },
  { cmp: 'Didomi', selector: '#didomi-host' },
  { cmp: 'Shopify', selector: '#shopify-pc__banner' },
];

async function detectCmp(page: Page): Promise<string | undefined> {
  for (const frame of page.frames()) {
    for (const { cmp, selector } of CMP_ROOTS) {
      if ((await frame.locator(selector).count().catch(() => 0)) > 0) return cmp;
    }
  }
  return undefined;
}

// Reject buttons of common consent tools. Playwright CSS selectors also look
// inside open shadow roots, which some tools (e.g. Usercentrics) use.
export const CMP_REJECT_SELECTORS: { cmp: string; selector: string }[] = [
  { cmp: 'Cookiebot', selector: '#CybotCookiebotDialogBodyButtonDecline' },
  { cmp: 'Usercentrics', selector: '[data-testid="uc-deny-all-button"]' },
  { cmp: 'OneTrust', selector: '#onetrust-reject-all-handler' },
  { cmp: 'Complianz', selector: '.cmplz-btn.cmplz-deny' },
  { cmp: 'CookieYes', selector: '.cky-btn-reject' },
  { cmp: 'Klaro', selector: '.cm-btn-decline, .cn-decline' },
  { cmp: 'consentmanager', selector: '.cmpboxbtnno' },
  { cmp: 'iubenda', selector: '.iubenda-cs-reject-btn' },
  { cmp: 'Didomi', selector: '#didomi-notice-disagree-button' },
  { cmp: 'Shopify', selector: '#shopify-pc__banner__btn-decline' },
];

const REJECT_PATTERNS: RegExp[] = [
  // German: "Ablehnen", "Alle ablehnen", "Optionale Cookies ablehnen", "Verweigern"
  /^((alle|optionale|nicht notwendige|nicht erforderliche|cookies|alle cookies)\s+)*(ablehnen|verweigern)$/,
  // German: "Nur notwendige", "Nur essenzielle Cookies akzeptieren"
  /^nur\s+(die\s+)?(technisch\s+)?(notwendigen?|essenziellen?|essentiellen?|erforderlichen?)(\s+cookies)?(\s+(akzeptieren|zulassen|erlauben|verwenden|speichern))?$/,
  /^(nicht\s+zustimmen|ohne\s+(zustimmung|einwilligung)\s+fortfahren)$/,
  // English: "Reject", "Reject all", "Decline optional cookies", "Deny"
  /^(reject|decline|deny|refuse)(\s+(all|optional|non-essential|unnecessary))?(\s+cookies)?$/,
  /^(accept\s+|allow\s+|use\s+)?(only\s+)?(strictly\s+)?(necessary|essential|required)(\s+cookies)?(\s+only)?$/,
  /^continue\s+without\s+(accepting|consent|agreeing)$/,
];

export function isRejectLabel(text: string): boolean {
  const normalized = text.replace(/\s+/g, ' ').trim().toLowerCase();
  if (normalized.length === 0 || normalized.length > 60) return false;
  return REJECT_PATTERNS.some((re) => re.test(normalized));
}

async function firstVisible(locator: Locator): Promise<Locator | undefined> {
  const count = await locator.count().catch(() => 0);
  for (let i = 0; i < count; i++) {
    const item = locator.nth(i);
    if (await item.isVisible().catch(() => false)) return item;
  }
  return undefined;
}

async function findInFrame(frame: Frame): Promise<{ locator: Locator; result: BannerResult } | undefined> {
  for (const { cmp, selector } of CMP_REJECT_SELECTORS) {
    const hit = await firstVisible(frame.locator(selector));
    if (hit) {
      const buttonText = (await hit.innerText().catch(() => '')).trim();
      return { locator: hit, result: { clicked: false, method: 'cmp-selector', cmp, buttonText } };
    }
  }
  for (const role of ['button', 'link'] as const) {
    const candidates = frame.getByRole(role);
    const count = await candidates.count().catch(() => 0);
    for (let i = 0; i < count && i < 300; i++) {
      const item = candidates.nth(i);
      const text = (await item.innerText({ timeout: 1000 }).catch(() => '')).trim();
      const label = text || (await item.getAttribute('aria-label').catch(() => null)) || '';
      if (!isRejectLabel(label)) continue;
      if (!(await item.isVisible().catch(() => false))) continue;
      return { locator: item, result: { clicked: false, method: 'button-text', buttonText: label } };
    }
  }
  return undefined;
}

/**
 * Looks for a reject button in the page and all frames and clicks it.
 * Consent tools often load late, so it retries for a few seconds.
 */
export async function rejectConsent(page: Page, waitMs = 6000): Promise<BannerResult> {
  const deadline = Date.now() + waitMs;
  do {
    for (const frame of page.frames()) {
      const found = await findInFrame(frame);
      if (!found) continue;
      try {
        await found.locator.click({ timeout: 5000 });
      } catch {
        continue;
      }
      return {
        ...found.result,
        clicked: true,
        frameUrl: frame === page.mainFrame() ? undefined : frame.url(),
      };
    }
    await page.waitForTimeout(500);
  } while (Date.now() < deadline);
  return { clicked: false, detectedCmp: await detectCmp(page) };
}
