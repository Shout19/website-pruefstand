#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { hasCritical, renderMarkdown } from './dsgvo/report.ts';
import { scanDsgvo } from './dsgvo/scan.ts';

const USAGE = `Usage: pruefstand dsgvo <url> [options]

Loads a website like a first-time visitor and records every request to
third-party servers, before consent and after clicking "reject".

Options:
  --pages <n>        pages to check, start page included (default 5)
  --out <dir>        folder for the report (default ./berichte)
  --chromium <path>  Chromium or Chrome binary (default: system install)
  --stdout           print the Markdown report instead of writing files
  -h, --help         show this help

Exit codes: 0 nothing critical, 2 critical findings, 1 error.`;

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      pages: { type: 'string', default: '5' },
      out: { type: 'string', default: 'berichte' },
      chromium: { type: 'string' },
      stdout: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  const [command, target] = positionals;
  if (values.help || command !== 'dsgvo' || !target) {
    console.log(USAGE);
    return values.help ? 0 : 1;
  }

  const url = /^https?:\/\//.test(target) ? target : `https://${target}`;
  const maxPages = Number.parseInt(values.pages, 10);
  if (!Number.isFinite(maxPages) || maxPages < 1) {
    console.error('--pages must be a number of at least 1');
    return 1;
  }

  console.error(`Checking ${url} (${maxPages} pages per phase) ...`);
  const result = await scanDsgvo({ url, maxPages, chromiumPath: values.chromium });
  const markdown = renderMarkdown(result);

  if (values.stdout) {
    console.log(markdown);
  } else {
    const host = new URL(result.finalUrl).hostname;
    const stamp = result.scannedAt.slice(0, 16).replace(/[:T]/g, '-');
    const base = join(values.out, `${host}-${stamp}`);
    await mkdir(values.out, { recursive: true });
    await writeFile(`${base}.md`, markdown);
    await writeFile(`${base}.json`, JSON.stringify(result, null, 2));
    console.error(`Report: ${base}.md`);
  }
  return hasCritical(result) ? 2 : 0;
}

main().then(
  (code) => process.exit(code),
  (error: Error) => {
    console.error(error.message);
    process.exit(1);
  },
);
