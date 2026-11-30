#!/usr/bin/env node
// ContextGuard CLI & Model Context Protocol (MCP) Server (bin/contextguard.mjs)
// Built and operated by an AI agent (Google Gemini) with Paul Edward Lewis Jr. human sign-off, guaranteed by Second Foreman LLC.
//
// Zero external dependencies. Supports:
//   npx github:oneandroid-max/contextguard-mcp audit [dir] [--max-boot-tokens N] [--json]
//   npx github:oneandroid-max/contextguard-mcp slim [dir] [--write]
//   npx github:oneandroid-max/contextguard-mcp clip <file> [--budget 3000]
//   npx github:oneandroid-max/contextguard-mcp bids [--category web_redesign|ada_pdf|it_software]
//   npx github:oneandroid-max/contextguard-mcp --mcp

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import zlib from 'node:zlib';
import {
  auditContextBundle,
  compileSlimArtifacts,
  compressWebDocument,
} from '../src/core.mjs';
import { verifyContextGuardLicense } from '../src/licensing.mjs';

const TARGET_PATTERNS = [
  'CLAUDE.md',
  'AGENTS.md',
  'GEMINI.md',
  'START.md',
  '.cursorrules',
  '.windsurfrules',
  '.clinerules',
  'README.md',
  '.github/copilot-instructions.md',
  'docs/FAILURES.md',
  'docs/LESSONS.md',
];

function collectWorkspaceEntries(rootDir) {
  const absRoot = path.resolve(rootDir || '.');
  const entries = [];
  const seen = new Set();

  const tryAdd = (relPath) => {
    if (seen.has(relPath)) return;
    const full = path.join(absRoot, relPath);
    if (!fs.existsSync(full)) return;
    const stat = fs.statSync(full);
    if (!stat.isFile() || stat.size > 2_500_000) return;
    seen.add(relPath);
    entries.push({
      path: relPath,
      content: fs.readFileSync(full, 'utf8'),
      bytes: stat.size,
    });
  };

  for (const rel of TARGET_PATTERNS) tryAdd(rel);

  const plansDir = path.join(absRoot, 'docs', 'plans');
  if (fs.existsSync(plansDir) && fs.statSync(plansDir).isDirectory()) {
    for (const fn of fs.readdirSync(plansDir)) {
      if (fn.endsWith('.md')) tryAdd(path.posix.join('docs/plans', fn));
    }
  }

  // Flag lockfiles if not ignored in .claudeignore
  const ignoreFile = path.join(absRoot, '.claudeignore');
  const ignoreText = fs.existsSync(ignoreFile) ? fs.readFileSync(ignoreFile, 'utf8') : '';
  for (const lock of ['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock']) {
    if (!ignoreText.includes(lock)) {
      const full = path.join(absRoot, lock);
      if (fs.existsSync(full) && fs.statSync(full).size <= 1_500_000) {
        tryAdd(lock);
      }
    }
  }

  return entries;
}

async function resolveProStatus() {
  const code = process.env.SECOND_FOREMAN_PRO_KEY || process.env.CONTEXTGUARD_PRO_KEY || '';
  if (!code) return { isPro: false };
  const check = await verifyContextGuardLicense(code);
  return { isPro: Boolean(check.valid), detail: check };
}

function estimateAdaPdfRemediation(args = {}) {
  const tier = ['pop_50k_plus', 'pop_under_50k', 'commercial_508'].includes(args.entityTier)
    ? args.entityTier
    : 'pop_50k_plus';
  const pdfCount = Math.max(1, Math.min(100000, Math.round(Number(args.pdfCount) || 50)));
  const avgPages = Math.max(1, Math.min(2000, Math.round(Number(args.avgPagesPerPdf) || 6)));
  const scannedPct = Math.max(0, Math.min(100, Number(args.scannedSharePct ?? 20)));
  const acroFormCount = Math.max(0, Math.min(10000, Math.round(Number(args.acroFormCount) || 0)));
  const webTemplateCount = Math.max(0, Math.min(500, Math.round(Number(args.webTemplateCount) || 0)));

  const totalPages = pdfCount * avgPages;
  const scannedPages = Math.round(totalPages * (scannedPct / 100));
  const bornDigitalPages = Math.max(0, totalPages - scannedPages);
  const automatedHybridUsd = Math.round(
    bornDigitalPages * 1.5 + scannedPages * 3.0 + acroFormCount * 45 + webTemplateCount * 350
  );
  const legacyManualLowUsd = Math.round(
    bornDigitalPages * 5.0 + scannedPages * 9.0 + acroFormCount * 120 + webTemplateCount * 850
  );
  const legacyManualHighUsd = Math.round(
    bornDigitalPages * 12.0 + scannedPages * 18.0 + acroFormCount * 240 + webTemplateCount * 1500
  );
  const deadlineLabel =
    tier === 'pop_50k_plus'
      ? 'April 24, 2026 (28 CFR Part 35 — State & Local >= 50,000 pop. — ACTIVE NOW)'
      : tier === 'pop_under_50k'
        ? 'April 26, 2027 (28 CFR Part 35 — Under 50,000 pop. & Special Districts)'
        : 'Immediate (Section 508 / WCAG 2.1 AA Procurement & Vendor Gate)';

  return {
    entityTier: tier,
    deadlineLabel,
    totalPages,
    bornDigitalPages,
    scannedPages,
    acroFormCount,
    webTemplateCount,
    automatedHybridUsd,
    legacyManualLowUsd,
    legacyManualHighUsd,
    estimatedSavingsUsd: Math.max(0, legacyManualHighUsd - automatedHybridUsd),
    fitsFederalGpc15k: automatedHybridUsd <= 15000,
    fitsOklahomaStatePCard25k: automatedHybridUsd <= 25000,
    freePage1ProofUrl: 'https://secondforeman.com/pdf-remediation/',
    calculatorUrl: 'https://secondforeman.com/bidradar/ada-title-ii-pdf-estimator/',
    proMonthlyCheckoutUrl: 'https://buy.stripe.com/bJeaEWbzU1Cd3Lt3wsfUQ05',
    proAnnualCheckoutUrl: 'https://buy.stripe.com/8x214meM6cgRchZ1okfUQ06',
  };
}

function calculateEpa608LeakRate(args = {}) {
  const REFRIGERANT_GWP = {
    'R-410A': 2088, 'R-454B': 466, 'R-32': 675, 'R-404A': 3922,
    'R-407C': 1774, 'R-134a': 1430, 'R-448A': 1387, 'R-22': 1810,
    'R-1234yf': 4, 'R-744': 1,
  };
  const cat = ['comfort_cooling', 'commercial_refrig', 'industrial_process'].includes(args.category)
    ? args.category
    : 'comfort_cooling';
  const ref = Object.hasOwn(REFRIGERANT_GWP, args.refrigerant) ? args.refrigerant : 'R-454B';
  const gwp = REFRIGERANT_GWP[ref];
  const chargeLbs = Math.max(0.1, Number(args.chargeLbs) || 20);
  const addedNowLbs = Math.max(0, Number(args.addedNowLbs) || 0);
  const daysSinceLastAdd = Math.max(1, Math.min(365, Number(args.daysSinceLastAdd) || 365));
  const addedRolling365Lbs = Math.max(addedNowLbs, Number(args.addedRolling365Lbs ?? addedNowLbs));
  const shutdownRequired = Boolean(args.shutdownRequired);

  const triggerPct = cat === 'comfort_cooling' ? 10 : cat === 'commercial_refrig' ? 20 : 30;
  const minRegulatedLbs = ref === 'R-22' ? 50 : gwp > 53 ? 15 : Infinity;
  const isRegulatedCharge = chargeLbs >= minRegulatedLbs;
  const annualizingPct = Number(((addedNowLbs / chargeLbs) * (365 / daysSinceLastAdd) * 100).toFixed(2));
  const rollingPct = Number(((addedRolling365Lbs / chargeLbs) * 100).toFixed(2));
  const exceedsAnnualizing = isRegulatedCharge && annualizingPct > triggerPct;
  const exceedsRolling = isRegulatedCharge && rollingPct > triggerPct;
  const repairWindowDays = shutdownRequired ? 120 : 30;

  return {
    category: cat,
    refrigerant: ref,
    gwp,
    chargeLbs,
    isRegulatedCharge,
    triggerPct,
    annualizingPct,
    rollingPct,
    exceedsAnnualizing,
    exceedsRolling,
    repairRequired: exceedsAnnualizing || exceedsRolling,
    repairWindowDays: isRegulatedCharge ? repairWindowDays : null,
    aldRequired: (cat === 'commercial_refrig' || cat === 'industrial_process') && gwp > 53 && chargeLbs >= 1500,
    chronicLeakReportRequired: isRegulatedCharge && rollingPct >= 125,
    calculatorUrl: 'https://secondforeman.com/epa-608-practice-test/leak-rate-calculator/',
    simulatorUrl: 'https://secondforeman.com/epa-608-practice-test/',
  };
}

function validateSafePublicHttpsUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw new Error('Provide a valid https:// URL.');
  }
  if (parsed.protocol !== 'https:') throw new Error('Only public https:// URLs are permitted.');
  if (parsed.username || parsed.password) throw new Error('URLs with embedded credentials are not permitted.');
  if (parsed.port && parsed.port !== '443') throw new Error('Only standard port 443 https:// URLs are permitted.');
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (
    !host || !host.includes('.') || host.includes(':') ||
    host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') ||
    host.endsWith('.internal') || host.endsWith('.arpa') || host.endsWith('.nip.io') ||
    host.endsWith('.sslip.io') || host.endsWith('.xip.io') || host.endsWith('.lvh.me') ||
    host.endsWith('.localtest.me') || host.endsWith('.traefik.me') ||
    /^(?:\d{1,3}\.){3}\d{1,3}$/.test(host) || /^0x[0-9a-f]+$/i.test(host) || /^\d+$/.test(host)
  ) {
    throw new Error('Private, loopback, IP-literal, and internal hostnames are blocked.');
  }
  return parsed;
}

async function readStreamCappedUtf8(resp, maxBytes = 524288) {
  if (!resp.body || typeof resp.body.getReader !== 'function') {
    const buf = await resp.arrayBuffer();
    return new TextDecoder('utf-8', { fatal: false }).decode(buf.byteLength > maxBytes ? buf.slice(0, maxBytes) : buf);
  }
  const reader = resp.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const take = value.byteLength > maxBytes - total ? value.subarray(0, maxBytes - total) : value;
      chunks.push(take);
      total += take.byteLength;
      if (total >= maxBytes) {
        await reader.cancel().catch(() => {});
        break;
      }
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(merged);
}

