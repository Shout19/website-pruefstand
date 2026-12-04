import { describe, expect, it } from 'vitest';
import { isRejectLabel } from '../src/dsgvo/banner.ts';
import { describeConsentMode, fontsFromMaps } from '../src/dsgvo/report.ts';
import { classifyCookie } from '../src/dsgvo/cookies.ts';
import { findProvider, severityOf } from '../src/dsgvo/providers.ts';
import { buildFindings, pickLinks, registrableDomain, type Finding, type RecordedRequest, type ScanResult } from '../src/dsgvo/scan.ts';

describe('findProvider', () => {
  it.each([
    ['https://fonts.googleapis.com/css2?family=Roboto', 'google-fonts', 'critical'],
    ['https://fonts.gstatic.com/s/roboto/v30/a.woff2', 'google-fonts', 'critical'],
    ['https://www.google.com/maps/embed?pb=1', 'google-maps', 'critical'],
    ['https://places.googleapis.com/v1/places', 'google-maps', 'critical'],
    ['https://stats.example.net/piwik.js', 'matomo', 'critical'],
    ['https://stats.example.org/matomo.php?idsite=1', 'matomo', 'critical'],
    ['https://browser.sentry-cdn.com/7.0/bundle.min.js', 'sentry', 'review'],
    ['https://u.jimcdn.com/cms/o/x.css', 'jimdo', 'info'],
    ['https://at.prod.jimdo.systems/collect', 'jimdo-stats', 'review'],
    ['https://engage.wixapps.net/x', 'wix', 'info'],
    ['https://www.google.com/recaptcha/api.js', 'recaptcha', 'review'],
    ['https://www.facebook.com/tr?id=1&ev=PageView', 'meta-pixel', 'critical'],
    ['https://region1.google-analytics.com/g/collect', 'google-analytics', 'critical'],
    ['https://i.ytimg.com/vi/x/hqdefault.jpg', 'youtube', 'critical'],
    ['https://consent.cookiebot.com/uc.js', 'cookiebot', 'info'],
    ['https://www.google.com/g/collect?v=2', 'google-analytics', 'critical'],
    ['https://www.google.com/ccm/collect?en=page_view', 'google-ads', 'critical'],
    ['https://fonts.bunny.net/css?family=inter', 'bunny-fonts', 'review'],
  ])('%s -> %s', (url, id, severity) => {
    const provider = findProvider(new URL(url));
    expect(provider?.id).toBe(id);
    expect(severityOf(provider)).toBe(severity);
  });

  it('does not match look-alike hosts', () => {
    expect(findProvider(new URL('https://notyoutube.com/x'))).toBeUndefined();
    expect(findProvider(new URL('https://www.google.com/search?q=x'))).toBeUndefined();
  });

  it('rates unknown hosts as review', () => {
    expect(severityOf(undefined)).toBe('review');
  });
});

describe('isRejectLabel', () => {
  it.each([
    'Ablehnen',
    'Alle ablehnen',
    'Optionale Cookies ablehnen',
    'Nur notwendige Cookies',
    'Nur essenzielle Cookies akzeptieren',
    'Nur technisch notwendige',
    'Reject all',
    'Decline',
    'Only necessary cookies',
    'Accept only essential cookies',
    'Continue without accepting',
  ])('accepts "%s"', (label) => expect(isRejectLabel(label)).toBe(true));

  it.each(['Alle akzeptieren', 'Einstellungen', 'Accept all', 'Mehr erfahren', 'Datenschutz', ''])(
    'rejects "%s"',
    (label) => expect(isRejectLabel(label)).toBe(false),
  );
});

describe('classifyCookie', () => {
  const firstParty = (host: string) => registrableDomain(host) === 'example.de';

  it('recognises tracking cookies on the own domain', () => {
    const c = classifyCookie({ name: '_ga_ABC123', domain: '.example.de' }, firstParty);
    expect(c).toMatchObject({ label: 'Google Analytics', severity: 'critical', thirdParty: false });
  });

  it('marks unknown third-party cookies for review', () => {
    const c = classifyCookie({ name: 'xyz', domain: '.tracker.example.com' }, firstParty);
    expect(c).toMatchObject({ category: 'unknown', severity: 'review', thirdParty: true });
  });
});

