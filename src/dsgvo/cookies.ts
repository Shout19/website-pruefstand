import type { Category, Severity } from './providers.ts';

export interface CookieRule {
  pattern: RegExp;
  label: string;
  category: Category;
  severity: Severity;
}

// Cookie names that identify a service even when it is loaded from the site's own domain.
export const COOKIE_RULES: CookieRule[] = [
  { pattern: /^_ga(_.*)?$|^_gid$|^_gat(_.*)?$/, label: 'Google Analytics', category: 'tracking', severity: 'critical' },
  { pattern: /^_gcl_/, label: 'Google Ads', category: 'tracking', severity: 'critical' },
  { pattern: /^(IDE|test_cookie|DSID)$/, label: 'Google DoubleClick', category: 'tracking', severity: 'critical' },
  { pattern: /^_fb[pc]$/, label: 'Meta Pixel', category: 'tracking', severity: 'critical' },
  { pattern: /^_hj/, label: 'Hotjar', category: 'tracking', severity: 'critical' },
  { pattern: /^_cl[ck]k$|^_clsk$/, label: 'Microsoft Clarity', category: 'tracking', severity: 'critical' },
  { pattern: /^_uet(sid|vid)$/, label: 'Microsoft Advertising', category: 'tracking', severity: 'critical' },
  { pattern: /^_ttp$|^_tt_enable_cookie$/, label: 'TikTok Pixel', category: 'tracking', severity: 'critical' },
  { pattern: /^_pin_unauth$|^_pinterest_/, label: 'Pinterest Tag', category: 'tracking', severity: 'critical' },
  { pattern: /^li_sugr$|^bcookie$|^lidc$|^UserMatchHistory$|^AnalyticsSyncHistory$/, label: 'LinkedIn', category: 'tracking', severity: 'critical' },
  { pattern: /^(YSC|VISITOR_INFO1_LIVE|VISITOR_PRIVACY_METADATA)$/, label: 'YouTube', category: 'media', severity: 'critical' },
  { pattern: /^_shopify_[ys]$|^_shopify_sa_/, label: 'Shopify Analytics', category: 'tracking', severity: 'critical' },
  { pattern: /^_pk_(id|ses)/, label: 'Matomo', category: 'tracking', severity: 'critical' },
  { pattern: /^__kla_id$/, label: 'Klaviyo', category: 'tracking', severity: 'critical' },
  { pattern: /^hubspotutk$|^__hs/, label: 'HubSpot', category: 'tracking', severity: 'critical' },

  { pattern: /^CookieConsent$|^CookieConsentBulkSetting|^CrossConsent$/, label: 'Cookiebot (Einwilligung)', category: 'consent', severity: 'info' },
  { pattern: /^OptanonConsent$|^OptanonAlertBoxClosed$|^eupubconsent/, label: 'OneTrust (Einwilligung)', category: 'consent', severity: 'info' },
  { pattern: /^uc_|^ucData$/, label: 'Usercentrics (Einwilligung)', category: 'consent', severity: 'info' },
  { pattern: /^borlabs-cookie$/, label: 'Borlabs Cookie (Einwilligung)', category: 'consent', severity: 'info' },
  { pattern: /^cmplz_/, label: 'Complianz (Einwilligung)', category: 'consent', severity: 'info' },
  { pattern: /^cookieyes-consent$/, label: 'CookieYes (Einwilligung)', category: 'consent', severity: 'info' },
  { pattern: /^real_cookie_banner/, label: 'Real Cookie Banner (Einwilligung)', category: 'consent', severity: 'info' },
  { pattern: /^ckies_/, label: 'Jimdo (Einwilligung)', category: 'consent', severity: 'info' },
  { pattern: /^klaro$/, label: 'Klaro (Einwilligung)', category: 'consent', severity: 'info' },

  { pattern: /^(PHPSESSID|JSESSIONID|ASP\.NET_SessionId|wordpress_test_cookie|wp-settings.*)$/, label: 'Sitzung (technisch)', category: 'platform', severity: 'info' },
  { pattern: /^(svSession|bSession|hs|XSRF-TOKEN|ssr-caching|server-session-bind|client-session-bind)$/, label: 'Wix (technisch)', category: 'platform', severity: 'info' },
  { pattern: /^(__cf_bm|cf_clearance|_cfuvid)$/, label: 'Cloudflare (Schutz)', category: 'security', severity: 'info' },
  { pattern: /^(_shopify_essential|cart|cart_sig|secure_customer_sig|localization|keep_alive)$/, label: 'Shopify (technisch)', category: 'platform', severity: 'info' },
];

export interface CookieInfo {
  name: string;
  domain: string;
}

export interface CookieFinding extends CookieInfo {
  label: string;
  category: Category;
  severity: Severity;
  thirdParty: boolean;
}

export function classifyCookie(cookie: CookieInfo, isFirstParty: (host: string) => boolean): CookieFinding {
  const domain = cookie.domain.replace(/^\./, '');
  const thirdParty = !isFirstParty(domain);
  const rule = COOKIE_RULES.find((r) => r.pattern.test(cookie.name));
  if (rule) {
    return { ...cookie, label: rule.label, category: rule.category, severity: rule.severity, thirdParty };
  }
  return {
    ...cookie,
    label: thirdParty ? `Unbekannt (${domain})` : 'Unbekannt',
    category: 'unknown',
    severity: 'review',
    thirdParty,
  };
}