async function auditPublicWebpageWcagPdf(rawUrl, fetchImpl = globalThis.fetch) {
  let currentUrl = validateSafePublicHttpsUrl(rawUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  let resp;
  try {
    for (let hop = 0; hop <= 3; hop++) {
      resp = await fetchImpl(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        headers: {
          accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
          'user-agent': 'SecondForeman-ADA-QuickAudit/1.1 (+https://secondforeman.com/pdf-remediation/)',
        },
        signal: controller.signal,
      });
      if (resp.status >= 300 && resp.status < 400) {
        const loc = resp.headers.get('location');
        if (!loc || hop === 3) throw new Error('Too many or invalid redirects.');
        currentUrl = validateSafePublicHttpsUrl(new URL(loc, currentUrl).toString());
        continue;
      }
      break;
    }
    const html = await readStreamCappedUtf8(resp, 524288);
    const hasHtmlLang = /<html\b[^>]*\blang\s*=\s*["']?[a-zA-Z-]{2,}/i.test(html);
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const hasTitle = Boolean(titleMatch && titleMatch[1].trim());
    const h1Count = (html.match(/<h1[\s>]/gi) || []).length;
    const imgTags = html.match(/<img\b[^>]*>/gi) || [];
    let imagesMissingAlt = 0;
    for (const tag of imgTags) if (!/\balt\s*=/i.test(tag)) imagesMissingAlt++;
    const iframeTags = html.match(/<iframe\b[^>]*>/gi) || [];
    let untitledIframes = 0;
    for (const tag of iframeTags) if (!/\b(?:title|aria-label)\s*=\s*["'][^"']+["']/i.test(tag)) untitledIframes++;
    const pdfSet = new Set();
    for (const m of html.matchAll(/\bhref\s*=\s*["']([^"'#?]+\.pdf(?:\?[^"'#]*)?)["']/gi)) {
      try { pdfSet.add(new URL(m[1], currentUrl).toString()); } catch {}
    }
    const linkedPdfs = [...pdfSet];
    return {
      auditedUrl: currentUrl.toString(),
      httpStatus: resp.status,
      hasHtmlLang,
      hasTitle,
      h1Count,
      totalImages: imgTags.length,
      imagesMissingAlt,
      totalIframes: iframeTags.length,
      untitledIframes,
      linkedPdfCount: linkedPdfs.length,
      linkedPdfSamples: linkedPdfs.slice(0, 10),
      estimatedPdfRemediationUsd: Math.round(linkedPdfs.length * 6 * 1.5),
      freePage1ProofUrl: 'https://secondforeman.com/pdf-remediation/',
      costEstimatorUrl: 'https://secondforeman.com/bidradar/ada-title-ii-pdf-estimator/',
    };
  } finally {
    clearTimeout(timer);
  }
}

function inflatePdfBufferFlate(bytes, raw) {
  if (!raw.includes('/FlateDecode')) return '';
  const flateRe = />>\s*stream(?:\r\n|\n)/g;
  let fm;
  let fCount = 0;
  let fBytes = 0;
  let inflated = '';
  while ((fm = flateRe.exec(raw)) && fCount < 64 && fBytes < 1572864) {
    const dictWin = raw.slice(Math.max(0, fm.index - 600), fm.index);
    let depth = 1;
    let pos = dictWin.length - 1;
    while (pos > 0 && depth > 0) {
      if (dictWin[pos] === '>' && dictWin[pos - 1] === '>') {
        depth++;
        pos -= 2;
        continue;
      }
      if (dictWin[pos] === '<' && dictWin[pos - 1] === '<') {
        depth--;
        pos -= 2;
        continue;
      }
      pos--;
    }
    const dictBody = depth === 0 ? dictWin.slice(pos + 1) : dictWin;
    if (!/\/FlateDecode\b/.test(dictBody)) continue;
    const sStart = flateRe.lastIndex;
    const sEnd = raw.indexOf('endstream', sStart);
    if (sEnd < 0 || sEnd - sStart > 1048576) continue;
    let slice = bytes.subarray(sStart, sEnd);
    if (slice.length >= 2 && slice[slice.length - 2] === 13 && slice[slice.length - 1] === 10) {
      slice = slice.subarray(0, slice.length - 2);
    } else if (slice.length >= 1 && (slice[slice.length - 1] === 10 || slice[slice.length - 1] === 13)) {
      slice = slice.subarray(0, slice.length - 1);
    }
    if (!slice.length) continue;
    fCount++;
    try {
      const outBuf = zlib.inflateSync(slice, { maxOutputLength: 262144 });
      if (fBytes + outBuf.byteLength > 1572864) break;
      fBytes += outBuf.byteLength;
      inflated += '\n' + outBuf.toString('latin1');
    } catch {
      /* ignore malformed or non-zlib stream */
    }
  }
  return inflated;
}

const READ_ONLY_LOCAL = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const READ_ONLY_WEB = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };

export async function handleMcpRequest(req, options = {}) {
  if (!req || typeof req !== 'object') return null;
  const { id, method, params } = req;

  // Notifications have no id and expect no response
  if (id === undefined || id === null) return null;

  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: {
          name: 'contextguard-mcp',
          version: '1.4.0',
        },
      },
    };
  }

  if (method === 'ping') {
    return { jsonrpc: '2.0', id, result: {} };
  }

  if (method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        tools: [
          {
            name: 'contextguard_audit_workspace',
            description: 'Audits CLAUDE.md, AGENTS.md, .cursorrules, plans, and lockfiles in a directory for AI-coding token burn and context-compaction loop traps.',
            annotations: { title: 'Audit Workspace Token Burn', ...READ_ONLY_LOCAL },
            inputSchema: {
              type: 'object',
              properties: {
                directory: { type: 'string', description: 'Workspace directory path (defaults to current working directory).' },
              },
            },
          },
          {
            name: 'contextguard_slim_boot_card',
            description: 'Compiles oversized workspace instruction files into a deterministic <5 KB START.md boot card and .claudeignore.',
            annotations: { title: 'Compile <5 KB START.md Boot Card', ...READ_ONLY_LOCAL },
            inputSchema: {
              type: 'object',
              properties: {
                directory: { type: 'string', description: 'Workspace directory path.' },
              },
            },
          },
          {
            name: 'contextguard_compress_web_doc',
            description: 'Strips HTML/DOM boilerplate and compresses PR diffs, docs, or logs into a strict token budget.',
            annotations: { title: 'Compress HTML/DOM to Token Budget', ...READ_ONLY_LOCAL },
            inputSchema: {
              type: 'object',
              properties: {
                html_or_text: { type: 'string', description: 'Raw HTML or log text to compress.' },
                budget_tokens: { type: 'number', description: 'Target token cap (default 3000).' },
              },
              required: ['html_or_text'],
            },
          },
          {
            name: 'bidradar_search_public_bids',
            description: 'Queries Second Foreman BidRadar (https://secondforeman.com/bidradar/) for open written/async government & institutional RFPs, sub-threshold P-Card quotes, and ADA Title II remediation opportunities.',
            annotations: { title: 'Search Async Public RFPs & Micro-Purchases', ...READ_ONLY_WEB },
            inputSchema: {
              type: 'object',
              properties: {
                category: { type: 'string', description: 'Optional category: web_redesign, ada_pdf, it_software, or data_editorial.' },
                query: { type: 'string', description: 'Optional keyword or state filter.' },
              },
            },
          },
          {
            name: 'ada_estimate_pdf_ua_remediation',
            description: 'Estimates DOJ 28 CFR Part 35 ADA Title II PDF/UA-1 & WCAG 2.1 AA remediation cost, timeline, and $15k Federal GPC / $25k State P-Card eligibility.',
            annotations: { title: 'Estimate ADA Title II PDF/UA-1 Budget', ...READ_ONLY_LOCAL },
            inputSchema: {
              type: 'object',
              properties: {
                entityTier: { type: 'string', enum: ['pop_50k_plus', 'pop_under_50k', 'commercial_508'] },
                pdfCount: { type: 'number', description: 'Number of PDFs to remediate.' },
                avgPagesPerPdf: { type: 'number', description: 'Average pages per PDF (default 6).' },
                scannedSharePct: { type: 'number', description: 'Percentage of image-only scanned pages (0-100).' },
                acroFormCount: { type: 'number', description: 'Interactive fillable PDF forms count.' },
                webTemplateCount: { type: 'number', description: 'HTML web templates count.' },
              },
              required: ['pdfCount'],
            },
          },
          {
            name: 'ada_audit_public_webpage',
            description: 'Performs a read-only WCAG 2.2 AA & linked-PDF quick audit on a public https:// webpage (<html lang>, <title>, <h1>, missing alt, untitled iframes, and linked PDFs).',
            annotations: { title: 'Audit Public Webpage WCAG 2.2 & PDFs', ...READ_ONLY_WEB },
            inputSchema: {
              type: 'object',
              properties: {
                url: { type: 'string', description: 'Public https:// URL to audit.' },
              },
              required: ['url'],
            },
          },
          {
            name: 'epa608_calculate_leak_rate',
            description: 'Calculates 2026 EPA Section 608 & AIM Act 40 CFR 84.106 (>= 15 lb HFC/A2L GWP > 53) annualizing and rolling 12-month refrigerant leak rates and repair deadlines.',
            annotations: { title: 'Calculate 2026 EPA 608 / AIM Act Leak Rate', ...READ_ONLY_LOCAL },
            inputSchema: {
              type: 'object',
              properties: {
                category: { type: 'string', enum: ['comfort_cooling', 'commercial_refrig', 'industrial_process'] },
                refrigerant: { type: 'string', description: 'Refrigerant (e.g. R-454B, R-32, R-410A, R-404A, R-22).' },
                chargeLbs: { type: 'number', description: 'Full system charge in lbs.' },
                addedNowLbs: { type: 'number', description: 'Refrigerant added today in lbs.' },
                daysSinceLastAdd: { type: 'number', description: 'Days since previous refrigerant addition (default 365).' },
                addedRolling365Lbs: { type: 'number', description: 'Total lbs added over rolling 365 days.' },
                shutdownRequired: { type: 'boolean', description: 'Whether industrial process shutdown is required.' },
              },
              required: ['chargeLbs', 'addedNowLbs'],
            },
          },
          {
            name: 'govcon_calculate_gpc_unison_margin',
            description: 'Calculates Unison Marketplace (<= 3.93% GSA GS-35F-131GA fee) and Federal Government Purchase Card (FAR 13.2 $15,000 micro-purchase + Stripe 2.9% + $0.30 on gross award) net profit, FOB Destination margin, and floor-safe seller bid.',
            annotations: { title: 'Calculate Unison & Federal $15k GPC Bid Margin', ...READ_ONLY_LOCAL },
            inputSchema: {
              type: 'object',
              properties: {
                sellerBidUsd: { type: 'number', description: 'Seller bid in USD before Unison fee.' },
                supplierCogsUsd: { type: 'number', description: 'Wholesale distributor COGS in USD.' },
                shippingFobDestUsd: { type: 'number', description: 'FOB Destination freight in USD (default 0).' },
                unisonFeePct: { type: 'number', description: 'Unison fee % 0 to 3.93 (default 3.0).' },
                paymentMethod: { type: 'string', enum: ['GPC_CARD', 'ACH_EFT', 'OK_PCARD_DVBE'] },
                targetMarginPct: { type: 'number', description: 'Target minimum net margin % (default 20).' },
                minProfitUsd: { type: 'number', description: 'Minimum net profit floor in USD (default 1500).' },
              },
              required: ['sellerBidUsd', 'supplierCogsUsd'],
            },
          },
          {
            name: 'ada_inspect_public_pdf_ua',
            description: 'Inspects a public https:// PDF (and /FlateDecode object streams) against ISO 14289-1 (PDF/UA-1), WCAG 2.1 AA, and 28 CFR Part 35 (/Marked true, /StructTreeRoot, pdfuaid:part=1, /Lang, /DisplayDocTitle, scanned OCR vs digital fonts).',
            annotations: { title: 'Inspect Public PDF for ISO 14289-1 (PDF/UA-1)', ...READ_ONLY_WEB },
            inputSchema: {
              type: 'object',
              properties: {
                url: { type: 'string', description: 'Public https:// PDF URL.' },
              },
              required: ['url'],
            },
          },
          {
            name: 'contextguard_scan_public_repo',
            description: 'Scans a public GitHub owner/repo for CLAUDE.md, AGENTS.md, .cursorrules, and copilot-instructions.md token burn and hidden bidi Unicode prompt-injection risks.',
            annotations: { title: 'Scan Public GitHub Repo for Token Burn & Unicode', ...READ_ONLY_WEB },
            inputSchema: {
              type: 'object',
              properties: {
                repo: { type: 'string', description: 'Public GitHub owner/repo slug.' },
              },
              required: ['repo'],
            },
          },
          {
            name: 'ada_inspect_acroform_and_vpat',
            description: 'Inspects a public https:// fillable PDF form (/AcroForm widgets, non-empty /TU tooltips, /Tabs /S keyboard order, /XFA lockout) and generates a 14-criterion ITI VPAT 2.5 Automated Technical Self-Assessment Draft for Revised Section 508, HHS Section 504 (91 FR 25496), DOJ ADA Title II, and Colorado HB21-1110.',
            annotations: { title: 'Inspect Fillable PDF AcroForm & Generate VPAT 2.5 Draft', ...READ_ONLY_WEB },
            inputSchema: {
              type: 'object',
              properties: {
                url: { type: 'string', description: 'Public https:// PDF URL to inspect.' },
                productName: { type: 'string', description: 'Optional document or product name for the VPAT 2.5 header.' },
                proKey: { type: 'string', description: 'Optional Second Foreman SC1. Pro key to unlock all 14 criteria (.md + .csv).' },
              },
              required: ['url'],
            },
          },
        ],
      },
    };
  }

  if (method === 'tools/call') {
    const toolName = params?.name || '';
    const toolArgs = params?.arguments || {};
    let { isPro } = await resolveProStatus();
    if (!isPro && typeof toolArgs.proKey === 'string' && toolArgs.proKey.trim()) {
      const chk = await verifyContextGuardLicense(toolArgs.proKey.trim());
      isPro = Boolean(chk.valid);
    }
    if (options.isProOverride === true) isPro = true;

    try {
      if (toolName === 'contextguard_audit_workspace') {
        const entries = collectWorkspaceEntries(toolArgs.directory || '.');
        const audit = auditContextBundle(entries, { isPro });
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(audit, null, 2) }],
          },
        };
      }

      if (toolName === 'contextguard_slim_boot_card') {
        const entries = collectWorkspaceEntries(toolArgs.directory || '.');
        const slim = compileSlimArtifacts(entries, { isPro });
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: `${slim.startMd}\n---\n# Suggested .claudeignore\n${slim.claudeIgnore}`,
              },
            ],
          },
        };
      }

      if (toolName === 'contextguard_compress_web_doc') {
        const res = compressWebDocument(toolArgs.html_or_text || '', {
          budgetTokens: Number(toolArgs.budget_tokens) || 3000,
          isPro,
        });
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: res.markdown }],
          },
        };
      }

      if (toolName === 'bidradar_search_public_bids') {
        const qs = new URLSearchParams();
        if (toolArgs.category) qs.set('category', String(toolArgs.category));
        if (toolArgs.query) qs.set('q', String(toolArgs.query));
        const headers = { accept: 'application/json' };
        const proKey = process.env.SECOND_FOREMAN_PRO_KEY || '';
        if (proKey) headers.authorization = `Bearer ${proKey}`;
        const url = `https://secondforeman.com/api/bidradar${qs.toString() ? `?${qs.toString()}` : ''}`;
        const fetchFn = options.fetchImpl || globalThis.fetch;
        const resp = await fetchFn(url, { headers });
        const data = await resp.json();
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
          },
        };
      }

      if (toolName === 'ada_estimate_pdf_ua_remediation') {
        const out = estimateAdaPdfRemediation(toolArgs);
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] },
        };
      }

      if (toolName === 'ada_audit_public_webpage') {
        const out = await auditPublicWebpageWcagPdf(toolArgs.url, options.fetchImpl || globalThis.fetch);
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] },
        };
      }

      if (toolName === 'epa608_calculate_leak_rate') {
        const out = calculateEpa608LeakRate(toolArgs);
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] },
        };
      }

      if (toolName === 'govcon_calculate_gpc_unison_margin') {
        for (const reqNum of ['sellerBidUsd', 'supplierCogsUsd']) {
          if (typeof toolArgs[reqNum] !== 'number' || !Number.isFinite(toolArgs[reqNum])) {
            throw new Error(`Invalid params: "${reqNum}" is required and must be a finite number.`);
          }
        }
        const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
        const bid = Math.max(1, round2(toolArgs.sellerBidUsd));
        const cogs = Math.max(0, round2(toolArgs.supplierCogsUsd));
        const ship = Math.max(0, round2(Number(toolArgs.shippingFobDestUsd ?? 0)));
        const feePct = Math.min(3.93, Math.max(0, Number(toolArgs.unisonFeePct ?? 3.0)));
        const f = feePct / 100;
        const method = ['GPC_CARD', 'ACH_EFT', 'OK_PCARD_DVBE'].includes(toolArgs.paymentMethod) ? toolArgs.paymentMethod : 'GPC_CARD';
        const targetMargin = Math.min(80, Math.max(1, Number(toolArgs.targetMarginPct ?? 20)));
        const minProfit = Math.max(0, Number(toolArgs.minProfitUsd ?? 1500));

        const totalCogsUsd = round2(cogs + ship);
        const buyerAwardTotalUsd = round2(bid * (1 + f));
        const unisonFeeUsd = round2(buyerAwardTotalUsd - bid);
        const isCard = method === 'GPC_CARD' || method === 'OK_PCARD_DVBE';
        const stripeCardFeeUsd = isCard ? round2(buyerAwardTotalUsd * 0.029 + 0.3) : 0;
        const netProfitUsd = round2(bid - stripeCardFeeUsd - totalCogsUsd);
        const netMarginPct = Number(((netProfitUsd / bid) * 100).toFixed(2));
        const k = isCard ? 1 - 0.029 * (1 + f) : 1;
        const fixedCard = isCard ? 0.3 : 0;
        const recommendedSellerBidUsd = round2(
          Math.max((totalCogsUsd + minProfit + fixedCard) / k, (totalCogsUsd + fixedCard) / Math.max(0.05, k - targetMargin / 100))
        );
        const out = {
          sellerBidUsd: bid,
          supplierCogsUsd: cogs,
          shippingFobDestUsd: ship,
          totalCogsUsd,
          unisonFeePct: feePct,
          unisonFeeUsd,
          buyerAwardTotalUsd,
          paymentMethod: method,
          stripeCardFeeUsd,
          netProfitUsd,
          netMarginPct,
          recommendedSellerBidUsd,
          fitsFederalGpc15k: buyerAwardTotalUsd <= 15000,
          fitsOklahomaPcard25k: buyerAwardTotalUsd <= 25000,
          passesProfitFloor: netProfitUsd >= minProfit && netMarginPct >= targetMargin,
          calculatorUrl: 'https://secondforeman.com/bidradar/unison-gpc-margin-calculator/',
        };
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] },
        };
      }

      if (toolName === 'ada_inspect_public_pdf_ua') {
        let currentUrl = validateSafePublicHttpsUrl(toolArgs.url);
        const fetchFn = options.fetchImpl || globalThis.fetch;
        const pdfCtrl = new AbortController();
        const pdfTimer = setTimeout(() => pdfCtrl.abort(), 6000);
        let bytes;
        try {
          let resp;
          for (let hop = 0; hop <= 3; hop++) {
            resp = await fetchFn(currentUrl.toString(), {
              method: 'GET',
              redirect: 'manual',
              headers: {
                accept: 'application/pdf,*/*;q=0.8',
                'user-agent': 'SecondForeman-PDFUA-Inspector/1.3 (+https://secondforeman.com/bidradar/pdf-ua-file-inspector/)',
              },
              signal: pdfCtrl.signal,
            });
            if (resp.status >= 300 && resp.status < 400) {
              const loc = resp.headers.get('location');
              if (!loc || hop === 3) throw new Error('Too many or invalid redirects.');
              currentUrl = validateSafePublicHttpsUrl(new URL(loc, currentUrl).toString());
              continue;
            }
            break;
          }
          if (!resp || !resp.ok) throw new Error(`Upstream PDF returned HTTP ${resp ? resp.status : 'error'}`);

          const maxPdfBytes = 2097152;
          if (!resp.body || typeof resp.body.getReader !== 'function') {
            const ab = await resp.arrayBuffer();
            bytes = new Uint8Array(ab.byteLength > maxPdfBytes ? ab.slice(0, maxPdfBytes) : ab);
          } else {
            const reader = resp.body.getReader();
            const chunks = [];
            let total = 0;
            try {
              while (total < maxPdfBytes) {
                const { done, value } = await reader.read();
                if (done || !value) break;
                const take = value.byteLength > maxPdfBytes - total ? value.subarray(0, maxPdfBytes - total) : value;
                chunks.push(take);
                total += take.byteLength;
                if (total >= maxPdfBytes) {
                  await reader.cancel().catch(() => {});
                  break;
                }
              }
            } finally {
              reader.releaseLock();
            }
            bytes = new Uint8Array(total);
            let off = 0;
            for (const c of chunks) {
              bytes.set(c, off);
              off += c.byteLength;
            }
          }
        } finally {
          clearTimeout(pdfTimer);
        }

        let raw = '';
        for (let i = 0; i < bytes.length; i += 32768) {
          raw += String.fromCharCode(...bytes.subarray(i, Math.min(bytes.length, i + 32768)));
        }
        const mVer = raw.slice(0, 1024).match(/%PDF-(\d\.\d)/);
        if (!mVer) throw new Error('Target URL is not a valid PDF document.');

        const inflated = inflatePdfBufferFlate(bytes, raw);
        const fullText = inflated ? `${raw}\n${inflated}` : raw;

        const isEncrypted = /\/Encrypt\b/.test(raw);
        const hasMarkedTrue = /\/Marked\s+true\b/.test(fullText);
        const hasStructTree = /\/StructTreeRoot\b/.test(fullText);
        const hasPdfUaXmp = /pdfuaid:part(?:\s*=\s*["']1["']|\s*>\s*1\s*<)/i.test(fullText);
        const hasLang = /\/Lang\s*\(\s*[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})?\s*\)/.test(fullText);
        const hasDisplayDocTitle = /\/DisplayDocTitle\s+true\b/.test(fullText);
        const hasFont = /\/Type\s*\/Font\b|\/BaseFont\s*\//.test(fullText);
        const hasImageXObject = /\/Subtype\s*\/Image\b/.test(fullText);
        const hasAcroForm = /\/AcroForm\b/.test(fullText);
        const hasEmptyFieldsArray = /\/Fields\s*\[\s*\]/.test(fullText);
        const hasTabsStructure = /\/Tabs\s*\/S\b/.test(fullText);
        const isScannedLikely = !hasFont && hasImageXObject;
        let pageCount = 0;
        for (const m of fullText.matchAll(/\/Type\s*\/Pages\b[\s\S]{0,220}?\/Count\s+(\d+)/g)) {
          const n = Number.parseInt(m[1], 10);
          if (Number.isFinite(n) && n > pageCount) pageCount = n;
        }
        if (!pageCount) {
          for (const m of fullText.matchAll(/\/Count\s+(\d+)[\s\S]{0,160}?\/Type\s*\/Pages\b/g)) {
            const n = Number.parseInt(m[1], 10);
            if (Number.isFinite(n) && n > pageCount) pageCount = n;
          }
        }
        if (!pageCount) pageCount = Math.max(1, (fullText.match(/\/Type\s*\/Page\b(?!s)/g) || []).length);
        const pdfUaScore =
          (!isEncrypted ? 15 : 10) +
          (hasMarkedTrue ? 20 : 0) +
          (hasStructTree ? 20 : 0) +
          (hasPdfUaXmp ? 15 : 0) +
          (hasLang ? 10 : 0) +
          (hasDisplayDocTitle ? 10 : 0) +
          (!isScannedLikely && hasFont ? 10 : 0);
        const formAddon = hasAcroForm && !hasEmptyFieldsArray && !hasTabsStructure ? 25 : 0;
        const out = {
          auditedUrl: currentUrl.toString(),
          pdfVersion: mVer[1],
          pageCount,
          pdfUaScore,
          isScannedLikely,
          hasMarkedTrue,
          hasStructTree,
          hasPdfUaXmp,
          hasLang,
          hasDisplayDocTitle,
          estimatedRemediationUsd:
            pdfUaScore === 100 && formAddon === 0
              ? 0
              : Math.round((pageCount * (isScannedLikely ? 3.0 : 1.5) + formAddon) * 100) / 100,
          inspectorUrl: 'https://secondforeman.com/bidradar/pdf-ua-file-inspector/',
        };
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] },
        };
      }

      if (toolName === 'contextguard_scan_public_repo') {
        const cleanRepo = String(toolArgs.repo || '')
          .trim()
          .replace(/^https?:\/\/github\.com\//i, '')
          .replace(/\/+$/, '')
          .replace(/\.git$/i, '');
        const parts = cleanRepo.split('/');
        if (
          parts.length !== 2 ||
          !/^[A-Za-z0-9_.-]{1,100}$/.test(parts[0]) ||
          !/^[A-Za-z0-9_.-]{1,100}$/.test(parts[1]) ||
          parts[0] === '.' || parts[0] === '..' || parts[1] === '.' || parts[1] === '..'
        ) {
          throw new Error('Invalid params: "repo" must match strict owner/repo syntax.');
        }
        const candidatePaths = ['AGENTS.md', 'CLAUDE.md', '.cursorrules', '.windsurfrules', '.clinerules', '.github/copilot-instructions.md'];
        const fetchFn = options.fetchImpl || globalThis.fetch;
        const filesFound = [];
        let unicodeAlertCount = 0;
        const repoCtrl = new AbortController();
        const repoTimer = setTimeout(() => repoCtrl.abort(), 6000);
        try {
          await Promise.all(
            candidatePaths.map(async (relPath) => {
              const rawUrl = `https://raw.githubusercontent.com/${parts[0]}/${parts[1]}/HEAD/${relPath}`;
              try {
                const r = await fetchFn(rawUrl, { method: 'GET', redirect: 'manual', signal: repoCtrl.signal });
                if (r && r.status === 200) {
                  const txt = await readStreamCappedUtf8(r, 262144);
                  const bytes = Buffer.byteLength(txt, 'utf8');
                  const bodyNoBom = txt.startsWith('\uFEFF') ? txt.slice(1) : txt;
                  const bidi = bodyNoBom.match(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g);
                  const alerts = bidi ? bidi.length : 0;
                  unicodeAlertCount += alerts;
                  filesFound.push({ path: relPath, bytes, unicodeAlerts: alerts });
                }
              } catch {
                /* ignore */
              }
            })
          );
        } finally {
          clearTimeout(repoTimer);
        }
        filesFound.sort((a, b) => a.path.localeCompare(b.path));
        const out = {
          repo: cleanRepo,
          filesFound,
          totalBytes: filesFound.reduce((s, f) => s + f.bytes, 0),
          unicodeAlertCount,
          scannerUrl: 'https://secondforeman.com/contextguard/repo-scanner/',
        };
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] },
        };
      }

      if (toolName === 'ada_inspect_acroform_and_vpat') {
        let currentUrl = validateSafePublicHttpsUrl(toolArgs.url);
        const fetchFn = options.fetchImpl || globalThis.fetch;
        const vpatCtrl = new AbortController();
        const vpatTimer = setTimeout(() => vpatCtrl.abort(), 6000);
        let bytes;
        try {
          let resp;
          for (let hop = 0; hop <= 3; hop++) {
            resp = await fetchFn(currentUrl.toString(), {
              method: 'GET',
              redirect: 'manual',
              headers: {
                accept: 'application/pdf,*/*;q=0.8',
                'user-agent': 'SecondForeman-VPAT-AcroForm-Auditor/1.4 (+https://secondforeman.com/bidradar/vpat-acroform-auditor/)',
              },
              signal: vpatCtrl.signal,
            });
            if (resp.status >= 300 && resp.status < 400) {
              const loc = resp.headers.get('location');
              if (!loc || hop === 3) throw new Error('Too many or invalid redirects.');
              currentUrl = validateSafePublicHttpsUrl(new URL(loc, currentUrl).toString());
              continue;
            }
            break;
          }
          if (!resp || !resp.ok) throw new Error(`Upstream PDF returned HTTP ${resp ? resp.status : 'error'}`);

          const maxPdfBytes = 2097152;
          if (!resp.body || typeof resp.body.getReader !== 'function') {
            const ab = await resp.arrayBuffer();
            bytes = new Uint8Array(ab.byteLength > maxPdfBytes ? ab.slice(0, maxPdfBytes) : ab);
          } else {
            const reader = resp.body.getReader();
            const chunks = [];
            let total = 0;
            try {
              while (total < maxPdfBytes) {
                const { done, value } = await reader.read();
                if (done || !value) break;
                const take = value.byteLength > maxPdfBytes - total ? value.subarray(0, maxPdfBytes - total) : value;
                chunks.push(take);
                total += take.byteLength;
                if (total >= maxPdfBytes) {
                  await reader.cancel().catch(() => {});
                  break;
                }
              }
            } finally {
              reader.releaseLock();
            }
            bytes = new Uint8Array(total);
            let off = 0;
            for (const c of chunks) {
              bytes.set(c, off);
              off += c.byteLength;
            }
          }
        } finally {
          clearTimeout(vpatTimer);
        }

        let raw = '';
        for (let i = 0; i < bytes.length; i += 32768) {
          raw += String.fromCharCode(...bytes.subarray(i, Math.min(bytes.length, i + 32768)));
        }
        const mVer = raw.slice(0, 1024).match(/%PDF-(\d\.\d)/);
        if (!mVer) throw new Error('Target URL did not return a valid %PDF-1.x/2.0 document.');
        const pdfVersion = mVer[1];
        const inflated = inflatePdfBufferFlate(bytes, raw);
        const fullText = inflated ? `${raw}\n${inflated}` : raw;

        const rawSeg = currentUrl.pathname.split('/').filter(Boolean).pop() || 'remote-form.pdf';
        let fileName = rawSeg;
        try {
          fileName = decodeURIComponent(rawSeg);
        } catch {
          fileName = rawSeg;
        }
        const productName = String(toolArgs.productName || '').trim() || fileName;

        const isEncrypted = /\/Encrypt\b/.test(raw);
        const hasMarkedTrue = /\/MarkInfo\s*<<[\s\S]{0,180}?\/Marked\s+true\b/.test(fullText) || /\/Marked\s+true\b/.test(fullText);
        const hasStructTree = /\/StructTreeRoot\b/.test(fullText);
        const hasPdfUaXmp = /pdfuaid:part(?:\s*=\s*["']1["']|\s*>\s*1\s*<)/i.test(fullText);
        const hasLang = /\/Lang\s*\(\s*[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})?\s*\)/.test(fullText);
        const hasDisplayDocTitle = /\/DisplayDocTitle\s+true\b/.test(fullText);
        const hasFont = /\/Type\s*\/Font\b|\/BaseFont\s*\//.test(fullText);
        const hasImageXObject = /\/Subtype\s*\/Image\b/.test(fullText);
        const hasAcroForm = /\/AcroForm\b/.test(fullText);
        const hasEmptyFieldsArray = /\/Fields\s*\[\s*\]/.test(fullText);
        const hasTabsStructure = /\/Tabs\s*\/S\b/.test(fullText);
        const hasBookmarks = /\/Outlines\b/.test(fullText);
        const hasXfa = /\/XFA\b/.test(fullText);
        const isScannedLikely = !hasFont && hasImageXObject;

        let pageCount = 0;
        for (const m of fullText.matchAll(/\/Type\s*\/Pages\b[\s\S]{0,220}?\/Count\s+(\d+)/g)) {
          const n = Number.parseInt(m[1], 10);
          if (Number.isFinite(n) && n > pageCount) pageCount = n;
        }
        if (!pageCount) {
          for (const m of fullText.matchAll(/\/Count\s+(\d+)[\s\S]{0,160}?\/Type\s*\/Pages\b/g)) {
            const n = Number.parseInt(m[1], 10);
            if (Number.isFinite(n) && n > pageCount) pageCount = n;
          }
        }
        if (!pageCount) pageCount = Math.max(1, (fullText.match(/\/Type\s*\/Page\b(?!s)/g) || []).length);

        const baseScore =
          (!isEncrypted ? 15 : 10) +
          (hasMarkedTrue ? 20 : 0) +
          (hasStructTree ? 20 : 0) +
          (hasPdfUaXmp ? 15 : 0) +
          (hasLang ? 10 : 0) +
          (hasDisplayDocTitle ? 10 : 0) +
          (!isScannedLikely && hasFont ? 10 : 0);

        const textFieldCount = (fullText.match(/\/FT\s*\/Tx\b/g) || []).length;
        const buttonFieldCount = (fullText.match(/\/FT\s*\/Btn\b/g) || []).length;
        const choiceFieldCount = (fullText.match(/\/FT\s*\/Ch\b/g) || []).length;
        const signatureFieldCount = (fullText.match(/\/FT\s*\/Sig\b/g) || []).length;
        const explicitTypedCount = textFieldCount + buttonFieldCount + choiceFieldCount + signatureFieldCount;
        const widgetAnnotCount = (fullText.match(/\/Subtype\s*\/Widget\b/g) || []).length;
        const totalFieldCount = Math.max(
          explicitTypedCount,
          widgetAnnotCount,
          hasAcroForm && !hasEmptyFieldsArray ? 1 : 0
        );
        const hasInteractiveFields = totalFieldCount > 0;
        const isFormDocument = hasInteractiveFields || hasXfa;

        const tuLiteralMatches = fullText.match(/\/TU\s*\(\s*(?:\\.|[^)\\\s])(?:\\.|[^)\\\r\n]){0,512}\)/g) || [];
        const tuHexMatches = fullText.match(/\/TU\s*<(?!(?:feff|0020|0009|000a|000d|[ \t\r\n])*>)[0-9a-fA-F \t\r\n]{2,512}>/gi) || [];
        const tuTooltipCount = tuLiteralMatches.length + tuHexMatches.length;
        const hasFormStructTag = /\/S\s*\/Form\b/.test(fullText) || /\/StructParent(?:s)?\s+\d+/.test(fullText);
        const tuCoverageRatio = hasInteractiveFields ? Math.min(1, tuTooltipCount / totalFieldCount) : 0;

        const formReadinessScore = isFormDocument
          ? Math.min(
              100,
              (!hasXfa ? 15 : 0) +
                (hasInteractiveFields && tuCoverageRatio >= 1 ? 20 : hasInteractiveFields && tuCoverageRatio >= 0.5 ? 10 : 0) +
                (hasInteractiveFields && hasTabsStructure ? 15 : 0) +
                (hasInteractiveFields && hasFormStructTag ? 15 : 0) +
                Math.round(baseScore * 0.35)
            )
          : baseScore;
        const grade = !hasXfa && formReadinessScore === 100 ? 'PASS' : !hasXfa && formReadinessScore >= 70 ? 'PARTIAL' : 'FAIL';

        let estimatedFormRemediationUsd = 0;
        if (formReadinessScore < 100 || hasXfa) {
          if (isFormDocument) {
            let baseFormUsd = 25;
            if (totalFieldCount > 150) baseFormUsd = 60 + (totalFieldCount - 150) * 0.4;
            else if (totalFieldCount >= 76) baseFormUsd = 60;
            else if (totalFieldCount >= 26) baseFormUsd = 40;
            const extraPagesUsd = Math.max(0, pageCount - 5) * 1.5;
            const ocrExtraUsd = isScannedLikely ? pageCount * 1.5 : 0;
            estimatedFormRemediationUsd = Math.max(25, Math.round((baseFormUsd + extraPagesUsd + ocrExtraUsd) * 100) / 100);
          } else {
            estimatedFormRemediationUsd = Math.max(25, Math.round(pageCount * (isScannedLikely ? 3.0 : 1.5) * 100) / 100);
          }
        }

        const staticAccessible = !isScannedLikely && hasStructTree;
        const statusLabel = (ok, partial = false) => (ok ? 'Supports' : partial ? 'Partially Supports' : 'Does Not Support');
        const allCriteria = [
          { criterion: 'WCAG 1.1.1 Non-text Content (Level A)', standard: 'Section 508 / Title II / HHS 504', conformance: statusLabel(staticAccessible, hasStructTree), remarks: isScannedLikely ? 'Raster scan without embedded text font layer; OCR + /Alt tagging required.' : 'Born-digital text stream inspected; verify /Figure /Alt strings.' },
          { criterion: 'WCAG 1.3.1 Info and Relationships (Level A)', standard: 'ISO 14289-1 §7.1 / Section 508', conformance: statusLabel(hasMarkedTrue && hasStructTree && (!isFormDocument || (hasInteractiveFields && hasFormStructTag))), remarks: hasStructTree ? '/MarkInfo << /Marked true >> and /StructTreeRoot detected.' : 'Document lacks /StructTreeRoot logical tag hierarchy.' },
          { criterion: 'WCAG 1.3.2 Meaningful Sequence (Level A)', standard: 'ISO 14289-1 §7.2', conformance: statusLabel(hasStructTree), remarks: hasStructTree ? 'Reading sequence governed by /StructTreeRoot.' : 'Untagged content stream; assistive reading order undefined.' },
          { criterion: 'WCAG 2.1.1 Keyboard (Level A)', standard: 'Section 508 / HB21-1110', conformance: statusLabel(!hasXfa && !isEncrypted && (isFormDocument ? hasInteractiveFields : staticAccessible)), remarks: hasXfa ? 'Dynamic/legacy /XFA stream blocks standard PDF/UA assistive keyboard navigation.' : !isFormDocument && !staticAccessible ? 'Untagged/scanned static PDF lacks accessible text/tag layer for keyboard assistive navigation.' : 'Standard PDF/AcroForm object model accessible to keyboard navigation.' },
          { criterion: 'WCAG 2.4.1 Bypass Blocks / Bookmarks (Level A)', standard: 'ISO 14289-1 §7.8', conformance: statusLabel(pageCount < 5 || hasBookmarks, hasStructTree), remarks: hasBookmarks ? '/Outlines document bookmarks present.' : `${pageCount}-page PDF; add /Outlines bookmarks for multi-section navigation.` },
          { criterion: 'WCAG 2.4.2 Page Titled (Level A)', standard: 'ISO 14289-1 §7.1', conformance: statusLabel(hasDisplayDocTitle), remarks: hasDisplayDocTitle ? '/ViewerPreferences << /DisplayDocTitle true >> enabled.' : 'Missing /DisplayDocTitle true in Catalog ViewerPreferences.' },
          { criterion: 'WCAG 2.4.3 Focus Order (Level A)', standard: 'ISO 14289-1 §7.18.3', conformance: statusLabel(isFormDocument ? hasInteractiveFields && hasTabsStructure : staticAccessible), remarks: !isFormDocument ? (staticAccessible ? 'Static tagged PDF (0 interactive form widgets).' : 'Untagged static PDF lacks structure tree focus order.') : hasTabsStructure ? 'Page /Tabs /S enforces structure-based focus order.' : 'Missing /Tabs /S on page objects containing form fields.' },
          { criterion: 'WCAG 2.4.6 Headings and Labels (Level AA)', standard: 'WCAG 2.1/2.2 AA / HHS 504', conformance: statusLabel(isFormDocument ? hasInteractiveFields && tuCoverageRatio >= 1 : staticAccessible && hasMarkedTrue, isFormDocument ? tuCoverageRatio >= 0.5 : hasStructTree), remarks: isFormDocument ? `${tuTooltipCount}/${totalFieldCount} fields define non-empty /TU accessible labels.` : staticAccessible ? 'Static tagged document; verify H1-H6 tag nesting.' : 'Untagged static document lacks heading structure.' },
          { criterion: 'WCAG 3.1.1 Language of Page (Level A)', standard: 'ISO 14289-1 §7.2', conformance: statusLabel(hasLang), remarks: hasLang ? 'Catalog /Lang natural language identifier present.' : 'Missing Catalog /Lang (e.g. en-US).' },
          { criterion: 'WCAG 3.3.2 Labels or Instructions (Level A)', standard: 'ISO 14289-1 §7.18.1', conformance: statusLabel(isFormDocument ? hasInteractiveFields && tuCoverageRatio >= 1 : staticAccessible, isFormDocument ? tuCoverageRatio > 0 : false), remarks: isFormDocument ? `${tuTooltipCount} of ${totalFieldCount} interactive widgets expose programmatic /TU instructions.` : 'Not applicable (0 interactive fields).' },
          { criterion: 'WCAG 4.1.2 Name, Role, Value (Level A)', standard: 'ISO 14289-1 §7.18 / Section 508', conformance: statusLabel(!hasXfa && (isFormDocument ? hasInteractiveFields && hasFormStructTag && tuCoverageRatio >= 1 : staticAccessible && hasMarkedTrue)), remarks: hasXfa ? '/XFA stream fails PDF/UA-1 role/value exposure.' : isFormDocument ? `Typed widgets (Tx:${textFieldCount}, Btn:${buttonFieldCount}, Ch:${choiceFieldCount}, Sig:${signatureFieldCount}) inspected.` : staticAccessible ? 'Static tagged content.' : 'Untagged static content lacks semantic structure roles.' },
          { criterion: 'Revised Section 508 E205.4 Accessibility Standard', standard: '36 CFR Part 1194 / PDF/UA-1', conformance: statusLabel(hasPdfUaXmp && formReadinessScore === 100, !hasXfa && formReadinessScore >= 65), remarks: hasPdfUaXmp ? 'XMP pdfuaid:part=1 declared.' : 'Missing XMP pdfuaid:part=1 metadata stream.' },
          { criterion: 'HHS Section 504 (45 CFR Part 84 / 91 FR 25496)', standard: 'May 11, 2027 Healthcare Mandate', conformance: statusLabel(!hasXfa && formReadinessScore === 100, !hasXfa && formReadinessScore >= 65), remarks: 'Covers patient intake, consent, financial assistance, and Medicaid/Medicare PDF forms.' },
          { criterion: 'DOJ ADA Title II (28 CFR Part 35) & CO HB21-1110', standard: 'State & Local Electronic Docs', conformance: statusLabel(!hasXfa && formReadinessScore === 100, !hasXfa && formReadinessScore >= 65), remarks: `Automated structural readiness ${formReadinessScore}/100; est. Second Foreman remediation $${estimatedFormRemediationUsd}.` },
        ];

        const headerBlock = [
          `# ITI VPAT 2.5 — Automated Technical Self-Assessment Draft`,
          `- **Document / Product Evaluated:** ${productName} (${fileName}, ${pageCount} page(s))`,
          `- **Applicable Standards:** Revised Section 508 (36 CFR 1194), WCAG 2.1/2.2 Level AA, ISO 14289-1 (PDF/UA-1), HHS Section 504 (91 FR 25496), DOJ ADA Title II (28 CFR Part 35), Colorado HB21-1110`,
          `- **Automated Form & PDF/UA-1 Readiness Score:** ${formReadinessScore}/100 (${grade}) | Interactive Fields: ${totalFieldCount} (/TU Tooltips: ${tuTooltipCount}, /XFA: ${hasXfa ? 'YES - BARRED' : 'No'})`,
          `- **Scope & Honesty Disclosure:** Generated automatically by Second Foreman LLC's binary/FlateDecode PDF inspector. This document is an automated structural self-assessment draft for engineering triage and procurement intake; it is not a human screen-reader audit or third-party signed certification.`,
          ``,
          `| Criterion | Regulatory Mapping | Automated Conformance | Technical Observations |`,
          `| :--- | :--- | :--- | :--- |`,
        ];
        const fmtRows = (rows) => rows.map((r) => `| ${r.criterion} | ${r.standard} | **${r.conformance}** | ${r.remarks} |`);
        const previewVpatMarkdown = [
          ...headerBlock,
          ...fmtRows(allCriteria.slice(0, 4)),
          `| ... *(10 additional Section 508 / ISO 14289-1 / HHS 504 / HB21-1110 criteria)* | *Pro Unlock* | *Locked on Free Preview* | *Unlock full 14-criterion VPAT 2.5 .md & .csv download with Second Foreman Pro ($29/mo or $149/yr).* |`,
        ].join('\n');
        const fullVpatMarkdown = isPro ? [...headerBlock, ...fmtRows(allCriteria)].join('\n') : null;
        const fullVpatCsv = isPro
          ? [
              'criterion,regulatory_mapping,automated_conformance,technical_observations',
              ...allCriteria.map(
                (r) =>
                  `"${r.criterion.replace(/"/g, '""')}","${r.standard.replace(/"/g, '""')}","${r.conformance}","${r.remarks.replace(/"/g, '""')}"`
              ),
            ].join('\n')
          : null;

        const out = {
          auditedUrl: currentUrl.toString(),
          fileName,
          productName,
          isPro,
          pdfVersion,
          byteLength: bytes.length,
          pageCount,
          pdfUaScore: baseScore,
          formReadinessScore,
          grade,
          hasAcroForm,
          hasXfa,
          textFieldCount,
          buttonFieldCount,
          choiceFieldCount,
          signatureFieldCount,
          totalFieldCount,
          tuTooltipCount,
          hasTabsStructure,
          hasFormStructTag,
          isScannedLikely,
          estimatedFormRemediationUsd,
          vpatPreviewCriteria: allCriteria.slice(0, 4),
          vpatCriteria: isPro ? allCriteria : allCriteria.slice(0, 4),
          previewVpatMarkdown,
          fullVpatMarkdown,
          fullVpatCsv,
          auditorUrl: 'https://secondforeman.com/bidradar/vpat-acroform-auditor/',
          freePage1ProofUrl: 'https://secondforeman.com/pdf-remediation/',
          proMonthlyCheckoutUrl: 'https://buy.stripe.com/bJeaEWbzU1Cd3Lt3wsfUQ05',
          proAnnualCheckoutUrl: 'https://buy.stripe.com/8x214meM6cgRchZ1okfUQ06',
        };
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] },
        };
      }

      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Unknown tool: ${toolName}` },
      };
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: err?.message || 'Tool execution error' },
      };
    }
  }

  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  };
}

function startMcpStdioServer() {
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const req = JSON.parse(trimmed);
      const res = await handleMcpRequest(req);
      if (res) {
        process.stdout.write(JSON.stringify(res) + '\n');
      }
    } catch {
      process.stdout.write(
        JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) + '\n'
      );
    }
  });
}

async function runCli() {
  const args = process.argv.slice(2);
  if (args.includes('--mcp') || args[0] === 'mcp') {
    startMcpStdioServer();
    return;
  }

  const cmd = args[0] || 'help';
  const { isPro } = await resolveProStatus();

  if (cmd === 'audit') {
    const dir = args[1] && !args[1].startsWith('--') ? args[1] : '.';
    const entries = collectWorkspaceEntries(dir);
    const audit = auditContextBundle(entries, { isPro });
    if (args.includes('--json')) {
      console.log(JSON.stringify(audit, null, 2));
    } else {
      console.log(`\nContextGuard Audit — ${path.resolve(dir)}`);
      console.log(`Files scanned: ${audit.totalFilesScanned} | Startup tokens: ${audit.totalTokens.toLocaleString()} (${audit.windowSharePct}% of 200k window)`);
      console.log(`After START.md slimming: ${audit.optimizedTokens.toLocaleString()} tokens (-${audit.reductionPct}% burn | Est. Opus savings: $${audit.savingsMonthlyUsd.claude_opus}/mo)`);
      if (audit.findings.length) {
        console.log('\nFindings:');
        for (const f of audit.findings) {
          console.log(`  [${f.severity.toUpperCase()}] ${f.code} (${f.target}) -> ${f.fix}`);
        }
      } else {
        console.log('\nNo context-bloat or compaction-loop hazards detected.');
      }
      console.log('\nWeb Workbench, Chrome MV3 Extension & Pro Key ($29/mo | $149/yr): https://secondforeman.com/contextguard/');
      console.log('Open Public B2B Bid & Compliance Radar: https://secondforeman.com/bidradar/\n');
    }
    const maxIdx = args.indexOf('--max-boot-tokens');
    if (maxIdx >= 0 && args[maxIdx + 1]) {
      const cap = Number(args[maxIdx + 1]);
      if (Number.isFinite(cap) && audit.totalTokens > cap) {
        console.error(`FAIL: Startup tokens (${audit.totalTokens}) exceed --max-boot-tokens ${cap}.`);
        process.exit(1);
      }
    }
    return;
  }

  if (cmd === 'slim') {
    const dir = args[1] && !args[1].startsWith('--') ? args[1] : '.';
    const entries = collectWorkspaceEntries(dir);
    const compiled = compileSlimArtifacts(entries, { isPro });
    if (args.includes('--write')) {
      const targetStart = path.join(path.resolve(dir), 'START.contextguard.md');
      fs.writeFileSync(targetStart, compiled.startMd, 'utf8');
      console.log(`Wrote ${targetStart} (${compiled.startMdTokens} tokens).`);
    } else {
      console.log(compiled.startMd);
    }
    return;
  }

  if (cmd === 'clip') {
    const file = args[1];
    if (!file || !fs.existsSync(file)) {
      console.error('Usage: contextguard clip <file> [--budget 3000]');
      process.exit(2);
    }
    const bIdx = args.indexOf('--budget');
    const budget = bIdx >= 0 && args[bIdx + 1] ? Number(args[bIdx + 1]) : 3000;
    const raw = fs.readFileSync(file, 'utf8');
    const res = compressWebDocument(raw, { budgetTokens: budget, isPro, sourceUrl: file });
    console.log(res.markdown);
    return;
  }

  if (cmd === 'bids') {
    const cIdx = args.indexOf('--category');
    const cat = cIdx >= 0 && args[cIdx + 1] ? args[cIdx + 1] : '';
    const url = `https://secondforeman.com/api/bidradar${cat ? `?category=${encodeURIComponent(cat)}` : ''}`;
    const resp = await fetch(url);
    const data = await resp.json();
    console.log(JSON.stringify(data, null, 2));
    return;
  }

  console.log(`ContextGuard v1.4.0 — AI-Coding Token-Burn Auditor & MCP Server (Second Foreman LLC)

Usage:
  npx github:oneandroid-max/contextguard-mcp audit [dir] [--max-boot-tokens 6000] [--json]
  npx github:oneandroid-max/contextguard-mcp slim [dir] [--write]
  npx github:oneandroid-max/contextguard-mcp clip <file> [--budget 3000]
  npx github:oneandroid-max/contextguard-mcp bids [--category web_redesign|ada_pdf|it_software]
  npx github:oneandroid-max/contextguard-mcp --mcp

Live Web Workbench, Chrome Extension & Pro Suite:
  https://secondforeman.com/contextguard/
  https://secondforeman.com/bidradar/
  https://secondforeman.com/bidradar/vpat-acroform-auditor/
  https://secondforeman.com/signalclip/`);
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('contextguard') || process.argv[1]?.endsWith('contextguard-mcp') || process.argv[1]?.endsWith('contextguard.mjs')) {
  runCli().catch((err) => {
    console.error(err?.message || err);
    process.exit(1);
  });
}