describe('pickLinks', () => {
  const start = new URL('https://www.example.de/');

  it('keeps same-host pages, prefers legal and contact pages, skips files', () => {
    const links = pickLinks(
      [
        '/leistungen',
        'https://www.example.de/kontakt#form',
        'https://other.de/kontakt',
        '/flyer.pdf',
        'mailto:info@example.de',
        '/impressum',
        '/',
        '/leistungen',
      ],
      start,
      10,
    );
    expect(links).toEqual([
      'https://www.example.de/kontakt',
      'https://www.example.de/impressum',
      'https://www.example.de/leistungen',
    ]);
  });

  it('respects the limit', () => {
    expect(pickLinks(['/a', '/b', '/c'], start, 2)).toHaveLength(2);
    expect(pickLinks(['/a'], start, 0)).toHaveLength(0);
  });
});

describe('buildFindings', () => {
  it('groups by provider and phase and ignores first-party requests', () => {
    const req = (url: string, phase: RecordedRequest['phase'], page = 'https://example.de/'): RecordedRequest => ({
      url,
      host: new URL(url).hostname,
      resourceType: 'script',
      page,
      phase,
    });
    const findings = buildFindings(
      [
        req('https://example.de/app.js', 'before-consent'),
        req('https://cdn.example.de/img.png', 'before-consent'),
        req('https://fonts.googleapis.com/css', 'before-consent'),
        req('https://fonts.gstatic.com/a.woff2', 'before-consent', 'https://example.de/kontakt'),
        req('https://fonts.gstatic.com/a.woff2', 'after-reject'),
        req('https://weird-tracker.io/p.gif', 'before-consent'),
        req('https://www.google-analytics.com/g/collect?v=2&gcs=G100', 'after-reject'),
        req('https://www.google-analytics.com/g/collect?v=2&gcs=G111', 'after-reject'),
        req('https://www.google-analytics.com/g/collect?v=2&gcs=G100', 'after-reject'),
      ],
      (host) => registrableDomain(host) === 'example.de',
    );
    expect(findings.map((f) => [f.phase, f.key, f.requests])).toEqual([
      ['after-reject', 'google-analytics', 3],
      ['before-consent', 'google-fonts', 2],
      ['after-reject', 'google-fonts', 1],
      ['before-consent', 'weird-tracker.io', 1],
    ]);
    expect(findings[1]!.hosts).toEqual(['fonts.googleapis.com', 'fonts.gstatic.com']);
    expect(findings[1]!.pages).toEqual(['https://example.de/', 'https://example.de/kontakt']);
    expect(findings[0]!.consentMode).toEqual(['G100', 'G111']);
  });
});

describe('fontsFromMaps', () => {
  const finding = (key: string, pages: string[]) =>
    ({ key, pages, provider: key, category: 'maps', severity: 'critical', phase: 'before-consent', hosts: [], requests: 1, example: '', consentMode: [] }) as Finding;
  const result = (findings: Finding[]) => ({ findings }) as ScanResult;

  it('is true when fonts only load on map pages', () => {
    expect(fontsFromMaps(result([finding('google-fonts', ['/kontakt']), finding('google-maps', ['/kontakt'])]))).toBe(true);
  });

  it('is false when fonts also load elsewhere or there is no map', () => {
    expect(fontsFromMaps(result([finding('google-fonts', ['/', '/kontakt']), finding('google-maps', ['/kontakt'])]))).toBe(false);
    expect(fontsFromMaps(result([finding('google-fonts', ['/'])]))).toBe(false);
  });
});

describe('describeConsentMode', () => {
  it('distinguishes denied from granted states', () => {
    expect(describeConsentMode([])).toBe('');
    expect(describeConsentMode(['G100'])).toContain('abgelehnt');
    expect(describeConsentMode(['G100', 'G101'])).toContain('meldet Zustimmung (G101)');
  });
});
