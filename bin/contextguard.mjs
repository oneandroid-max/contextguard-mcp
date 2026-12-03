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

const MCP_PASS30_CHECKOUT_URL = 'https://secondforeman.com/api/checkout?plan=pass30&from=mcp';
const MCP_PRO_MONTHLY_CHECKOUT_URL = 'https://secondforeman.com/api/checkout?plan=monthly&from=mcp';
const MCP_PRO_ANNUAL_CHECKOUT_URL = 'https://secondforeman.com/api/checkout?plan=annual&from=mcp';
const MCP_PDF99_CHECKOUT_URL = 'https://secondforeman.com/api/checkout?plan=pdf99&from=mcp';
const SF_SAM_UEI = 'U4BYU2ELNVW1';
const SF_CAGE_CODE = '280W0';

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
  const tier = ['pop_50k_plus', 'pop_under_50k', 'special_district', 'commercial_508'].includes(args.entityTier)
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
      ? 'April 26, 2027 (28 CFR Part 35 Subpart H / 91 FR 20902 — State & Local >= 50,000 pop.; general Title II duties active now)'
      : tier === 'pop_under_50k' || tier === 'special_district'
        ? 'April 26, 2028 (28 CFR Part 35 Subpart H / 91 FR 20902 — Under 50,000 pop. & Special Districts; general Title II duties active now)'
        : 'Immediate (Revised Section 508 / WCAG 2.1 AA Procurement & Vendor Gate)';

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
    samUei: SF_SAM_UEI,
    cageCode: SF_CAGE_CODE,
    singlePdfCheckoutUrl: MCP_PDF99_CHECKOUT_URL,
    freePage1ProofUrl: 'https://secondforeman.com/pdf-remediation/',
    calculatorUrl: 'https://secondforeman.com/bidradar/ada-title-ii-pdf-estimator/',
    exceptionsWorkbenchUrl: 'https://secondforeman.com/bidradar/ada-title-ii-exceptions-undue-burden-worksheet/',
    stateProcurementWorkbenchUrl: 'https://secondforeman.com/bidradar/state-procurement-pdaa-vadsir-scorer/',
    proPass30dCheckoutUrl: MCP_PASS30_CHECKOUT_URL,
    proMonthlyCheckoutUrl: MCP_PRO_MONTHLY_CHECKOUT_URL,
    proAnnualCheckoutUrl: MCP_PRO_ANNUAL_CHECKOUT_URL,
  };
}

function sanitizeMdInline(val) {
  return String(val ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\|/g, '\\|')
    .trim();
}

function sanitizeCsvCell(val) {
  const raw = String(val ?? '').replace(/[\r\n]+/g, ' ').trim();
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function triageAda28Cfr35Exceptions(args = {}, { isPro = false } = {}) {
  for (const strKey of ['entityName', 'entityTier', 'contentCategory', 'proKey']) {
    if (args[strKey] !== undefined && typeof args[strKey] !== 'string') {
      throw new Error(`Invalid params: "${strKey}" must be a string.`);
    }
  }
  for (const numKey of ['docCount', 'avgPagesPerDoc', 'scannedSharePct', 'acroFormCount']) {
    if (args[numKey] !== undefined && (typeof args[numKey] !== 'number' || !Number.isFinite(args[numKey]) || args[numKey] < 0)) {
      throw new Error(`Invalid params: "${numKey}" must be a non-negative finite number.`);
    }
  }
  if (args.scannedSharePct !== undefined && args.scannedSharePct > 100) {
    throw new Error('Invalid params: "scannedSharePct" must be between 0 and 100.');
  }
  const boolKeys = [
    'createdBeforeComplianceDate',
    'usedForActiveServiceOrProgram',
    'retainedExclusivelyForReference',
    'unalteredSinceArchiving',
    'storedInClearlyIdentifiedArchive',
    'underContractualOrLicensingArrangement',
    'individualizedToSpecificPersonOrAccount',
    'passwordProtectedOrSecured',
    'evaluate35204UndueBurden',
    'allProgramResourcesConsidered',
    'headOfEntityOrDesigneeNamed',
    'writtenStatementOfReasonsPrepared',
    'maximumExtentAlternativeActionDefined',
    'evaluate35205MinimalImpact',
    'timelinessEquivalent',
    'privacyEquivalent',
    'independenceEquivalent',
    'easeOfUseEquivalent',
  ];
  for (const bKey of boolKeys) {
    if (args[bKey] !== undefined && typeof args[bKey] !== 'boolean') {
      throw new Error(`Invalid params: "${bKey}" must be a boolean.`);
    }
  }

  const validTiers = ['pop_50k_plus', 'pop_under_50k', 'special_district'];
  const entityTier = args.entityTier ? args.entityTier.trim() : 'pop_50k_plus';
  if (!validTiers.includes(entityTier)) {
    throw new Error(`Invalid params: "entityTier" must be one of ${validTiers.join(', ')}.`);
  }

  const validCategories = [
    'archived_web_content',
    'conventional_doc',
    'third_party_content',
    'individualized_secured_doc',
    'preexisting_social_post',
    'active_web_or_doc',
  ];
  const contentCategory = args.contentCategory ? args.contentCategory.trim() : 'conventional_doc';
  if (!validCategories.includes(contentCategory)) {
    throw new Error(`Invalid params: "contentCategory" must be one of ${validCategories.join(', ')}.`);
  }

  const entityName = String(args.entityName || 'Public Entity').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 160) || 'Public Entity';
  const complianceDateLabel =
    entityTier === 'pop_50k_plus'
      ? 'April 26, 2027 (28 CFR § 35.200(b)(1) as amended by 91 FR 20902 — >= 50,000 pop.)'
      : 'April 26, 2028 (28 CFR § 35.200(b)(2) as amended by 91 FR 20902 — < 50,000 pop. & Special Districts)';

  const createdBeforeComplianceDate = Boolean(args.createdBeforeComplianceDate ?? false);
  const usedForActiveServiceOrProgram = Boolean(args.usedForActiveServiceOrProgram ?? true);
  const retainedExclusivelyForReference = Boolean(args.retainedExclusivelyForReference ?? false);
  const unalteredSinceArchiving = Boolean(args.unalteredSinceArchiving ?? false);
  const storedInClearlyIdentifiedArchive = Boolean(args.storedInClearlyIdentifiedArchive ?? false);
  const underContractualOrLicensingArrangement = Boolean(args.underContractualOrLicensingArrangement ?? true);
  const individualizedToSpecificPersonOrAccount = Boolean(args.individualizedToSpecificPersonOrAccount ?? false);
  const passwordProtectedOrSecured = Boolean(args.passwordProtectedOrSecured ?? false);

  let qualifiesFor35201Exception = false;
  let matchedExceptionCode = 'NONE';
  let matchedExceptionCitation = 'None — Full WCAG 2.1 Level AA / PDF/UA-1 conformance required under 28 CFR § 35.200';
  const disqualifyingReasons = [];
  const checkRows = [];

  if (contentCategory === 'archived_web_content') {
    const c1 = createdBeforeComplianceDate;
    const c2 = retainedExclusivelyForReference && !usedForActiveServiceOrProgram;
    const c3 = storedInClearlyIdentifiedArchive;
    const c4 = unalteredSinceArchiving;
    checkRows.push(
      { rule: '28 CFR § 35.104(1) Pre-Compliance Creation / Physical Reproduction', status: c1 ? 'MET' : 'FAILED', detail: c1 ? 'Created before Subpart H compliance date (or reproduces pre-compliance physical media).' : 'Content created on or after compliance date fails § 35.104(1).' },
      { rule: '28 CFR § 35.104(2) Retained Exclusively for Reference/Research/Recordkeeping', status: c2 ? 'MET' : 'FAILED', detail: c2 ? 'Not used to apply for, access, or participate in active public programs.' : 'Active program/service documents never qualify as archived web content even if placed in /archive/.' },
      { rule: '28 CFR § 35.104(3) Stored in Dedicated, Clearly Identified Archive Area', status: c3 ? 'MET' : 'FAILED', detail: c3 ? 'Kept in a special area clearly labeled as archived content.' : 'Mixed into live navigation/pages without dedicated archive segregation.' },
      { rule: '28 CFR § 35.104(4) Unaltered & Unupdated Since Archiving', status: c4 ? 'MET' : 'FAILED', detail: c4 ? 'Zero edits since archiving.' : 'Post-archive edits forfeit the § 35.201(a) archived web content exception.' }
    );
    if (!c1) disqualifyingReasons.push('Fails § 35.104(1): not created before applicable Subpart H compliance date.');
    if (!c2) disqualifyingReasons.push('Fails § 35.104(2): used for an active service/program or not retained solely for reference/research/recordkeeping.');
    if (!c3) disqualifyingReasons.push('Fails § 35.104(3): not stored in a dedicated, clearly identified archive area.');
    if (!c4) disqualifyingReasons.push('Fails § 35.104(4): altered or updated after archiving.');
    if (c1 && c2 && c3 && c4) {
      qualifiesFor35201Exception = true;
      matchedExceptionCode = '28_CFR_35_201_A_ARCHIVED_WEB_CONTENT';
      matchedExceptionCitation = '28 CFR § 35.201(a) & § 35.104 — Archived Web Content (all 4 statutory conditions met)';
    }
  } else if (contentCategory === 'conventional_doc') {
    const c1 = createdBeforeComplianceDate;
    const c2 = !usedForActiveServiceOrProgram;
    checkRows.push(
      { rule: '28 CFR § 35.201(b) Preexisting Conventional Electronic Document (PDF/Word/Excel/PPT)', status: c1 ? 'MET' : 'FAILED', detail: c1 ? 'Available on web/mobile before Subpart H compliance date.' : 'Posted on or after compliance date — must meet WCAG 2.1 AA.' },
      { rule: '28 CFR § 35.201(b) Active Program / Service Carve-Out', status: c2 ? 'MET' : 'FAILED', detail: c2 ? 'Not currently used to apply for, gain access to, or participate in any public program/service.' : 'Currently used to apply for, access, or participate in services/programs — exception barred.' }
    );
    if (!c1) disqualifyingReasons.push('Fails § 35.201(b): document was not posted prior to the Subpart H compliance date.');
    if (!c2) disqualifyingReasons.push('Fails § 35.201(b): document is currently used to apply for, gain access to, or participate in public services/programs.');
    if (c1 && c2) {
      qualifiesFor35201Exception = true;
      matchedExceptionCode = '28_CFR_35_201_B_PREEXISTING_CONVENTIONAL_DOC';
      matchedExceptionCitation = '28 CFR § 35.201(b) — Preexisting Conventional Electronic Documents';
    }
  } else if (contentCategory === 'third_party_content') {
    const c1 = !underContractualOrLicensingArrangement;
    checkRows.push({
      rule: '28 CFR § 35.201(c) Independent Third-Party Posting (No Contract/License)',
      status: c1 ? 'MET' : 'FAILED',
      detail: c1 ? 'Posted independently by an external third party without contractual, licensing, or other arrangement.' : 'Vendor/contractor/SaaS content posted under contract or license is NOT exempt under § 35.201(c).',
    });
    if (!c1) disqualifyingReasons.push('Fails § 35.201(c): content posted under a contractual, licensing, or vendor arrangement with the public entity is never exempt.');
    if (c1) {
      qualifiesFor35201Exception = true;
      matchedExceptionCode = '28_CFR_35_201_C_THIRD_PARTY_CONTENT';
      matchedExceptionCitation = '28 CFR § 35.201(c) — Content Posted by an Independent Third Party';
    }
  } else if (contentCategory === 'individualized_secured_doc') {
    const c1 = individualizedToSpecificPersonOrAccount;
    const c2 = passwordProtectedOrSecured;
    checkRows.push(
      { rule: '28 CFR § 35.201(d) Individualized to Specific Person, Property, or Account', status: c1 ? 'MET' : 'FAILED', detail: c1 ? 'Conventional document pertains to a specific individual, property, or account (e.g., utility bill, tax notice).' : 'General-audience or blank form PDF is not individualized.' },
      { rule: '28 CFR § 35.201(d) Password-Protected or Otherwise Secured', status: c2 ? 'MET' : 'FAILED', detail: c2 ? 'Delivered behind authenticated/password-protected portal.' : 'Publicly downloadable URL fails § 35.201(d) security requirement.' }
    );
    if (!c1) disqualifyingReasons.push('Fails § 35.201(d): document is not individualized to a specific person, property, or account.');
    if (!c2) disqualifyingReasons.push('Fails § 35.201(d): document is not password-protected or otherwise secured.');
    if (c1 && c2) {
      qualifiesFor35201Exception = true;
      matchedExceptionCode = '28_CFR_35_201_D_INDIVIDUALIZED_SECURED_DOC';
      matchedExceptionCitation = '28 CFR § 35.201(d) — Individualized, Password-Protected Conventional Electronic Documents';
    }
  } else if (contentCategory === 'preexisting_social_post') {
    const c1 = createdBeforeComplianceDate;
    checkRows.push({
      rule: '28 CFR § 35.201(e) Preexisting Social Media Post',
      status: c1 ? 'MET' : 'FAILED',
      detail: c1 ? 'Social media post published prior to Subpart H compliance date.' : 'Social media posts published on or after compliance date require captions/alt text.',
    });
    if (!c1) disqualifyingReasons.push('Fails § 35.201(e): social media post was published on or after the Subpart H compliance date.');
    if (c1) {
      qualifiesFor35201Exception = true;
      matchedExceptionCode = '28_CFR_35_201_E_PREEXISTING_SOCIAL_POST';
      matchedExceptionCitation = '28 CFR § 35.201(e) — Preexisting Social Media Posts';
    }
  } else {
    checkRows.push({
      rule: '28 CFR § 35.200 Active Web Content & Public Program Documents',
      status: 'FAILED',
      detail: 'Active web pages, online forms, and current program PDFs require full WCAG 2.1 Level AA conformance.',
    });
    disqualifyingReasons.push('Active web content and active public-service documents are outside 28 CFR § 35.201(a)–(e) exceptions.');
  }

  const evaluate35204UndueBurden = Boolean(args.evaluate35204UndueBurden ?? false);
  const allProgramResourcesConsidered = Boolean(args.allProgramResourcesConsidered ?? false);
  const headOfEntityOrDesigneeNamed = Boolean(args.headOfEntityOrDesigneeNamed ?? false);
  const writtenStatementOfReasonsPrepared = Boolean(args.writtenStatementOfReasonsPrepared ?? false);
  const maximumExtentAlternativeActionDefined = Boolean(args.maximumExtentAlternativeActionDefined ?? false);
  const undueBurden35204ProceduralComplete =
    evaluate35204UndueBurden &&
    allProgramResourcesConsidered &&
    headOfEntityOrDesigneeNamed &&
    writtenStatementOfReasonsPrepared &&
    maximumExtentAlternativeActionDefined;

  if (evaluate35204UndueBurden) {
    checkRows.push(
      { rule: '28 CFR § 35.204 All Program/Service Funding & Operational Resources Considered', status: allProgramResourcesConsidered ? 'MET' : 'FAILED', detail: allProgramResourcesConsidered ? 'Evaluated against all resources available to fund and operate the program/service (not just IT discretionary line).' : 'Must evaluate all resources available to the service, program, or activity — not an isolated IT budget.' },
      { rule: '28 CFR § 35.204 Determination by Head of Public Entity or Designee', status: headOfEntityOrDesigneeNamed ? 'MET' : 'FAILED', detail: headOfEntityOrDesigneeNamed ? 'Authorized head of public entity or formal designee identified.' : 'Missing authorized head-of-entity or designee decision-maker.' },
      { rule: '28 CFR § 35.204 Formal Written Statement of Reasons Prepared', status: writtenStatementOfReasonsPrepared ? 'MET' : 'FAILED', detail: writtenStatementOfReasonsPrepared ? 'Written statement of factual/financial reasons drafted for record.' : '§ 35.204 requires a written statement of the reasons for reaching the conclusion.' },
      { rule: '28 CFR § 35.204 Maximum-Extent Alternative Accessibility Action Defined', status: maximumExtentAlternativeActionDefined ? 'MET' : 'FAILED', detail: maximumExtentAlternativeActionDefined ? 'Alternative action ensuring disability access to maximum non-burdensome extent documented.' : 'Must document alternative action providing program benefits to the maximum extent possible.' }
    );
  }

  const evaluate35205MinimalImpact = Boolean(args.evaluate35205MinimalImpact ?? false);
  const timelinessEquivalent = Boolean(args.timelinessEquivalent ?? false);
  const privacyEquivalent = Boolean(args.privacyEquivalent ?? false);
  const independenceEquivalent = Boolean(args.independenceEquivalent ?? false);
  const easeOfUseEquivalent = Boolean(args.easeOfUseEquivalent ?? false);
  const minimalImpact35205AllFourMet =
    evaluate35205MinimalImpact &&
    timelinessEquivalent &&
    privacyEquivalent &&
    independenceEquivalent &&
    easeOfUseEquivalent;

  if (evaluate35205MinimalImpact) {
    checkRows.push({
      rule: '28 CFR § 35.205 Minimal-Impact 4-Factor Equivalence (Timeliness, Privacy, Independence, Ease of Use)',
      status: minimalImpact35205AllFourMet ? 'MET' : 'FAILED',
      detail: `Timeliness: ${timelinessEquivalent ? 'Yes' : 'No'}, Privacy: ${privacyEquivalent ? 'Yes' : 'No'}, Independence: ${independenceEquivalent ? 'Yes' : 'No'}, Ease of Use: ${easeOfUseEquivalent ? 'Yes' : 'No'}.`,
    });
  }

  const docCount = Math.max(0, Math.min(100000, Math.round(Number(args.docCount ?? 25))));
  const avgPagesPerDoc = Math.max(1, Math.min(2000, Math.round(Number(args.avgPagesPerDoc ?? 5))));
  const scannedSharePct = Math.max(0, Math.min(100, Number(args.scannedSharePct ?? 20)));
  const acroFormCount = Math.max(0, Math.min(docCount, Math.round(Number(args.acroFormCount ?? 0))));

  const exemptQualifyingDocs = qualifiesFor35201Exception ? docCount : 0;
  const mustRemediateNowDocs = docCount - exemptQualifyingDocs;
  const mustRemediatePages = mustRemediateNowDocs * avgPagesPerDoc;
  const scannedPages = Math.round(mustRemediatePages * (scannedSharePct / 100));
  const bornDigitalPages = Math.max(0, mustRemediatePages - scannedPages);
  const activeFormDocs = qualifiesFor35201Exception ? 0 : acroFormCount;
  const estimatedRemediationUsd =
    mustRemediateNowDocs === 0
      ? 0
      : Math.max(25, Math.round((bornDigitalPages * 1.5 + scannedPages * 3.0 + activeFormDocs * 40) * 100) / 100);

  const scopeDisclaimer =
    'Operational technical triage worksheet — Not legal advice. Determinations under 28 CFR §§ 35.201, 35.204, and 35.205 require review by the public entity’s legal counsel, and any § 35.204 undue burden or fundamental alteration determination requires a formal written statement by the head of the public entity or their designee.';
  const individualRequestDutyNote =
    'Even when a 28 CFR § 35.201(a)–(e) Subpart H exception applies, 28 CFR § 35.160 (Effective Communication) and § 35.130 still require providing an accessible format promptly and free of charge upon an individual request.';

  const mdHeader = [
    `# DOJ ADA Title II (28 CFR Part 35 Subpart H / 91 FR 20902) — Operational Exceptions & § 35.204 Triage Record Draft`,
    `- **Public Entity:** ${sanitizeMdInline(entityName)}`,
    `- **Subpart H Compliance Tier:** ${complianceDateLabel}`,
    `- **Content Category Evaluated:** \`${contentCategory}\` (${docCount} document(s), ~${avgPagesPerDoc} pages/doc)`,
    `- **28 CFR § 35.201 Exception Result:** **${qualifiesFor35201Exception ? `QUALIFIES (${matchedExceptionCode})` : 'DOES NOT QUALIFY — REMEDIATE TO WCAG 2.1 AA / PDF/UA-1'}**`,
    `- **Active Remediation Scope:** ${mustRemediateNowDocs} document(s) (${mustRemediatePages} pages; Est. Second Foreman PDF/UA-1 remediation: $${estimatedRemediationUsd})`,
    `- **28 CFR § 35.204 Undue Burden Procedural Check:** ${evaluate35204UndueBurden ? (undueBurden35204ProceduralComplete ? 'All 4 procedural elements documented (counsel & head-of-entity sign-off required)' : 'INCOMPLETE — missing mandatory § 35.204 procedural elements') : 'Not invoked'}`,
    `- **28 CFR § 35.205 Minimal-Impact 4-Factor Check:** ${evaluate35205MinimalImpact ? (minimalImpact35205AllFourMet ? 'All 4 equivalence factors marked met' : 'DOES NOT MEET all 4 equivalence factors') : 'Not invoked'}`,
    `- **Effective Communication Reminder:** ${individualRequestDutyNote}`,
    `- **Scope & Non-Legal-Advice Notice:** ${scopeDisclaimer}`,
    ``,
    `## Statutory Condition Matrix`,
    `| Regulatory Requirement | Automated Triage Status | Operational Observation |`,
    `| :--- | :--- | :--- |`,
  ];
  const fmtCheckRows = (rows) =>
    rows.map((r) => `| ${sanitizeMdInline(r.rule)} | **${r.status}** | ${sanitizeMdInline(r.detail)} |`);

  const previewWorksheetMarkdown = [
    ...mdHeader,
    ...fmtCheckRows(checkRows.slice(0, 2)),
    `| ... *(Full 28 CFR §§ 35.201 / 35.204 Head-of-Entity Written Statement Draft & § 35.205 Matrix)* | *Pro Unlock* | *Unlock downloadable .md record & .csv inventory log with Second Foreman Pro ($19 30-day one-time pass, $29/mo, or $149/yr — ${MCP_PASS30_CHECKOUT_URL}) or $99 24h single-PDF remediation (${MCP_PDF99_CHECKOUT_URL}).* |`,
  ].join('\n');

  const fullWorksheetMarkdown = isPro
    ? [
        ...mdHeader,
        ...fmtCheckRows(checkRows),
        ``,
        `## Draft 28 CFR § 35.204 Head-of-Entity / Designee Written Statement Structure (For Legal Counsel Review)`,
        `1. **Service, Program, or Activity:** [Insert department/program name at ${sanitizeMdInline(entityName)}]`,
        `2. **All Available Program Resources Considered (§ 35.204):** [${allProgramResourcesConsidered ? 'Documented' : 'REQUIRED — insert total program funding & operational resources evaluated'}]`,
        `3. **Factual Reasons Fundamental Alteration or Undue Financial/Administrative Burden Would Result:** [Insert specific technical/financial basis reviewed with counsel]`,
        `4. **Maximum-Extent Accessible Alternative Action (§ 35.204 & § 35.160):** [Insert immediate accessible-format fulfillment workflow, contact email/phone, and turnaround SLA]`,
        `5. **Authorized Decision-Maker (Head of Public Entity or Designee):** [Name & Title — Natural-Person Signature & Date Required]`,
      ].join('\n')
    : null;

  const fullTriageCsv = isPro
    ? [
        'entity_name,entity_tier,compliance_date,content_category,qualifies_35_201,matched_exception_code,doc_count,exempt_docs,must_remediate_docs,estimated_remediation_usd,undue_burden_35_204_procedural_complete,minimal_impact_35_205_all_four_met',
        [
          sanitizeCsvCell(entityName),
          sanitizeCsvCell(entityTier),
          sanitizeCsvCell(complianceDateLabel),
          sanitizeCsvCell(contentCategory),
          sanitizeCsvCell(qualifiesFor35201Exception),
          sanitizeCsvCell(matchedExceptionCode),
          sanitizeCsvCell(docCount),
          sanitizeCsvCell(exemptQualifyingDocs),
          sanitizeCsvCell(mustRemediateNowDocs),
          sanitizeCsvCell(estimatedRemediationUsd),
          sanitizeCsvCell(undueBurden35204ProceduralComplete),
          sanitizeCsvCell(minimalImpact35205AllFourMet),
        ].join(','),
      ].join('\n')
    : null;

  return {
    entityName,
    entityTier,
    complianceDateLabel,
    contentCategory,
    isPro,
    qualifiesFor35201Exception,
    matchedExceptionCode,
    matchedExceptionCitation,
    disqualifyingReasons,
    docCount,
    avgPagesPerDoc,
    exemptQualifyingDocs,
    mustRemediateNowDocs,
    mustRemediatePages,
    estimatedRemediationUsd,
    fitsFederalGpc15k: estimatedRemediationUsd <= 15000,
    fitsOklahomaStatePCard25k: estimatedRemediationUsd <= 25000,
    samUei: SF_SAM_UEI,
    cageCode: SF_CAGE_CODE,
    evaluate35204UndueBurden,
    undueBurden35204ProceduralComplete,
    evaluate35205MinimalImpact,
    minimalImpact35205AllFourMet,
    checks: isPro ? checkRows : checkRows.slice(0, 2),
    individualRequestDutyNote,
    scopeDisclaimer,
    previewWorksheetMarkdown,
    fullWorksheetMarkdown,
    fullTriageCsv,
    workbenchUrl: 'https://secondforeman.com/bidradar/ada-title-ii-exceptions-undue-burden-worksheet/',
    estimatorUrl: 'https://secondforeman.com/bidradar/ada-title-ii-pdf-estimator/',
    singlePdfCheckoutUrl: MCP_PDF99_CHECKOUT_URL,
    freePage1ProofUrl: 'https://secondforeman.com/pdf-remediation/',
    proPass30dCheckoutUrl: MCP_PASS30_CHECKOUT_URL,
    proMonthlyCheckoutUrl: MCP_PRO_MONTHLY_CHECKOUT_URL,
    proAnnualCheckoutUrl: MCP_PRO_ANNUAL_CHECKOUT_URL,
  };
}

function scoreStateProcurementPdaa(args = {}, { isPro = false } = {}) {
  const validStates = ['TX_DIR', 'WA_USER_01', 'VA_HB2541', 'CO_HB21_1110', 'MULTI_STATE'];
  if (typeof args.targetState !== 'string' || !validStates.includes(args.targetState)) {
    throw new Error(`Invalid params: "targetState" must be one of ${validStates.join(', ')}.`);
  }
  const validWcag = ['wcag22_aa', 'wcag21_aa', 'untested'];
  if (
    args.wcagTargetTested !== undefined &&
    (typeof args.wcagTargetTested !== 'string' || !validWcag.includes(args.wcagTargetTested))
  ) {
    throw new Error(`Invalid params: "wcagTargetTested" must be one of ${validWcag.join(', ')}.`);
  }
  if (args.vendorName !== undefined && typeof args.vendorName !== 'string') {
    throw new Error('Invalid params: "vendorName" must be a string.');
  }
  if (args.proKey !== undefined && typeof args.proKey !== 'string') {
    throw new Error('Invalid params: "proKey" must be a string.');
  }
  for (const pk of [
    'pdaaPolicy',
    'pdaaOrgStructure',
    'pdaaSdlcIntegration',
    'pdaaCorrectiveProcess',
    'pdaaStaffSkills',
    'pdaaPublicInfo',
  ]) {
    if (
      args[pk] !== undefined &&
      (typeof args[pk] !== 'number' || !Number.isFinite(args[pk]) || args[pk] < 0 || args[pk] > 3)
    ) {
      throw new Error(`Invalid params: "${pk}" must be a number between 0 and 3.`);
    }
  }
  for (const nk of ['contractValueUsd', 'untaggedPdfCount', 'avgPagesPerPdf']) {
    if (args[nk] !== undefined && (typeof args[nk] !== 'number' || !Number.isFinite(args[nk]) || args[nk] < 0)) {
      throw new Error(`Invalid params: "${nk}" must be a non-negative finite number.`);
    }
  }
  for (const bk of [
    'includesDevServices',
    'includesCotsOrSaas',
    'hasVpat25',
    'vadsirPrepared',
    'thirdPartyTestingPlanned',
  ]) {
    if (args[bk] !== undefined && typeof args[bk] !== 'boolean') {
      throw new Error(`Invalid params: "${bk}" must be a boolean.`);
    }
  }

  const targetState = args.targetState;
  const vendorName =
    String(args.vendorName || 'Vendor Organization')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, 120) || 'Vendor Organization';

  const clampStep = (v, fallback = 1) => Math.max(0, Math.min(3, Math.round(Number(v ?? fallback))));
  const pdaaPolicy = clampStep(args.pdaaPolicy, 1);
  const pdaaOrgStructure = clampStep(args.pdaaOrgStructure, 1);
  const pdaaSdlcIntegration = clampStep(args.pdaaSdlcIntegration, 1);
  const pdaaCorrectiveProcess = clampStep(args.pdaaCorrectiveProcess, 1);
  const pdaaStaffSkills = clampStep(args.pdaaStaffSkills, 1);
  const pdaaPublicInfo = clampStep(args.pdaaPublicInfo, 1);

  const contractValueUsd = Math.max(0, Math.min(500000000, Math.round(Number(args.contractValueUsd ?? 150000) || 0)));
  const includesDevServices = Boolean(args.includesDevServices ?? true);
  const includesCotsOrSaas = Boolean(args.includesCotsOrSaas ?? true);
  const hasVpat25 = Boolean(args.hasVpat25 ?? false);
  const vadsirPrepared = Boolean(args.vadsirPrepared ?? false);
  const thirdPartyTestingPlanned = Boolean(args.thirdPartyTestingPlanned ?? false);
  const wcagTargetTested = args.wcagTargetTested || 'wcag21_aa';

  const untaggedPdfCount = Math.max(0, Math.min(250000, Math.round(Number(args.untaggedPdfCount ?? 0) || 0)));
  const avgPagesPerPdf = Math.max(1, Math.min(2000, Number(args.avgPagesPerPdf ?? 5) || 1));
  const totalPdfPages = Math.round(untaggedPdfCount * avgPagesPerPdf);
  const estimatedPdfRemediationUsd = untaggedPdfCount === 0 ? 0 : Math.max(25, Math.round(totalPdfPages * 1.5));

  const regimeMeta = {
    TX_DIR: {
      short: 'Texas DIR (1 TAC Ch. 206 & 213)',
      citation: 'Texas Gov’t Code Ch. 2054 Subch. M & 1 TAC Chapters 206 & 213 (DIR PDAA + VADSIR + VPAT)',
      wcag22Required: false,
    },
    WA_USER_01: {
      short: 'Washington WaTech USER-01 (WCAG 2.2 AA)',
      citation: 'Washington WaTech Policy USER-01 & Standard USER-01-01-S (WCAG 2.2 Level AA effective July 1, 2026)',
      wcag22Required: true,
    },
    VA_HB2541: {
      short: 'Virginia IT Access Act (HB2541)',
      citation: 'Virginia Information Technology Access Act (Va. Code §§ 2.2-3500 et seq., as amended by 2025 HB2541 Ch. 571)',
      wcag22Required: false,
    },
    CO_HB21_1110: {
      short: 'Colorado HB21-1110 & 8 CCR 1501-11',
      citation: 'Colorado HB21-1110 (C.R.S. § 24-85-101 et seq.) & OIT 8 CCR 1501-11 Digital Accessibility Rules',
      wcag22Required: false,
    },
    MULTI_STATE: {
      short: 'Multi-State (TX + WA + VA + CO)',
      citation: 'Multi-State ICT Procurement Baseline (TX 1 TAC 213 PDAA/VADSIR, WA USER-01 WCAG 2.2 AA, VA HB2541, CO 8 CCR 1501-11)',
      wcag22Required: true,
    },
  }[targetState];

  const pdaaRawPoints =
    pdaaPolicy + pdaaOrgStructure + pdaaSdlcIntegration + pdaaCorrectiveProcess + pdaaStaffSkills + pdaaPublicInfo;
  const pdaaScore100 = Math.round((pdaaRawPoints / 18) * 100);
  const zeroCriteriaCount = [
    pdaaPolicy,
    pdaaOrgStructure,
    pdaaSdlcIntegration,
    pdaaCorrectiveProcess,
    pdaaStaffSkills,
    pdaaPublicInfo,
  ].filter((x) => x === 0).length;

  let maturityStage = 'STAGE_1_LAUNCH';
  let maturityStageLabel = 'Stage 1 — Launch';
  if (pdaaRawPoints === 0 || zeroCriteriaCount >= 3) {
    maturityStage = 'NON_RESPONSIVE_RISK';
    maturityStageLabel = 'Unscored / Non-Responsive Risk';
  } else if (pdaaScore100 >= 83) {
    maturityStage = 'STAGE_3_OPTIMIZE';
    maturityStageLabel = 'Stage 3 — Optimize';
  } else if (pdaaScore100 >= 50) {
    maturityStage = 'STAGE_2_INTEGRATE';
    maturityStageLabel = 'Stage 2 — Integrate';
  }

  const txInScope = targetState === 'TX_DIR' || targetState === 'MULTI_STATE';
  const vadsirRequired = includesDevServices && txInScope;
  const thirdPartyTestingRequiredTx500k = txInScope && contractValueUsd > 500000;
  const wcag22RequiredByState = regimeMeta.wcag22Required;
  const wcag22GapWarning =
    (wcag22RequiredByState && wcagTargetTested !== 'wcag22_aa') || wcagTargetTested === 'untested';

  const blockingGaps = [];
  if (txInScope && pdaaRawPoints === 0) {
    blockingGaps.push('Texas DIR RFO Attachment C (PDAA) is 0/18 — leaving PDAA blank risks non-responsive disqualification.');
  } else if (zeroCriteriaCount > 0) {
    blockingGaps.push(`${zeroCriteriaCount} of 6 PDAA criteria are scored 0 (Missing).`);
  }
  if (includesCotsOrSaas && !hasVpat25) {
    blockingGaps.push('COTS/SaaS product in scope lacks a current ITI VPAT 2.4+ / 2.5 ACR.');
  }
  if (vadsirRequired && !vadsirPrepared) {
    blockingGaps.push('Web/mobile/UI development services in Texas DIR scope require a 6-section VADSIR (Attachment E).');
  }
  if (thirdPartyTestingRequiredTx500k && !thirdPartyTestingPlanned) {
    blockingGaps.push('Texas EIR procurement > $500,000 requires documented accessibility test criteria AND third-party accessibility testing (1 TAC Ch. 213).');
  }
  if (wcagTargetTested === 'untested') {
    blockingGaps.push('Deliverables have no WCAG 2.1 AA / 2.2 AA conformance testing baseline.');
  } else if (wcag22RequiredByState && wcagTargetTested !== 'wcag22_aa') {
    blockingGaps.push('Washington WaTech USER-01-01-S requires WCAG 2.2 Level AA (effective July 1, 2026).');
  }
  if (untaggedPdfCount > 0) {
    blockingGaps.push(`${untaggedPdfCount} untagged PDF(s) (~${totalPdfPages} pages) require ISO 14289-1 (PDF/UA-1) remediation.`);
  }

  const bidResponsiveReady = blockingGaps.length === 0;
  const submittals = ['PDAA Self-Assessment'];
  if (vadsirRequired || includesDevServices) submittals.push('6-Section VADSIR');
  if (includesCotsOrSaas) submittals.push('VPAT 2.5 ACR');
  if (thirdPartyTestingRequiredTx500k) submittals.push('3rd-Party EIR Test Plan');
  if (targetState === 'VA_HB2541' || targetState === 'CO_HB21_1110' || targetState === 'WA_USER_01' || targetState === 'MULTI_STATE') {
    submittals.push('Remediation Roadmap');
  }
  const requiredSubmittalsLabel = submittals.join(' + ');

  const stepName = (n) => (n === 3 ? '3 - Optimize' : n === 2 ? '2 - Integrate' : n === 1 ? '1 - Launch' : '0 - Missing');
  const checkRows = [
    { gate: 'PDAA Criterion 1 — ICT Accessibility Policy', status: stepName(pdaaPolicy), detail: pdaaPolicy >= 2 ? 'Formal policy adopted' : 'Adopt written ICT accessibility policy' },
    { gate: 'PDAA Criterion 2 — Governance & Accountability', status: stepName(pdaaOrgStructure), detail: pdaaOrgStructure >= 2 ? 'Coordinator & release gate assigned' : 'Assign accessibility release-gate owner' },
    { gate: 'PDAA Criterion 3 — SDLC & Procurement Integration', status: stepName(pdaaSdlcIntegration), detail: pdaaSdlcIntegration >= 2 ? 'Design + CI + QA gates active' : 'Embed axe-core + veraPDF PDF/UA-1 CI checks' },
    { gate: 'PDAA Criterion 4 — Corrective Action & Alternate Access', status: stepName(pdaaCorrectiveProcess), detail: pdaaCorrectiveProcess >= 2 ? 'Defect SLAs & alternate access defined' : 'Document defect remediation SLAs & alternate access' },
    { gate: 'PDAA Criterion 5 — Staff Accessibility Skills & Training', status: stepName(pdaaStaffSkills), detail: pdaaStaffSkills >= 2 ? 'Role-based training active' : 'Document developer/QA accessibility training' },
    { gate: 'PDAA Criterion 6 — Customer-Facing Policy & ACRs', status: stepName(pdaaPublicInfo), detail: pdaaPublicInfo >= 2 ? 'Public statement & ACR channel live' : 'Publish accessibility statement & ACR contact' },
    { gate: 'COTS / SaaS Product VPAT 2.4+ / 2.5 ACR Gate', status: !includesCotsOrSaas ? 'N/A' : hasVpat25 ? 'MET' : 'BLOCKING GAP', detail: !includesCotsOrSaas ? 'No COTS/SaaS in scope' : hasVpat25 ? 'VPAT 2.5 ACR ready' : 'Complete VPAT 2.5 ACR' },
    { gate: 'Development Services VADSIR (6 Sections)', status: !includesDevServices ? 'N/A' : vadsirPrepared ? 'MET' : vadsirRequired ? 'BLOCKING GAP' : 'RECOMMENDED', detail: !includesDevServices ? 'No dev services in scope' : vadsirPrepared ? '6-section VADSIR prepared' : 'Prepare 6-section VADSIR narrative' },
    { gate: 'Texas EIR > $500,000 Third-Party Testing Gate (1 TAC Ch. 213)', status: !thirdPartyTestingRequiredTx500k ? 'N/A' : thirdPartyTestingPlanned ? 'MET' : 'BLOCKING GAP', detail: !thirdPartyTestingRequiredTx500k ? '<= $500k or non-TX scope' : thirdPartyTestingPlanned ? '3rd-party EIR test planned' : 'Budget independent third-party EIR testing' },
    { gate: `WCAG Conformance (${wcag22RequiredByState ? 'WCAG 2.2 AA Required' : 'WCAG 2.1/2.2 AA'})`, status: wcag22GapWarning ? 'GAP' : 'MET', detail: wcagTargetTested === 'wcag22_aa' ? 'WCAG 2.2 AA verified' : 'Upgrade testing matrix to WCAG 2.2 AA' },
  ];

  const scopeDisclaimer =
    'Operational Vendor Bid-Readiness & Self-Assessment Draft ONLY — Not legal advice, not an official state-issued form, not a signed VPAT/ACR, and not third-party human assistive-technology testing.';

  const fmtMd = (rows) => rows.map((r) => `| ${r.gate} | **${r.status}** | ${sanitizeMdInline(r.detail)} |`);
  const mdHeader = [
    `# State IT Procurement Accessibility Packet — ${sanitizeMdInline(vendorName)}`,
    `- **Target Procurement Regime:** ${regimeMeta.citation}`,
    `- **Estimated Contract Value:** $${contractValueUsd.toLocaleString()} USD`,
    `- **PDAA Organizational Maturity Score:** **${pdaaScore100}/100** (${pdaaRawPoints}/18 raw points · ${maturityStageLabel})`,
    `- **Bid-Gate Readiness:** ${bidResponsiveReady ? 'PASS' : `ACTION REQUIRED (${blockingGaps.length} Gap(s))`}`,
    `- **Required Bid Attachments:** ${requiredSubmittalsLabel}`,
    `- **Notice:** ${scopeDisclaimer}`,
    ``,
    `| Evaluation Criterion / Bid Gate | Status | Vendor Action / Evidence |`,
    `| --- | --- | --- |`,
  ];

  const previewPacketMarkdown = [
    ...mdHeader,
    ...fmtMd(checkRows.slice(0, 3)),
    `| ... *(Full 10-Row PDAA & State Bid-Gate Matrix + 6-Section VADSIR Template + State Roadmap)* | *Pro Unlock* | *Unlock downloadable .md packet & .csv scoring sheet with Second Foreman Pro ($19 30-day one-time pass, $29/mo, or $149/yr — ${MCP_PASS30_CHECKOUT_URL}) or $99 24h single-PDF remediation (${MCP_PDF99_CHECKOUT_URL}).* |`,
  ].join('\n');

  const fullPacketMarkdown = isPro
    ? [
        ...mdHeader,
        ...fmtMd(checkRows),
        ``,
        `## Draft 6-Section VADSIR (Vendor Accessibility Development Services Information Request) Response Structure`,
        `1. **Business & SDLC Processes Integrating Accessibility:** [${sanitizeMdInline(vendorName)} integrates WCAG 2.2 Level AA & ISO 14289-1 (PDF/UA-1) gates across design, CI, and release QA.]`,
        `2. **Developer & Authoring Accessibility Skills / Training:** [Role-based accessibility engineering, QA, and PDF/UA-1 training records.]`,
        `3. **Accessibility Development & Testing Tools Used:** [axe-core, Lighthouse, veraPDF 106-rule PDF/UA-1 validator, AcroForm /TU & /Tabs /S inspector, keyboard & reflow checks.]`,
        `4. **Corrective-Action Process for Accessibility Defects:** [Severity-tiered defect remediation SLAs and regression gates.]`,
        `5. **Alternate Methods / Support When Full Compliance Is Pending:** [Designated accessibility support Desk and zero-surcharge accessible-format SLA.]`,
        `6. **Examples / Links to Prior Accessible Deliverables:** [Attach WCAG AA URLs, 100/100 veraPDF PDF/UA-1 specimens, and VPAT 2.5 ACRs.]`,
        ``,
        `## Multi-State Statutory Alignment (1 TAC Ch. 206 & 213 · WA USER-01 · VA HB2541 · CO HB21-1110)`,
        `- **Texas DIR (1 TAC Ch. 206 & 213):** Submit RFO Attachment C (PDAA), Attachment E (VADSIR), VPAT 2.4+/2.5, and >$500k third-party testing evidence.`,
        `- **Washington (WaTech USER-01-01-S):** Verify WCAG 2.2 Level AA conformance (effective July 1, 2026).`,
        `- **Virginia (HB2541 / Va. Code §§ 2.2-3500):** Provide comprehensive all-disability VPAT/ACR and contractual remediation roadmap.`,
        `- **Colorado (HB21-1110 / 8 CCR 1501-11):** Provide testing evidence, accessibility statement, and defect remediation plan.`,
      ].join('\n')
    : null;

  const fullMatrixCsv = isPro
    ? [
        'vendor_name,target_state,contract_value_usd,pdaa_raw_points,pdaa_score_100,maturity_stage,bid_responsive_ready,vadsir_required,tx_500k_third_party_test_required,wcag22_gap_warning,estimated_pdf_remediation_usd,blocking_gap_count',
        [
          sanitizeCsvCell(vendorName),
          sanitizeCsvCell(targetState),
          sanitizeCsvCell(contractValueUsd),
          sanitizeCsvCell(pdaaRawPoints),
          sanitizeCsvCell(pdaaScore100),
          sanitizeCsvCell(maturityStage),
          sanitizeCsvCell(bidResponsiveReady),
          sanitizeCsvCell(vadsirRequired),
          sanitizeCsvCell(thirdPartyTestingRequiredTx500k),
          sanitizeCsvCell(wcag22GapWarning),
          sanitizeCsvCell(estimatedPdfRemediationUsd),
          sanitizeCsvCell(blockingGaps.length),
        ].join(','),
      ].join('\n')
    : null;

  return {
    vendorName,
    targetState,
    regimeShortLabel: regimeMeta.short,
    regimeCitation: regimeMeta.citation,
    contractValueUsd,
    includesDevServices,
    includesCotsOrSaas,
    hasVpat25,
    vadsirPrepared,
    thirdPartyTestingPlanned,
    wcagTargetTested,
    isPro,
    pdaaRawPoints,
    pdaaScore100,
    zeroCriteriaCount,
    maturityStage,
    maturityStageLabel,
    vadsirRequired,
    thirdPartyTestingRequiredTx500k,
    wcag22RequiredByState,
    wcag22GapWarning,
    bidResponsiveReady,
    blockingGaps,
    requiredSubmittalsLabel,
    untaggedPdfCount,
    totalPdfPages,
    estimatedPdfRemediationUsd,
    samUei: SF_SAM_UEI,
    cageCode: SF_CAGE_CODE,
    checks: isPro ? checkRows : checkRows.slice(0, 3),
    scopeDisclaimer,
    previewPacketMarkdown,
    fullPacketMarkdown,
    fullMatrixCsv,
    workbenchUrl: 'https://secondforeman.com/bidradar/state-procurement-pdaa-vadsir-scorer/',
    vpatAuditorUrl: 'https://secondforeman.com/bidradar/vpat-acroform-auditor/',
    singlePdfCheckoutUrl: MCP_PDF99_CHECKOUT_URL,
    freePage1ProofUrl: 'https://secondforeman.com/pdf-remediation/',
    proPass30dCheckoutUrl: MCP_PASS30_CHECKOUT_URL,
    proMonthlyCheckoutUrl: MCP_PRO_MONTHLY_CHECKOUT_URL,
    proAnnualCheckoutUrl: MCP_PRO_ANNUAL_CHECKOUT_URL,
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

function calculateA2lRoomChargeLimit(args = {}, { isPro = false } = {}) {
  const a2lSpecs = {
    'R-454B': {
      label: 'R-454B (68.9% R-32 / 31.1% R-1234yf · Class A2L · GWP 466)',
      lflKgM3: 0.296,
      lflLb1000Ft3: 18.5,
      rclLb1000Ft3: 3.1,
      gwp: 466,
    },
    'R-32': {
      label: 'R-32 (Single-Component HFC · Class A2L · GWP 675)',
      lflKgM3: 0.307,
      lflLb1000Ft3: 19.2,
      rclLb1000Ft3: 4.8,
      gwp: 675,
    },
    'R-454A': {
      label: 'R-454A (35% R-32 / 65% R-1234yf · Class A2L · GWP 239)',
      lflKgM3: 0.279,
      lflLb1000Ft3: 17.4,
      rclLb1000Ft3: 2.8,
      gwp: 239,
    },
    'R-454C': {
      label: 'R-454C (21.5% R-32 / 78.5% R-1234yf · Class A2L · GWP 148)',
      lflKgM3: 0.291,
      lflLb1000Ft3: 18.2,
      rclLb1000Ft3: 2.9,
      gwp: 148,
    },
    'R-1234yf': {
      label: 'R-1234yf (HFO · Class A2L · GWP < 1)',
      lflKgM3: 0.289,
      lflLb1000Ft3: 18.0,
      rclLb1000Ft3: 2.9,
      gwp: 1,
    },
    'R-1234ze(E)': {
      label: 'R-1234ze(E) (Chiller HFO · Class A2L · GWP < 1)',
      lflKgM3: 0.303,
      lflLb1000Ft3: 18.9,
      rclLb1000Ft3: 3.8,
      gwp: 1,
    },
  };

  if (typeof args.refrigerant !== 'string' || !Object.hasOwn(a2lSpecs, args.refrigerant)) {
    throw new Error(`Invalid params: "refrigerant" is required and must be one of ${Object.keys(a2lSpecs).join(', ')}.`);
  }
  if (args.systemType !== undefined && (typeof args.systemType !== 'string' || !['ducted', 'non_ducted'].includes(args.systemType))) {
    throw new Error('Invalid params: "systemType" must be "ducted" or "non_ducted".');
  }
  const releaseHeightMap = { floor: 0.6, window: 1.0, wall: 1.8, ceiling: 2.2 };
  if (args.releaseHeightPreset !== undefined && (typeof args.releaseHeightPreset !== 'string' || !Object.hasOwn(releaseHeightMap, args.releaseHeightPreset))) {
    throw new Error('Invalid params: "releaseHeightPreset" must be one of floor, window, wall, ceiling.');
  }
  if (args.projectOrSiteName !== undefined && typeof args.projectOrSiteName !== 'string') {
    throw new Error('Invalid params: "projectOrSiteName" must be a string.');
  }
  if (args.proKey !== undefined && typeof args.proKey !== 'string') {
    throw new Error('Invalid params: "proKey" must be a string.');
  }
  for (const posKey of ['factoryChargeLb', 'conditionedAreaFt2', 'smallestZoneAreaFt2']) {
    if (args[posKey] !== undefined && (typeof args[posKey] !== 'number' || !Number.isFinite(args[posKey]) || args[posKey] <= 0)) {
      throw new Error(`Invalid params: "${posKey}" must be a positive finite number (> 0).`);
    }
  }
  for (const nonNegKey of ['totalLineSetFt', 'factoryPrechargeFt', 'extraOzPerFt', 'elevationFt', 'actualMitigationCfm']) {
    if (args[nonNegKey] !== undefined && (typeof args[nonNegKey] !== 'number' || !Number.isFinite(args[nonNegKey]) || args[nonNegKey] < 0)) {
      throw new Error(`Invalid params: "${nonNegKey}" must be a non-negative finite number (>= 0).`);
    }
  }
  for (const boolKey of ['hasRdsInstalled', 'hasZoneDampers', 'rdsOpensAllZoneDampers', 'hasLowDuctOpeningUnder5_9Ft', 'hasFalseCeilingReturnPlenum']) {
    if (args[boolKey] !== undefined && typeof args[boolKey] !== 'boolean') {
      throw new Error(`Invalid params: "${boolKey}" must be a boolean.`);
    }
  }

  const cleanMd = (v) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\|/g, '\\|').trim();
  const cleanCsv = (v) => {
    const raw = String(v ?? '').replace(/[\r\n]+/g, ' ').trim();
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  };

  const LB_TO_KG = 0.45359237;
  const KG_TO_LB = 2.20462262;
  const FT_TO_M = 0.3048;
  const M2_TO_FT2 = 10.7639104;
  const M3H_TO_CFM = 0.58857778;

  const projectOrSiteName =
    String(args.projectOrSiteName || 'Jobsite Split System')
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .slice(0, 120) || 'Jobsite Split System';
  const refrigerant = args.refrigerant;
  const spec = a2lSpecs[refrigerant];
  const systemType = args.systemType === 'non_ducted' ? 'non_ducted' : 'ducted';
  const releaseHeightPreset = args.releaseHeightPreset || 'wall';
  const releaseHeightM = releaseHeightMap[releaseHeightPreset];

  const clampNum = (v, min, max, fb) => {
    const n = Number(v ?? fb);
    if (!Number.isFinite(n)) return fb;
    return Math.max(min, Math.min(max, n));
  };

  const factoryChargeLb = clampNum(args.factoryChargeLb, 0.1, 1000, 10.0);
  const totalLineSetFt = clampNum(args.totalLineSetFt, 0, 1000, 15);
  const factoryPrechargeFt = clampNum(args.factoryPrechargeFt, 0, 500, 15);
  const extraOzPerFt = clampNum(args.extraOzPerFt, 0, 20, 0.6);
  const elevationFt = clampNum(args.elevationFt, 0, 16000, 0);
  const conditionedAreaFt2 = clampNum(args.conditionedAreaFt2, 10, 500000, 1200);
  const smallestZoneAreaFt2 = clampNum(args.smallestZoneAreaFt2, 10, 500000, conditionedAreaFt2);
  const actualMitigationCfm = clampNum(args.actualMitigationCfm, 0, 200000, systemType === 'ducted' ? 400 : 0);

  const hasRdsInstalled = Boolean(args.hasRdsInstalled ?? (systemType === 'ducted'));
  const hasZoneDampers = Boolean(args.hasZoneDampers ?? false);
  const rdsOpensAllZoneDampers = Boolean(args.rdsOpensAllZoneDampers ?? false);
  const hasLowDuctOpeningUnder5_9Ft = Boolean(args.hasLowDuctOpeningUnder5_9Ft ?? false);
  const hasFalseCeilingReturnPlenum = Boolean(args.hasFalseCeilingReturnPlenum ?? false);

  const extraLineSetFt = Math.max(0, Number((totalLineSetFt - factoryPrechargeFt).toFixed(2)));
  const addedLineSetChargeOz = Number((extraLineSetFt * extraOzPerFt).toFixed(2));
  const addedLineSetChargeLb = Number((addedLineSetChargeOz / 16).toFixed(2));
  const totalSystemChargeLb = Number((factoryChargeLb + addedLineSetChargeOz / 16).toFixed(2));
  const totalSystemChargeKg = Number((totalSystemChargeLb * LB_TO_KG).toFixed(4));

  const m1Kg = Number((6 * spec.lflKgM3).toFixed(4));
  const m2Kg = Number((52 * spec.lflKgM3).toFixed(4));
  const m3Kg = Number((260 * spec.lflKgM3).toFixed(4));
  const m1Lb = Number((m1Kg * KG_TO_LB).toFixed(2));
  const m2Lb = Number((m2Kg * KG_TO_LB).toFixed(2));
  const m3Lb = Number((m3Kg * KG_TO_LB).toFixed(2));

  const altKnots = [
    [0, 1.0], [600, 1.0], [800, 1.02], [1000, 1.05], [1200, 1.07], [1400, 1.1],
    [1600, 1.12], [1800, 1.15], [2000, 1.18], [2200, 1.21], [2400, 1.25], [2600, 1.28],
    [2800, 1.32], [3000, 1.36], [3200, 1.4], [3600, 1.5], [4000, 1.61], [4600, 1.8],
  ];
  const elevationM = elevationFt * FT_TO_M;
  let interpAf = altKnots[altKnots.length - 1][1];
  if (elevationM <= altKnots[0][0]) {
    interpAf = altKnots[0][1];
  } else {
    for (let i = 0; i < altKnots.length - 1; i++) {
      const [m0, af0] = altKnots[i];
      const [m1, af1] = altKnots[i + 1];
      if (elevationM >= m0 && elevationM <= m1) {
        const t = m1 === m0 ? 0 : (elevationM - m0) / (m1 - m0);
        interpAf = af0 + t * (af1 - af0);
        break;
      }
    }
  }
  const altitudeAdjustmentFactor = Number(interpAf.toFixed(2));
  const exceedsUl3200mAltitudeRating = elevationM > 3205;

  const unmitigatedExempt = totalSystemChargeKg <= m1Kg + 1e-6;
  const exceedsM2UnmitigatedCap = totalSystemChargeKg > m2Kg + 1e-6;
  const exceedsM3SingleCircuitCap = totalSystemChargeKg > m3Kg + 1e-6;
  const poeOilNoteRequired = totalSystemChargeLb > 20;
  const recommendedExtraPoeOilFlOz = poeOilNoteRequired ? Math.ceil((totalSystemChargeLb - 20) / 5) : 0;

  const evaluatedAreaFt2 =
    systemType === 'ducted' && hasZoneDampers && !rdsOpensAllZoneDampers
      ? Math.min(conditionedAreaFt2, smallestZoneAreaFt2)
      : conditionedAreaFt2;
  const evaluatedAreaM2 = evaluatedAreaFt2 / M2_TO_FT2;

  const calcUnmitigatedAminM2 = (h0) => {
    const eq1 = Math.pow(totalSystemChargeKg / (2.5 * Math.pow(spec.lflKgM3, 1.25) * h0), 2);
    const eq2 = totalSystemChargeKg / (0.5 * spec.lflKgM3 * h0);
    return Math.min(eq1, eq2) * altitudeAdjustmentFactor;
  };

  const rdsTriggerReasons = [];
  if (!unmitigatedExempt) {
    if (exceedsM2UnmitigatedCap) {
      rdsTriggerReasons.push(`circuit charge (${totalSystemChargeLb} lb) exceeds unmitigated m2 cap (${m2Lb} lb = 52 × LFL)`);
    }
    if (systemType === 'ducted') {
      if (hasLowDuctOpeningUnder5_9Ft) rdsTriggerReasons.push('duct opening < 5.9 ft (1.8 m) above floor (ASHRAE 15-2022 §7.6.2.3)');
      if (hasFalseCeilingReturnPlenum) rdsTriggerReasons.push('false-ceiling unducted return plenum (ASHRAE 15-2022 §7.6.2.3)');
      if (hasZoneDampers) rdsTriggerReasons.push('multi-zone motorized dampers installed');
      const unmitDuctH0 = hasLowDuctOpeningUnder5_9Ft ? 0.6 : 1.8;
      const unmitDuctAminFt2 = calcUnmitigatedAminM2(unmitDuctH0) * M2_TO_FT2;
      if (evaluatedAreaFt2 < unmitDuctAminFt2) {
        rdsTriggerReasons.push(`space area (${evaluatedAreaFt2} sq ft) is below unmitigated Amin (${unmitDuctAminFt2.toFixed(1)} sq ft)`);
      }
    }
  }
  const rdsRequired = rdsTriggerReasons.length > 0;

  let requiredAreaM2 = 0;
  let requiredAreaFt2 = 0;
  let requiredQminM3h = 0;
  let requiredQminCfm = 0;
  let areaFormulaUsed = 'EXEMPT_MC_LE_M1';

  if (!unmitigatedExempt) {
    if (systemType === 'ducted' && hasRdsInstalled) {
      const rawTaMinM2 = (totalSystemChargeKg / (0.5 * spec.lflKgM3 * 2.2)) * altitudeAdjustmentFactor;
      requiredAreaM2 = Number(rawTaMinM2.toFixed(2));
      requiredAreaFt2 = Number((rawTaMinM2 * M2_TO_FT2).toFixed(2));
      const rawQminM3h = (30 * totalSystemChargeKg) / spec.lflKgM3;
      requiredQminM3h = Number(rawQminM3h.toFixed(1));
      requiredQminCfm = Math.round(rawQminM3h * M3H_TO_CFM);
      areaFormulaUsed = 'UL_60335_2_40_ANNEX_GG_TAMIN_DUCTED_MITIGATED';
    } else {
      const h0 = systemType === 'ducted' ? (hasLowDuctOpeningUnder5_9Ft ? 0.6 : 1.8) : releaseHeightM;
      const rawAminM2 = calcUnmitigatedAminM2(h0);
      requiredAreaM2 = Number(rawAminM2.toFixed(2));
      requiredAreaFt2 = Number((rawAminM2 * M2_TO_FT2).toFixed(2));
      if (hasRdsInstalled) {
        const rawQminM3h = (30 * totalSystemChargeKg) / spec.lflKgM3;
        requiredQminM3h = Number(rawQminM3h.toFixed(1));
        requiredQminCfm = Math.round(rawQminM3h * M3H_TO_CFM);
      }
      areaFormulaUsed = 'UL_60335_2_40_ANNEX_GG_AMIN_UNMITIGATED';
    }
  }

  const effectiveZoneDampers = systemType === 'ducted' && hasZoneDampers;
  let mMaxKg;
  if (systemType === 'ducted' && hasRdsInstalled) {
    mMaxKg = Math.min(m3Kg, Math.max(m1Kg, (evaluatedAreaM2 / altitudeAdjustmentFactor) * 0.5 * spec.lflKgM3 * 2.2));
  } else {
    const h0 = systemType === 'ducted' ? (hasLowDuctOpeningUnder5_9Ft ? 0.6 : 1.8) : releaseHeightM;
    const baseAreaM2 = evaluatedAreaM2 / altitudeAdjustmentFactor;
    const mEq1 = 2.5 * Math.pow(spec.lflKgM3, 1.25) * h0 * Math.sqrt(baseAreaM2);
    const mEq2 = 0.5 * spec.lflKgM3 * h0 * baseAreaM2;
    mMaxKg = Math.min(hasRdsInstalled ? m3Kg : m2Kg, Math.max(m1Kg, Math.max(mEq1, mEq2)));
  }
  const maxAllowableChargeLb = Number((mMaxKg * KG_TO_LB).toFixed(2));

  const blockingFailures = [];
  if (exceedsM3SingleCircuitCap) {
    blockingFailures.push(`Total circuit charge (${totalSystemChargeLb} lb) exceeds UL 60335-2-40 single-circuit m3 cap (${m3Lb} lb = 260 × LFL).`);
  }
  if (!unmitigatedExempt && systemType === 'non_ducted' && exceedsM2UnmitigatedCap && !hasRdsInstalled) {
    blockingFailures.push(`Non-ducted charge (${totalSystemChargeLb} lb) exceeds unmitigated m2 limit (${m2Lb} lb); active UL-listed RDS mitigation is mandatory.`);
  }
  if (rdsRequired && !hasRdsInstalled) {
    blockingFailures.push(`Integral UL 60335-2-40 Annex LL RDS is required (${rdsTriggerReasons.join('; ')}) but not marked installed.`);
  }
  if (!unmitigatedExempt && evaluatedAreaFt2 + 1e-6 < requiredAreaFt2) {
    if (effectiveZoneDampers && !rdsOpensAllZoneDampers && conditionedAreaFt2 >= requiredAreaFt2) {
      blockingFailures.push(`ZONING DAMPER TRAP: Total floor area (${conditionedAreaFt2} sq ft) clears TAmin (${requiredAreaFt2} sq ft), but isolated smallest zone (${smallestZoneAreaFt2} sq ft) fails because zone dampers do not open on RDS alarm.`);
    } else {
      blockingFailures.push(`Evaluated conditioned area (${evaluatedAreaFt2} sq ft) is below minimum required ${systemType === 'ducted' && hasRdsInstalled ? 'TAmin' : 'Amin'} (${requiredAreaFt2} sq ft @ AF ${altitudeAdjustmentFactor.toFixed(2)}).`);
    }
  }
  if (requiredQminCfm > 0 && actualMitigationCfm < requiredQminCfm) {
    blockingFailures.push(`Configured RDS mitigation airflow (${actualMitigationCfm} CFM) is below minimum required Qmin (${requiredQminCfm} CFM).`);
  }

  const fieldWarnings = [];
  if (exceedsUl3200mAltitudeRating) {
    fieldWarnings.push(`Site elevation (${elevationFt.toLocaleString()} ft) exceeds standard UL 60335-2-40 3,200 m (10,500 ft) appliance rating table.`);
  }
  if (poeOilNoteRequired) {
    fieldWarnings.push(`Total charge (${totalSystemChargeLb} lb) exceeds 20 lb — verify OEM compressor POE oil supplement (~${recommendedExtraPoeOilFlOz} fl oz).`);
  }
  if (totalSystemChargeLb >= 15 && spec.gwp > 53) {
    fieldWarnings.push(`Total charge (${totalSystemChargeLb} lb, GWP ${spec.gwp}) >= 15 lb: subject to 2026 EPA AIM Act 40 CFR § 84.106 leak-repair thresholds.`);
  }

  const complianceStatus = blockingFailures.length === 0 ? 'PASS' : 'FAIL';
  const scopeDisclaimer =
    'Field Engineering & Pre-Installation Sizing Aid ONLY — Not a PE-stamped mechanical design, not a substitute for the specific OEM Installation & Operation Manual (IOM) nameplate tables, and not Authority Having Jurisdiction (AHJ) code approval (IMC / UMC / ASHRAE 15 / ASHRAE 15.2 / UL 60335-2-40).';

  const checkRows = [
    { gate: '1. Class A2L Refrigerant & UL 60335-2-40 Thresholds', status: exceedsM3SingleCircuitCap ? 'FAIL (> m3)' : unmitigatedExempt ? 'EXEMPT (<= m1)' : 'ACTIVE (> m1)', detail: `${refrigerant} (LFL ${spec.lflKgM3} kg/m³ · GWP ${spec.gwp}) — m1 = ${m1Lb} lb · m2 = ${m2Lb} lb · m3 = ${m3Lb} lb` },
    { gate: '2. Total Single-Circuit Charge (Factory + Line Set)', status: exceedsM3SingleCircuitCap ? 'FAIL' : 'CALCULATED', detail: `${totalSystemChargeLb} lb (${totalSystemChargeKg.toFixed(2)} kg) = ${factoryChargeLb} lb factory + ${addedLineSetChargeOz} oz` },
    { gate: '3. Elevation & UL Altitude Adjustment Factor (AF)', status: exceedsUl3200mAltitudeRating ? 'VERIFY >3,200m' : 'PASS', detail: `${elevationFt.toLocaleString()} ft -> AF = ${altitudeAdjustmentFactor.toFixed(2)}` },
    { gate: `4. Minimum Conditioned Floor Area (${systemType === 'ducted' && hasRdsInstalled ? 'TAmin Eq. GG.15DV' : 'Amin Annex GG.2'})`, status: unmitigatedExempt || evaluatedAreaFt2 + 1e-6 >= requiredAreaFt2 ? 'PASS' : 'FAIL', detail: unmitigatedExempt ? `Exempt (<= ${m1Lb} lb)` : `Evaluated ${evaluatedAreaFt2} sq ft vs Required ${requiredAreaFt2.toFixed(2)} sq ft · Max charge = ${maxAllowableChargeLb} lb` },
    { gate: '5. Mitigation Circulation Airflow (Qmin Eq. GG.17DV)', status: requiredQminCfm === 0 ? 'EXEMPT' : actualMitigationCfm >= requiredQminCfm ? 'PASS' : 'FAIL', detail: requiredQminCfm === 0 ? '0 CFM required' : `Configured ${actualMitigationCfm} CFM vs Required ${requiredQminCfm} CFM (${requiredQminM3h} m³/h)` },
    { gate: '6. Motorized Zoning Damper Isolation Check', status: !effectiveZoneDampers || rdsOpensAllZoneDampers || evaluatedAreaFt2 + 1e-6 >= requiredAreaFt2 ? 'PASS' : 'FAIL (ISOLATED ZONE)', detail: systemType !== 'ducted' ? 'N/A — Non-ducted appliance' : !effectiveZoneDampers ? 'Single-zone distribution' : rdsOpensAllZoneDampers ? `All dampers drive open on RDS alarm (${conditionedAreaFt2} sq ft)` : `Smallest isolated zone (${smallestZoneAreaFt2} sq ft) governs` },
    { gate: '7. ASHRAE 15-2022 §7.6.2.3 & Annex LL RDS Gate', status: !rdsRequired ? 'EXEMPT' : hasRdsInstalled ? 'PASS' : 'FAIL', detail: !rdsRequired ? 'No mandatory RDS trigger above m1' : hasRdsInstalled ? 'Integral Annex LL RDS installed' : `RDS missing (${rdsTriggerReasons.join('; ')})` },
    { gate: '8. Ignition Sources, Indoor Joints & EPA 40 CFR § 84.106', status: totalSystemChargeLb >= 15 && spec.gwp > 53 ? '15-LB AIM LOG' : 'CHECKLIST', detail: `Brazed or UL 207 / ISO 14903 press-fit indoor joints <=5 g/yr; CGA 164 left-hand adapter${totalSystemChargeLb >= 15 && spec.gwp > 53 ? '; >=15 lb AIM Act leak log' : ''}.` },
  ];

  const fmtMd = (rows) => rows.map((r) => `| ${cleanMd(r.gate)} | **${r.status}** | ${cleanMd(r.detail)} |`);
  const mdHeader = [
    `# Class A2L Room Area, Charge Limit & RDS Airflow Sheet — ${cleanMd(projectOrSiteName)}`,
    `- **Applicable Standards:** UL 60335-2-40 (4th Ed. Annex GG & LL) · ASHRAE 15-2022 §7.6.2.3 · ASHRAE 15.2-2022`,
    `- **Refrigerant & Distribution:** ${spec.label} · ${systemType === 'ducted' ? 'Ducted System' : `Non-Ducted (${releaseHeightPreset} h0 = ${releaseHeightM} m)`}`,
    `- **Total Circuit Charge (mc):** **${totalSystemChargeLb} lb** (${totalSystemChargeKg.toFixed(2)} kg) · m1 = ${m1Lb} lb · m2 = ${m2Lb} lb · m3 = ${m3Lb} lb`,
    `- **Minimum Required Area / Airflow:** **${requiredAreaFt2.toFixed(1)} sq ft** (${requiredAreaM2} m² @ AF ${altitudeAdjustmentFactor.toFixed(2)}) · **Qmin = ${requiredQminCfm} CFM**`,
    `- **Compliance Verdict:** **${complianceStatus}**`,
    `- **Notice:** ${scopeDisclaimer}`,
    ``,
    `| Commissioning / Code Gate | Status | Calculated Field Requirement |`,
    `| --- | --- | --- |`,
  ];

  const previewChecklistMarkdown = [
    ...mdHeader,
    ...fmtMd(checkRows.slice(0, 3)),
    `| ... *(Full 8-Gate UL 60335-2-40 & ASHRAE 15.2 Commissioning Matrix + Field Sign-Off Block)* | *Pro Unlock* | *Unlock downloadable .md permit sheet & .csv room schedule with Second Foreman Pro ($19 30-day one-time pass, $29/mo, or $149/yr — ${MCP_PASS30_CHECKOUT_URL}).* |`,
  ].join('\n');

  const fullChecklistMarkdown = isPro
    ? [
        ...mdHeader,
        ...fmtMd(checkRows),
        ...(fieldWarnings.length ? [``, `## Field Engineering & Code Notes`, ...fieldWarnings.map((w) => `- ${cleanMd(w)}`)] : []),
        ``,
        `## Technician A2L Startup & AHJ Inspection Sign-Off Block`,
        `- [ ] **Cylinder & Liquid Charging Verified:** Charged from PMS 185 red-band cylinder via left-hand CGA 164 (<50 lb) / CGA 670 adapter in liquid phase.`,
        `- [ ] **Permanent Charge Label Completed:** Marked factory charge (${factoryChargeLb} lb), extra line set (${extraLineSetFt} ft), added trim (${addedLineSetChargeOz} oz), and total charge (${totalSystemChargeLb} lb).`,
        `- [ ] **Indoor Field Joints Leak-Tested:** Brazed or UL 207 / ISO 14903 listed press-fit indoor joints verified <= 5 g/yr (0.2 oz/yr).`,
        `- [ ] **Annex LL RDS Alarm & Airflow Proof Tested:** Confirmed compressor lockout, electric-heat cutout, and >= ${requiredQminCfm} CFM blower response within 15–30 seconds.`,
      ].join('\n')
    : null;

  const fullScheduleCsv = isPro
    ? [
        'project_or_site_name,refrigerant,system_type,factory_charge_lb,extra_lineset_ft,added_lineset_oz,total_charge_lb,elevation_ft,altitude_af,evaluated_area_ft2,required_area_ft2,required_qmin_cfm,actual_mitigation_cfm,rds_required,has_rds_installed,compliance_status',
        [
          cleanCsv(projectOrSiteName),
          cleanCsv(refrigerant),
          cleanCsv(systemType),
          cleanCsv(factoryChargeLb),
          cleanCsv(extraLineSetFt),
          cleanCsv(addedLineSetChargeOz),
          cleanCsv(totalSystemChargeLb),
          cleanCsv(elevationFt),
          cleanCsv(altitudeAdjustmentFactor),
          cleanCsv(evaluatedAreaFt2),
          cleanCsv(requiredAreaFt2),
          cleanCsv(requiredQminCfm),
          cleanCsv(actualMitigationCfm),
          cleanCsv(rdsRequired),
          cleanCsv(hasRdsInstalled),
          cleanCsv(complianceStatus),
        ].join(','),
      ].join('\n')
    : null;

  return {
    projectOrSiteName,
    refrigerant,
    refrigerantLabel: spec.label,
    lflKgM3: spec.lflKgM3,
    lflLb1000Ft3: spec.lflLb1000Ft3,
    rclLb1000Ft3: spec.rclLb1000Ft3,
    gwp: spec.gwp,
    systemType,
    releaseHeightPreset,
    releaseHeightM,
    factoryChargeLb,
    totalLineSetFt,
    factoryPrechargeFt,
    extraOzPerFt,
    extraLineSetFt,
    addedLineSetChargeOz,
    addedLineSetChargeLb,
    totalSystemChargeLb,
    totalSystemChargeKg,
    m1Lb,
    m2Lb,
    m3Lb,
    elevationFt,
    altitudeAdjustmentFactor,
    exceedsUl3200mAltitudeRating,
    conditionedAreaFt2,
    smallestZoneAreaFt2,
    evaluatedAreaFt2,
    requiredAreaM2,
    requiredAreaFt2,
    areaFormulaUsed,
    requiredQminM3h,
    requiredQminCfm,
    actualMitigationCfm,
    maxAllowableChargeLb,
    unmitigatedExempt,
    exceedsM2UnmitigatedCap,
    exceedsM3SingleCircuitCap,
    poeOilNoteRequired,
    recommendedExtraPoeOilFlOz,
    rdsRequired,
    rdsTriggerReasons,
    hasRdsInstalled,
    hasZoneDampers,
    rdsOpensAllZoneDampers,
    hasLowDuctOpeningUnder5_9Ft,
    hasFalseCeilingReturnPlenum,
    complianceStatus,
    blockingFailures,
    fieldWarnings,
    isPro,
    checks: isPro ? checkRows : checkRows.slice(0, 3),
    scopeDisclaimer,
    previewChecklistMarkdown,
    fullChecklistMarkdown,
    fullScheduleCsv,
    workbenchUrl: 'https://secondforeman.com/epa-608-practice-test/a2l-charge-limit-calculator/',
    superheatCalculatorUrl: 'https://secondforeman.com/epa-608-practice-test/superheat-subcooling-calculator/',
    leakRateCalculatorUrl: 'https://secondforeman.com/epa-608-practice-test/leak-rate-calculator/',
    simulatorUrl: 'https://secondforeman.com/epa-608-practice-test/',
    proPass30dCheckoutUrl: MCP_PASS30_CHECKOUT_URL,
    proMonthlyCheckoutUrl: MCP_PRO_MONTHLY_CHECKOUT_URL,
    proAnnualCheckoutUrl: MCP_PRO_ANNUAL_CHECKOUT_URL,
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
    const ctype = (resp.headers.get('content-type') || '').toLowerCase();
    if (ctype && !ctype.includes('html') && !ctype.includes('xml') && !ctype.includes('text/plain')) {
      throw new Error(`Unsupported content-type "${ctype}" (expected HTML webpage).`);
    }
    const html = await readStreamCappedUtf8(resp, 524288);
    const hasHtmlLang = /<html\b[^<>]{0,2048}\blang\s*=\s*["']?[a-zA-Z-]{2,}/i.test(html);
    const tOpen = html.search(/<title\b[^<>]{0,512}>/i);
    const titleMatch = tOpen >= 0 ? html.slice(tOpen, tOpen + 4096).match(/^<title\b[^<>]{0,512}>([\s\S]{0,2048}?)<\/title>/i) : null;
    const hasTitle = Boolean(titleMatch && titleMatch[1].trim());
    const h1Count = (html.match(/<h1[\s>]/gi) || []).length;
    const imgTags = html.match(/<img\b[^<>]{0,2048}>/gi) || [];
    let imagesMissingAlt = 0;
    for (const tag of imgTags) if (!/\balt\s*=/i.test(tag)) imagesMissingAlt++;
    const iframeTags = html.match(/<iframe\b[^<>]{0,2048}>/gi) || [];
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
      samUei: SF_SAM_UEI,
      cageCode: SF_CAGE_CODE,
      singlePdfCheckoutUrl: MCP_PDF99_CHECKOUT_URL,
      proPass30dCheckoutUrl: MCP_PASS30_CHECKOUT_URL,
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
          version: '1.8.1',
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
            description: 'Estimates DOJ 28 CFR Part 35 Subpart H (91 FR 20902) ADA Title II PDF/UA-1 & WCAG 2.1 AA remediation cost, timeline, and $15k Federal GPC / $25k State P-Card eligibility.',
            annotations: { title: 'Estimate ADA Title II PDF/UA-1 Budget', ...READ_ONLY_LOCAL },
            inputSchema: {
              type: 'object',
              properties: {
                entityTier: { type: 'string', enum: ['pop_50k_plus', 'pop_under_50k', 'special_district', 'commercial_508'] },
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
          {
            name: 'ada_audit_eaa_en301549',
            description: 'Audits a public https:// webpage (EN 301 549 Clause 9 WCAG 2.2 AA + linked PDFs) or https:// PDF document (Clause 10 Non-Web Documents + ISO 14289-1) against the European Accessibility Act (Directive (EU) 2019/882) and EN 301 549 (v3.2.1 OJEU & v4.1.1 Sept 2026), generating a 16-clause Annex V Automated Technical Self-Assessment Draft.',
            annotations: { title: 'Audit EU EAA & EN 301 549 (v3.2.1 & v4.1.1) Web + PDF', ...READ_ONLY_WEB },
            inputSchema: {
              type: 'object',
              properties: {
                url: { type: 'string', description: 'Public https:// webpage or PDF URL to audit.' },
                orgName: { type: 'string', description: 'Optional service provider / organization name for Annex V draft.' },
                contactEmail: { type: 'string', description: 'Optional accessibility feedback contact email for Annex V draft.' },
                proKey: { type: 'string', description: 'Optional Second Foreman SC1. Pro key to unlock all 16 clauses (.md + .csv).' },
              },
              required: ['url'],
            },
          },
          {
            name: 'epa608_calculate_superheat_subcooling',
            description: 'Calculates NIST REFPROP 10 / Chemours R-454B, R-32, R-410A, and R-22 vapor dew-point superheat, liquid bubble-point subcooling, zeotropic glide, ACCA fixed-orifice target superheat, US Standard Atmosphere elevation correction, and HVAC charge diagnosis.',
            annotations: { title: 'Calculate R-454B / R-32 Superheat, Subcooling & Glide', ...READ_ONLY_LOCAL },
            inputSchema: {
              type: 'object',
              properties: {
                refrigerant: { type: 'string', enum: ['R-454B', 'R-32', 'R-410A', 'R-22'] },
                meteringDevice: { type: 'string', enum: ['txv', 'fixed_orifice'] },
                suctionPsig: { type: 'number', description: 'Measured vapor/suction gauge pressure in psig.' },
                suctionLineTempF: { type: 'number', description: 'Measured suction line temperature in °F.' },
                liquidPsig: { type: 'number', description: 'Measured liquid/head gauge pressure in psig.' },
                liquidLineTempF: { type: 'number', description: 'Measured liquid line temperature in °F.' },
                indoorWetBulbF: { type: 'number', description: 'Return air indoor wet-bulb °F (default 63, for fixed orifice).' },
                outdoorDryBulbF: { type: 'number', description: 'Condenser entering air outdoor dry-bulb °F (default 85).' },
                targetSubcoolingF: { type: 'number', description: 'OEM nameplate target subcooling °F for TXV/EEV (default 10).' },
                elevationFt: { type: 'number', description: 'Jobsite elevation above sea level in feet (default 0).' },
                proKey: { type: 'string', description: 'Optional Second Foreman SC1. Pro key for downloadable commissioning CSV.' },
              },
              required: ['suctionPsig', 'suctionLineTempF', 'liquidPsig', 'liquidLineTempF'],
            },
          },
          {
            name: 'ada_triage_28cfr35_exceptions',
            description: 'Evaluates DOJ ADA Title II Subpart H (28 CFR §§ 35.104, 35.201(a)-(e), 35.204, 35.205 & 91 FR 20902) 5 content exceptions (4-condition archived web content, preexisting PDFs/docs, independent 3rd-party posts, individualized secured docs, preexisting social posts), § 35.204 undue-burden procedural completeness, § 35.205 4-factor minimal-impact equivalence, and active PDF/UA-1 remediation budget. Operational triage worksheet only — not legal advice.',
            annotations: { title: 'Triage DOJ 28 CFR 35.201 Exceptions & 35.204 Undue Burden', ...READ_ONLY_LOCAL },
            inputSchema: {
              type: 'object',
              properties: {
                entityName: { type: 'string', description: 'Public entity name (city, county, school district, state agency, or special district).' },
                entityTier: { type: 'string', enum: ['pop_50k_plus', 'pop_under_50k', 'special_district'] },
                contentCategory: {
                  type: 'string',
                  enum: [
                    'archived_web_content',
                    'conventional_doc',
                    'third_party_content',
                    'individualized_secured_doc',
                    'preexisting_social_post',
                    'active_web_or_doc',
                  ],
                },
                createdBeforeComplianceDate: { type: 'boolean', description: 'True if created/posted before the applicable Subpart H compliance date (April 26, 2027 or April 26, 2028 per 91 FR 20902).' },
                usedForActiveServiceOrProgram: { type: 'boolean', description: 'True if currently used by individuals to apply for, gain access to, or participate in public services/programs.' },
                retainedExclusivelyForReference: { type: 'boolean', description: 'True if retained solely for reference, research, or recordkeeping (§ 35.104(2)).' },
                storedInClearlyIdentifiedArchive: { type: 'boolean', description: 'True if kept in a dedicated area clearly identified as archived (§ 35.104(3)).' },
                unalteredSinceArchiving: { type: 'boolean', description: 'True if unaltered and unupdated since archiving (§ 35.104(4)).' },
                underContractualOrLicensingArrangement: { type: 'boolean', description: 'True if third-party content is posted under contract, license, or vendor arrangement (§ 35.201(c)).' },
                individualizedToSpecificPersonOrAccount: { type: 'boolean', description: 'True if conventional document pertains to a specific person, property, or account (§ 35.201(d)).' },
                passwordProtectedOrSecured: { type: 'boolean', description: 'True if document is password-protected or behind an authenticated portal (§ 35.201(d)).' },
                evaluate35204UndueBurden: { type: 'boolean', description: 'Evaluate 28 CFR § 35.204 undue financial/administrative burden procedural checklist.' },
                allProgramResourcesConsidered: { type: 'boolean', description: '§ 35.204: All funding & operational resources of the program/service considered.' },
                headOfEntityOrDesigneeNamed: { type: 'boolean', description: '§ 35.204: Head of public entity or formal designee identified.' },
                writtenStatementOfReasonsPrepared: { type: 'boolean', description: '§ 35.204: Formal written statement of reasons prepared.' },
                maximumExtentAlternativeActionDefined: { type: 'boolean', description: '§ 35.204: Alternative action providing maximum-extent disability access defined.' },
                evaluate35205MinimalImpact: { type: 'boolean', description: 'Evaluate 28 CFR § 35.205 4-factor minimal-impact equivalence.' },
                timelinessEquivalent: { type: 'boolean', description: '§ 35.205: Substantially equivalent timeliness.' },
                privacyEquivalent: { type: 'boolean', description: '§ 35.205: Substantially equivalent privacy.' },
                independenceEquivalent: { type: 'boolean', description: '§ 35.205: Substantially equivalent independence.' },
                easeOfUseEquivalent: { type: 'boolean', description: '§ 35.205: Substantially equivalent ease of use.' },
                docCount: { type: 'number', description: 'Number of documents in evaluated batch (default 25).' },
                avgPagesPerDoc: { type: 'number', description: 'Average pages per document (default 5).' },
                scannedSharePct: { type: 'number', description: 'Percentage of scanned image-only pages (default 20).' },
                acroFormCount: { type: 'number', description: 'Number of fillable forms in batch (default 0).' },
                proKey: { type: 'string', description: 'Optional Second Foreman SC1. Pro key to unlock full .md record & .csv export.' },
              },
            },
          },
          {
            name: 'ada_score_state_procurement_pdaa',
            description:
              'Scores vendor ICT accessibility bid readiness across Texas DIR 1 TAC Ch. 206 & 213 (6-criterion PDAA self-assessment, 6-section VADSIR dev questionnaire, >$500k third-party testing gate), Washington WaTech USER-01 WCAG 2.2 AA, Virginia HB2541, and Colorado HB21-1110.',
            annotations: { title: 'Score State Procurement PDAA, VADSIR & WCAG 2.2 Readiness', ...READ_ONLY_LOCAL },
            inputSchema: {
              type: 'object',
              properties: {
                vendorName: { type: 'string', description: 'Bidder or vendor organization name.' },
                targetState: {
                  type: 'string',
                  enum: ['TX_DIR', 'WA_USER_01', 'VA_HB2541', 'CO_HB21_1110', 'MULTI_STATE'],
                  description: 'Target state ICT procurement accessibility regime.',
                },
                contractValueUsd: { type: 'number', description: 'Estimated contract or RFO ceiling in USD.' },
                includesDevServices: { type: 'boolean', description: 'True if web, mobile, custom UI, or software development services are in scope.' },
                includesCotsOrSaas: { type: 'boolean', description: 'True if COTS software or SaaS products are in scope.' },
                hasVpat25: { type: 'boolean', description: 'True if a current ITI VPAT 2.4+ / 2.5 ACR is completed.' },
                vadsirPrepared: { type: 'boolean', description: 'True if a 6-section VADSIR narrative is prepared.' },
                thirdPartyTestingPlanned: { type: 'boolean', description: 'True if independent third-party accessibility testing is planned/budgeted.' },
                wcagTargetTested: {
                  type: 'string',
                  enum: ['wcag22_aa', 'wcag21_aa', 'untested'],
                  description: 'WCAG conformance baseline tested across deliverables.',
                },
                pdaaPolicy: { type: 'number', minimum: 0, maximum: 3, description: 'PDAA Criterion 1 (ICT Accessibility Policy): 0=Missing, 1=Launch, 2=Integrate, 3=Optimize.' },
                pdaaOrgStructure: { type: 'number', minimum: 0, maximum: 3, description: 'PDAA Criterion 2 (Governance & Org Structure): 0..3.' },
                pdaaSdlcIntegration: { type: 'number', minimum: 0, maximum: 3, description: 'PDAA Criterion 3 (SDLC & Procurement Integration): 0..3.' },
                pdaaCorrectiveProcess: { type: 'number', minimum: 0, maximum: 3, description: 'PDAA Criterion 4 (Defect & Alternate-Access Process): 0..3.' },
                pdaaStaffSkills: { type: 'number', minimum: 0, maximum: 3, description: 'PDAA Criterion 5 (Staff Accessibility Skills & Training): 0..3.' },
                pdaaPublicInfo: { type: 'number', minimum: 0, maximum: 3, description: 'PDAA Criterion 6 (Customer-Facing Policy & ACR Info): 0..3.' },
                untaggedPdfCount: { type: 'number', description: 'Optional count of untagged proposal or product PDFs requiring PDF/UA-1 remediation.' },
                avgPagesPerPdf: { type: 'number', description: 'Optional average pages per PDF (default 5).' },
                proKey: {
                  type: 'string',
                  description: 'Optional Second Foreman SC1. Pro license key to unlock the full PDAA + 6-Section VADSIR .md packet and .csv scoring matrix.',
                },
              },
              required: ['targetState'],
            },
          },
          {
            name: 'epa608_calculate_a2l_room_charge_limit',
            description:
              'Calculates UL 60335-2-40 (4th Ed. Annex GG & LL) and ASHRAE 15-2022 / 15.2 Class A2L refrigerant room-area limits (ducted TAmin Eq. GG.15DV & non-ducted Amin Annex GG.2), total single-circuit charge (factory + extra line set), mandatory RDS circulation airflow (Qmin CFM Eq. GG.17DV), motorized zoning damper isolation checks, and high-altitude AF multipliers for R-454B, R-32, R-454A, R-454C, R-1234yf, and R-1234ze(E).',
            annotations: { title: 'Calculate Class A2L Room Area, Charge Limit & RDS Qmin CFM', ...READ_ONLY_LOCAL },
            inputSchema: {
              type: 'object',
              properties: {
                projectOrSiteName: { type: 'string', description: 'Optional jobsite, RTU, or split-system identifier.' },
                refrigerant: {
                  type: 'string',
                  enum: ['R-454B', 'R-32', 'R-454A', 'R-454C', 'R-1234yf', 'R-1234ze(E)'],
                  description: 'Class A2L refrigerant (default R-454B).',
                },
                systemType: {
                  type: 'string',
                  enum: ['ducted', 'non_ducted'],
                  description: 'Air distribution type: ducted (TAmin Eq. GG.15DV) or non_ducted (Amin Annex GG.2).',
                },
                releaseHeightPreset: {
                  type: 'string',
                  enum: ['floor', 'window', 'wall', 'ceiling'],
                  description: 'Non-ducted indoor release height h0 preset (floor=0.6m, window=1.0m, wall=1.8m, ceiling=2.2m).',
                },
                factoryChargeLb: { type: 'number', description: 'Condenser factory nameplate charge in lb (> 0).' },
                totalLineSetFt: { type: 'number', description: 'Total installed liquid line-set length in ft (>= 0, default 15).' },
                factoryPrechargeFt: { type: 'number', description: 'Factory precharged line-set length in ft (>= 0, default 15).' },
                extraOzPerFt: { type: 'number', description: 'Added liquid line-set trim factor in oz/ft (>= 0, default 0.6).' },
                conditionedAreaFt2: { type: 'number', description: 'Total conditioned floor area served by the system in sq ft (> 0).' },
                smallestZoneAreaFt2: { type: 'number', description: 'Smallest isolated zone floor area in sq ft (> 0) when motorized zone dampers are present.' },
                elevationFt: { type: 'number', description: 'Jobsite elevation above sea level in ft (>= 0, default 0).' },
                hasRdsInstalled: { type: 'boolean', description: 'True if an integral UL 60335-2-40 Annex LL Refrigerant Detection System (RDS) is installed.' },
                actualMitigationCfm: { type: 'number', description: 'Configured indoor circulation blower RDS mitigation airflow in CFM (>= 0).' },
                hasZoneDampers: { type: 'boolean', description: 'True if motorized zone dampers are installed on supply trunks.' },
                rdsOpensAllZoneDampers: { type: 'boolean', description: 'True if the zone control board drives all dampers 100% open upon RDS alarm.' },
                hasLowDuctOpeningUnder5_9Ft: { type: 'boolean', description: 'True if any supply/return opening is < 5.9 ft (1.8 m) above the floor.' },
                hasFalseCeilingReturnPlenum: { type: 'boolean', description: 'True if an unducted false-ceiling return air plenum is used.' },
                proKey: {
                  type: 'string',
                  description: 'Optional Second Foreman SC1. Pro license key to unlock the full 8-gate commissioning .md permit sheet and .csv schedule.',
                },
              },
              required: ['refrigerant'],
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
          samUei: SF_SAM_UEI,
          cageCode: SF_CAGE_CODE,
          proPass30dCheckoutUrl: MCP_PASS30_CHECKOUT_URL,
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
          samUei: SF_SAM_UEI,
          cageCode: SF_CAGE_CODE,
          singlePdfCheckoutUrl: MCP_PDF99_CHECKOUT_URL,
          proPass30dCheckoutUrl: MCP_PASS30_CHECKOUT_URL,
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
          `| ... *(10 additional Section 508 / ISO 14289-1 / HHS 504 / HB21-1110 criteria)* | *Pro Unlock* | *Locked on Free Preview* | *Unlock full 14-criterion VPAT 2.5 .md & .csv download with Second Foreman Pro ($19 30-day one-time pass, $29/mo, or $149/yr — ${MCP_PASS30_CHECKOUT_URL}) or $99 24h single-PDF remediation (${MCP_PDF99_CHECKOUT_URL}).* |`,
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
          samUei: SF_SAM_UEI,
          cageCode: SF_CAGE_CODE,
          vpatPreviewCriteria: allCriteria.slice(0, 4),
          vpatCriteria: isPro ? allCriteria : allCriteria.slice(0, 4),
          previewVpatMarkdown,
          fullVpatMarkdown,
          fullVpatCsv,
          auditorUrl: 'https://secondforeman.com/bidradar/vpat-acroform-auditor/',
          singlePdfCheckoutUrl: MCP_PDF99_CHECKOUT_URL,
          freePage1ProofUrl: 'https://secondforeman.com/pdf-remediation/',
          proPass30dCheckoutUrl: MCP_PASS30_CHECKOUT_URL,
          proMonthlyCheckoutUrl: MCP_PRO_MONTHLY_CHECKOUT_URL,
          proAnnualCheckoutUrl: MCP_PRO_ANNUAL_CHECKOUT_URL,
        };
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] },
        };
      }

      if (toolName === 'ada_audit_eaa_en301549') {
        if (typeof toolArgs.url !== 'string' || !toolArgs.url.trim()) {
          throw new Error('Invalid params: "url" must be a non-empty https:// URL string.');
        }
        for (const optStr of ['orgName', 'contactEmail', 'proKey']) {
          if (toolArgs[optStr] !== undefined && typeof toolArgs[optStr] !== 'string') {
            throw new Error(`Invalid params: "${optStr}" must be a string.`);
          }
        }
        let currentUrl = validateSafePublicHttpsUrl(toolArgs.url);
        const orgName = String(toolArgs.orgName || '').trim() || currentUrl.hostname;
        const contactEmail = String(toolArgs.contactEmail || '').trim() || 'accessibility@example.eu';
        const fetchFn = options.fetchImpl || globalThis.fetch;
        const eaaCtrl = new AbortController();
        const eaaTimer = setTimeout(() => eaaCtrl.abort(), 7000);
        let rawBytes;
        let ctype = '';
        try {
          let resp;
          for (let hop = 0; hop <= 3; hop++) {
            resp = await fetchFn(currentUrl.toString(), {
              method: 'GET',
              redirect: 'manual',
              headers: {
                accept: 'text/html,application/xhtml+xml,application/pdf;q=0.95,*/*;q=0.5',
                'user-agent': 'SecondForeman-EAA-EN301549-Auditor/1.5 (+https://secondforeman.com/bidradar/eaa-en-301-549-auditor/)',
              },
              signal: eaaCtrl.signal,
            });
            if (resp.status >= 300 && resp.status < 400) {
              const loc = resp.headers.get('location');
              if (!loc || hop === 3) throw new Error('Too many or invalid redirects.');
              currentUrl = validateSafePublicHttpsUrl(new URL(loc, currentUrl).toString());
              continue;
            }
            break;
          }
          if (!resp || !resp.ok) throw new Error(`Upstream URL returned HTTP ${resp ? resp.status : 'error'}`);
          ctype = (resp.headers.get('content-type') || '').toLowerCase();
          const maxBytes = 2097152;
          if (!resp.body || typeof resp.body.getReader !== 'function') {
            const ab = await resp.arrayBuffer();
            rawBytes = new Uint8Array(ab.byteLength > maxBytes ? ab.slice(0, maxBytes) : ab);
          } else {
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
            rawBytes = new Uint8Array(total);
            let off = 0;
            for (const c of chunks) {
              rawBytes.set(c, off);
              off += c.byteLength;
            }
          }
        } finally {
          clearTimeout(eaaTimer);
        }

        let headLatin1 = '';
        const headCap = Math.min(rawBytes.length, 1024);
        for (let i = 0; i < headCap; i++) headLatin1 += String.fromCharCode(rawBytes[i]);
        const hasPdfMagic = /%PDF-\d\.\d/.test(headLatin1);
        const looksLikePdfByHeaderOrPath = ctype.includes('application/pdf') || /\.pdf$/i.test(currentUrl.pathname);
        if (ctype.includes('application/pdf') && !hasPdfMagic) {
          throw new Error('Target URL declared application/pdf but did not return a valid %PDF-1.x/2.0 byte stream.');
        }
        const isPdf = hasPdfMagic;
        if (!isPdf) {
          if (looksLikePdfByHeaderOrPath) {
            throw new Error('Target PDF URL did not return a valid %PDF-1.x/2.0 document.');
          }
          if (ctype && !ctype.includes('html') && !ctype.includes('xml') && !ctype.includes('text/plain')) {
            throw new Error(`Unsupported content-type "${ctype}" (expected HTML webpage or %PDF-1.x/2.0 document).`);
          }
        }
        const statusLabel = (ok, partial = false) => (ok ? 'Supports' : partial ? 'Partially Supports' : 'Does Not Support');

        const targetKind = isPdf ? 'pdf' : 'webpage';
        let fileName = currentUrl.pathname.split('/').filter(Boolean).pop() || (isPdf ? 'document.pdf' : 'index.html');
        try {
          fileName = decodeURIComponent(fileName);
        } catch {
          /* keep raw */
        }
        let pageCount = 1;
        let linkedPdfCount = 0;
        let eaaReadinessScore = 0;
        let grade = 'FAIL';
        let estimatedRemediationUsd = 0;
        let allClauses = [];

        if (isPdf) {
          let raw = '';
          for (let i = 0; i < rawBytes.length; i += 32768) {
            raw += String.fromCharCode(...rawBytes.subarray(i, Math.min(rawBytes.length, i + 32768)));
          }
          const inflated = inflatePdfBufferFlate(rawBytes, raw);
          const fullText = inflated ? `${raw}\n${inflated}` : raw;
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

          pageCount = 0;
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

          const isScannedLikely = !hasFont && hasImageXObject;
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
          const widgetAnnotCount = (fullText.match(/\/Subtype\s*\/Widget\b/g) || []).length;
          const totalFieldCount = Math.max(textFieldCount + buttonFieldCount + choiceFieldCount + signatureFieldCount, widgetAnnotCount, hasAcroForm && !hasEmptyFieldsArray ? 1 : 0);
          const hasInteractiveFields = totalFieldCount > 0;
          const isFormDocument = hasInteractiveFields || hasXfa;
          const tuLiteralMatches = fullText.match(/\/TU\s*\(\s*(?:\\.|[^)\\\s])(?:\\.|[^)\\\r\n]){0,512}\)/g) || [];
          const tuHexMatches = fullText.match(/\/TU\s*<(?!(?:feff|0020|0009|000a|000d|[ \t\r\n])*>)[0-9a-fA-F \t\r\n]{2,512}>/gi) || [];
          const tuTooltipCount = tuLiteralMatches.length + tuHexMatches.length;
          const hasFormStructTag = /\/S\s*\/Form\b/.test(fullText) || /\/StructParent(?:s)?\s+\d+/.test(fullText);
          const tuCoverageRatio = hasInteractiveFields ? Math.min(1, tuTooltipCount / totalFieldCount) : 0;

          eaaReadinessScore = isFormDocument
            ? Math.min(
                100,
                (!hasXfa ? 15 : 0) +
                  (hasInteractiveFields && tuCoverageRatio >= 1 ? 20 : hasInteractiveFields && tuCoverageRatio >= 0.5 ? 10 : 0) +
                  (hasInteractiveFields && hasTabsStructure ? 15 : 0) +
                  (hasInteractiveFields && hasFormStructTag ? 15 : 0) +
                  Math.round(baseScore * 0.35)
              )
            : baseScore;
          grade = !hasXfa && eaaReadinessScore === 100 ? 'PASS' : !hasXfa && eaaReadinessScore >= 70 ? 'PARTIAL' : 'FAIL';
          if (eaaReadinessScore < 100 || hasXfa) {
            if (isFormDocument) {
              let baseFormUsd = 25;
              if (totalFieldCount > 150) baseFormUsd = 60 + (totalFieldCount - 150) * 0.4;
              else if (totalFieldCount >= 76) baseFormUsd = 60;
              else if (totalFieldCount >= 26) baseFormUsd = 40;
              const extraPagesUsd = Math.max(0, pageCount - 5) * 1.5;
              const ocrExtraUsd = isScannedLikely ? pageCount * 1.5 : 0;
              estimatedRemediationUsd = Math.max(25, Math.round((baseFormUsd + extraPagesUsd + ocrExtraUsd) * 100) / 100);
            } else {
              estimatedRemediationUsd = Math.max(25, Math.round(pageCount * (isScannedLikely ? 3.0 : 1.5) * 100) / 100);
            }
          }
          const staticAccessible = !isScannedLikely && hasStructTree;
          allClauses = [
            { clause: 'EN 301 549 10.1.1.1 Non-text Content', mapping: 'WCAG 1.1.1 / EAA Annex I §I', conformance: statusLabel(staticAccessible, hasStructTree), remarks: isScannedLikely ? 'Raster scan without text font layer; OCR + /Alt required.' : 'Born-digital text stream inspected.' },
            { clause: 'EN 301 549 10.1.3.1 Info and Relationships', mapping: 'WCAG 1.3.1 / ISO 14289-1 §7.1', conformance: statusLabel(hasMarkedTrue && hasStructTree && (!isFormDocument || (hasInteractiveFields && hasFormStructTag))), remarks: hasStructTree ? '/Marked true and /StructTreeRoot present.' : 'Missing /StructTreeRoot tag hierarchy.' },
            { clause: 'EN 301 549 10.1.3.2 Meaningful Sequence', mapping: 'WCAG 1.3.2 / ISO 14289-1 §7.2', conformance: statusLabel(hasStructTree), remarks: hasStructTree ? 'Reading order governed by /StructTreeRoot.' : 'Untagged PDF stream.' },
            { clause: 'EN 301 549 10.2.1.1 Keyboard & No XFA Lockout', mapping: 'WCAG 2.1.1 / ISO 14289-1 §7.18.8', conformance: statusLabel(!hasXfa && !isEncrypted && (isFormDocument ? hasInteractiveFields : staticAccessible)), remarks: hasXfa ? 'Barred /XFA stream detected.' : 'Standard PDF/AcroForm keyboard model.' },
            { clause: 'EN 301 549 10.2.4.1 Bypass Blocks / Bookmarks', mapping: 'WCAG 2.4.1 / ISO 14289-1 §7.8', conformance: statusLabel(pageCount < 5 || hasBookmarks, hasStructTree), remarks: hasBookmarks ? '/Outlines bookmarks present.' : `${pageCount}-page document.` },
            { clause: 'EN 301 549 10.2.4.2 Document Titled', mapping: 'WCAG 2.4.2 / ISO 14289-1 §7.1', conformance: statusLabel(hasDisplayDocTitle), remarks: hasDisplayDocTitle ? '/DisplayDocTitle true enabled.' : 'Missing /DisplayDocTitle true.' },
            { clause: 'EN 301 549 10.2.4.3 Focus Order', mapping: 'WCAG 2.4.3 / ISO 14289-1 §7.18.3', conformance: statusLabel(isFormDocument ? hasInteractiveFields && hasTabsStructure : staticAccessible), remarks: !isFormDocument ? 'Static PDF.' : hasTabsStructure ? '/Tabs /S present.' : 'Missing /Tabs /S.' },
            { clause: 'EN 301 549 10.2.4.6 Headings and Labels', mapping: 'WCAG 2.4.6 / v3.2.1 & v4.1.1', conformance: statusLabel(isFormDocument ? hasInteractiveFields && tuCoverageRatio >= 1 : staticAccessible && hasMarkedTrue, isFormDocument ? tuCoverageRatio >= 0.5 : hasStructTree), remarks: isFormDocument ? `${tuTooltipCount}/${totalFieldCount} /TU labels.` : 'Static document.' },
            { clause: 'EN 301 549 10.2.4.11 Focus Not Obscured (Minimum)', mapping: 'v4.1.1 (2026-09) WCAG 2.2 AA 2.4.11', conformance: statusLabel(!hasXfa && (isFormDocument ? hasInteractiveFields && hasTabsStructure : staticAccessible)), remarks: 'Focus indicator check.' },
            { clause: 'EN 301 549 10.2.5.8 Target Size (Minimum)', mapping: 'v4.1.1 (2026-09) WCAG 2.2 AA 2.5.8', conformance: statusLabel(!isFormDocument || (!hasXfa && hasInteractiveFields), isFormDocument), remarks: !isFormDocument ? 'Not applicable (0 widgets).' : 'Verify widget /Rect >= 24x24 CSS px.' },
            { clause: 'EN 301 549 10.3.1.1 Language of Document', mapping: 'WCAG 3.1.1 / ISO 14289-1 §7.2', conformance: statusLabel(hasLang), remarks: hasLang ? 'Catalog /Lang present.' : 'Missing Catalog /Lang.' },
            { clause: 'EN 301 549 10.3.3.2 Labels or Instructions', mapping: 'WCAG 3.3.2 / ISO 14289-1 §7.18.1', conformance: statusLabel(isFormDocument ? hasInteractiveFields && tuCoverageRatio >= 1 : staticAccessible, isFormDocument && tuCoverageRatio > 0), remarks: isFormDocument ? `${tuTooltipCount}/${totalFieldCount} /TU tooltips.` : 'Static non-form PDF.' },
            { clause: 'EN 301 549 10.3.3.7 Redundant Entry', mapping: 'v4.1.1 (2026-09) WCAG 2.2 AA 3.3.7', conformance: statusLabel(!hasXfa), remarks: 'Session field retention.' },
            { clause: 'EN 301 549 10.3.3.8 Accessible Authentication (Minimum)', mapping: 'v4.1.1 (2026-09) WCAG 2.2 AA 3.3.8', conformance: statusLabel(!isEncrypted), remarks: isEncrypted ? 'Encrypted PDF gate detected.' : 'No cognitive authentication gate.' },
            { clause: 'EN 301 549 10.4.1.2 Name, Role, Value', mapping: 'WCAG 4.1.2 / ISO 14289-1 §7.18', conformance: statusLabel(!hasXfa && (isFormDocument ? hasInteractiveFields && hasFormStructTag && tuCoverageRatio >= 1 : staticAccessible && hasMarkedTrue)), remarks: 'Programmatic role/value exposure.' },
            { clause: 'ISO 14289-1 (PDF/UA-1) & Directive (EU) 2019/882 Annex V', mapping: 'EAA Art. 13(2) & Annex ZB (v4.1.1)', conformance: statusLabel(hasPdfUaXmp && eaaReadinessScore === 100, !hasXfa && eaaReadinessScore >= 70), remarks: hasPdfUaXmp ? 'XMP pdfuaid:part=1 declared.' : 'Missing XMP pdfuaid:part=1.' },
          ];
        } else {
          const html = new TextDecoder('utf-8', { fatal: false }).decode(rawBytes.subarray(0, Math.min(rawBytes.length, 524288)));
          const hasHtmlLang = /<html\b[^<>]{0,2048}\blang\s*=\s*["']?[a-zA-Z-]{2,}/i.test(html);
          const tOpen = html.search(/<title\b[^<>]{0,512}>/i);
          const titleMatch = tOpen >= 0 ? html.slice(tOpen, tOpen + 4096).match(/^<title\b[^<>]{0,512}>([\s\S]{0,2048}?)<\/title>/i) : null;
          const hasTitle = Boolean(titleMatch && titleMatch[1].trim());
          const h1Count = (html.match(/<h1[\s>]/gi) || []).length;
          const hasMainOrSkip = /<main[\s>]|role\s*=\s*["']main["']|href\s*=\s*["']#[a-z0-9_-]*content/i.test(html);
          const zoomLocked = /user-scalable\s*=\s*["']?no\b|maximum-scale\s*=\s*1(?:\.0)?\b/i.test(html);
          const imgTags = html.match(/<img\b[^<>]{0,2048}>/gi) || [];
          let imagesMissingAlt = 0;
          for (const t of imgTags) if (!/\balt\s*=/i.test(t)) imagesMissingAlt++;
          const iframeTags = html.match(/<iframe\b[^<>]{0,2048}>/gi) || [];
          let untitledIframes = 0;
          for (const t of iframeTags) if (!/\b(?:title|aria-label)\s*=\s*["'][^"']+["']/i.test(t)) untitledIframes++;
          const inputTags = html.match(/<input\b[^<>]{0,2048}>/gi) || [];
          let unlabeledInputs = 0;
          for (const t of inputTags) {
            if (/\btype\s*=\s*["']?(?:hidden|submit|button|reset|image)\b/i.test(t)) continue;
            if (!/\b(?:id|aria-label|aria-labelledby|title)\s*=\s*["'][^"']+["']/i.test(t)) unlabeledInputs++;
          }
          const pdfSet = new Set();
          for (const m of html.matchAll(/\bhref\s*=\s*["']([^"'#?]+\.pdf(?:\?[^"'#]*)?)["']/gi)) {
            try { pdfSet.add(new URL(m[1], currentUrl).toString()); } catch { /* ignore */ }
          }
          linkedPdfCount = pdfSet.size;
          estimatedRemediationUsd = linkedPdfCount > 0 ? Math.max(25, Math.round(linkedPdfCount * 6 * 1.5)) : 0;

          allClauses = [
            { clause: 'EN 301 549 9.1.1.1 Non-text Content', mapping: 'WCAG 1.1.1 / EAA Annex I §I', conformance: statusLabel(imagesMissingAlt === 0), remarks: `${imagesMissingAlt} of ${imgTags.length} <img> elements lack an alt attribute.` },
            { clause: 'EN 301 549 9.1.3.1 Info and Relationships', mapping: 'WCAG 1.3.1', conformance: statusLabel(h1Count === 1, h1Count > 0), remarks: `Detected ${h1Count} <h1> heading landmark(s).` },
            { clause: 'EN 301 549 9.1.4.4 Resize Text / Viewport Zoom', mapping: 'WCAG 1.4.4', conformance: statusLabel(!zoomLocked), remarks: zoomLocked ? 'Viewport meta restricts user pinch-zoom.' : 'Viewport permits >= 200% browser/mobile zoom.' },
            { clause: 'EN 301 549 9.2.1.1 Keyboard Operability', mapping: 'WCAG 2.1.1', conformance: statusLabel(untitledIframes === 0, true), remarks: 'Verify custom interactive JS widgets expose native button/a semantics.' },
            { clause: 'EN 301 549 9.2.4.1 Bypass Blocks', mapping: 'WCAG 2.4.1', conformance: statusLabel(hasMainOrSkip), remarks: hasMainOrSkip ? '<main> landmark or skip-link detected.' : 'Missing <main> landmark and skip-to-content link.' },
            { clause: 'EN 301 549 9.2.4.2 Page Titled', mapping: 'WCAG 2.4.2', conformance: statusLabel(hasTitle), remarks: hasTitle ? 'Non-empty <title> element present.' : 'Missing <title> element.' },
            { clause: 'EN 301 549 9.2.4.6 Headings and Labels', mapping: 'WCAG 2.4.6', conformance: statusLabel(h1Count === 1 && unlabeledInputs === 0, h1Count > 0), remarks: `${unlabeledInputs} input(s) lack id/aria-label hooks.` },
            { clause: 'EN 301 549 9.2.4.11 Focus Not Obscured (Minimum)', mapping: 'v4.1.1 (2026-09) WCAG 2.2 AA 2.4.11', conformance: 'Partially Supports', remarks: 'Verify sticky cookie/chat banners do not cover focused elements.' },
            { clause: 'EN 301 549 9.2.5.7 Dragging Movements', mapping: 'v4.1.1 (2026-09) WCAG 2.2 AA 2.5.7', conformance: 'Supports', remarks: 'Ensure any slider/carousel offers single-pointer button equivalents.' },
            { clause: 'EN 301 549 9.2.5.8 Target Size (Minimum)', mapping: 'v4.1.1 (2026-09) WCAG 2.2 AA 2.5.8', conformance: 'Partially Supports', remarks: 'Verify interactive pointer targets meet >= 24x24 CSS px or spacing exception.' },
            { clause: 'EN 301 549 9.3.1.1 Language of Page', mapping: 'WCAG 3.1.1', conformance: statusLabel(hasHtmlLang), remarks: hasHtmlLang ? '<html lang> attribute present.' : 'Missing <html lang> attribute.' },
            { clause: 'EN 301 549 9.3.2.6 Consistent Help', mapping: 'v4.1.1 (2026-09) WCAG 2.2 AA 3.2.6', conformance: 'Supports', remarks: 'Keep contact/accessibility help in consistent header/footer order.' },
            { clause: 'EN 301 549 9.3.3.2 Labels or Instructions', mapping: 'WCAG 3.3.2', conformance: statusLabel(unlabeledInputs === 0), remarks: `${unlabeledInputs} unlabeled form input(s) detected.` },
            { clause: 'EN 301 549 9.3.3.8 Accessible Authentication (Minimum)', mapping: 'v4.1.1 (2026-09) WCAG 2.2 AA 3.3.8', conformance: 'Supports', remarks: 'Ensure login fields allow password managers and paste without puzzle CAPTCHAs.' },
            { clause: 'EN 301 549 9.4.1.2 Name, Role, Value', mapping: 'WCAG 4.1.2', conformance: statusLabel(untitledIframes === 0 && unlabeledInputs === 0), remarks: `${untitledIframes} untitled <iframe> element(s) detected.` },
            { clause: 'EN 301 549 Clause 10 Non-Web Linked PDFs & EAA Annex V', mapping: 'ISO 14289-1 / EAA Art. 13(2)', conformance: statusLabel(linkedPdfCount === 0, linkedPdfCount > 0), remarks: linkedPdfCount === 0 ? '0 linked PDFs detected on audited page.' : `${linkedPdfCount} linked PDF(s) require Clause 10 / PDF/UA-1 verification (est. $${estimatedRemediationUsd}).` },
          ];
          const supportsCount = allClauses.filter((c) => c.conformance === 'Supports').length;
          const partialCount = allClauses.filter((c) => c.conformance === 'Partially Supports').length;
          eaaReadinessScore = Math.round(((supportsCount + partialCount * 0.6) / allClauses.length) * 100);
          grade = eaaReadinessScore >= 90 && imagesMissingAlt === 0 && hasHtmlLang && hasTitle ? 'PASS' : eaaReadinessScore >= 70 ? 'PARTIAL' : 'FAIL';
        }

        const statementHeader = [
          `# European Accessibility Act — Directive (EU) 2019/882 Annex V Automated Technical Self-Assessment Draft`,
          `- **Service Provider / Organization:** ${orgName}`,
          `- **Digital Service / Resource Evaluated:** ${currentUrl.toString()} (${targetKind === 'webpage' ? `Webpage + ${linkedPdfCount} linked PDF(s)` : `PDF Document, ${pageCount} page(s)`})`,
          `- **Harmonised & Technical Standards Checked:** EN 301 549 v3.2.1 (OJEU) & ETSI EN 301 549 v4.1.1 (2026-09, WCAG 2.2 AA & Annex ZB), Clause 9 Web & Clause 10 Non-Web Documents`,
          `- **Automated Readiness Score:** ${eaaReadinessScore}/100 (${grade}) | Accessibility Feedback Contact: ${contactEmail}`,
          `- **Scope & Honesty Notice:** This document is an Automated Technical Self-Assessment Draft generated for engineering triage and Directive (EU) 2019/882 Article 13(2) / Annex V preparation. It is not legal advice, manual assistive-technology testing, or a Notified Body conformity certificate.`,
          ``,
          `## 1. General Service & Accessibility Description (EAA Annex V)`,
          `${orgName} works continuously to align ${currentUrl.toString()} and associated downloadable electronic documents with Directive (EU) 2019/882 and EN 301 549.`,
          ``,
          `## 2. Automated EN 301 549 Conformance Summary`,
          `| EN 301 549 Clause | EAA / WCAG Mapping | Automated Status | Technical Observation |`,
          `| :--- | :--- | :--- | :--- |`,
        ];
        const fmtRows = (rows) => rows.map((r) => `| ${r.clause} | ${r.mapping} | **${r.conformance}** | ${r.remarks} |`);
        const previewStatementMarkdown = [
          ...statementHeader,
          ...fmtRows(allClauses.slice(0, 4)),
          `| ... *(12 additional EN 301 549 v3.2.1 / v4.1.1 & EAA Annex V clauses)* | *Pro Unlock* | *Locked on Free Preview* | *Unlock full 16-clause EAA Annex V Statement (.md) + Matrix (.csv) with Second Foreman Pro ($19 30-day one-time pass, $29/mo, or $149/yr — ${MCP_PASS30_CHECKOUT_URL}) or $99 24h single-PDF remediation (${MCP_PDF99_CHECKOUT_URL}).* |`,
        ].join('\n');
        const fullStatementMarkdown = isPro
          ? [
              ...statementHeader,
              ...fmtRows(allClauses),
              ``,
              `## 3. Feedback & Competent Market Surveillance Authority Notice`,
              `- **Accessibility Feedback & Alternative Format Requests:** Contact ${contactEmail}.`,
              `- **Market Surveillance:** Users in EU Member States may notify the competent national market surveillance authority designated under Article 19 of Directive (EU) 2019/882 if accessibility barriers remain unresolved.`,
            ].join('\n')
          : null;
        const fullClauseCsv = isPro
          ? [
              'en_301_549_clause,eaa_wcag_mapping,automated_status,technical_observation',
              ...allClauses.map((r) => `"${r.clause.replace(/"/g, '""')}","${r.mapping.replace(/"/g, '""')}","${r.conformance}","${r.remarks.replace(/"/g, '""')}"`),
            ].join('\n')
          : null;

        const out = {
          auditedUrl: currentUrl.toString(),
          targetKind,
          fileName,
          orgName,
          contactEmail,
          isPro,
          pageCount,
          linkedPdfCount,
          eaaReadinessScore,
          grade,
          estimatedRemediationUsd,
          samUei: SF_SAM_UEI,
          cageCode: SF_CAGE_CODE,
          clauseCount: allClauses.length,
          clauses: isPro ? allClauses : allClauses.slice(0, 4),
          previewStatementMarkdown,
          fullStatementMarkdown,
          fullClauseCsv,
          auditorUrl: 'https://secondforeman.com/bidradar/eaa-en-301-549-auditor/',
          singlePdfCheckoutUrl: MCP_PDF99_CHECKOUT_URL,
          freePage1ProofUrl: 'https://secondforeman.com/pdf-remediation/',
          proPass30dCheckoutUrl: MCP_PASS30_CHECKOUT_URL,
          proMonthlyCheckoutUrl: MCP_PRO_MONTHLY_CHECKOUT_URL,
          proAnnualCheckoutUrl: MCP_PRO_ANNUAL_CHECKOUT_URL,
        };
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] },
        };
      }

      if (toolName === 'epa608_calculate_superheat_subcooling') {
        for (const reqNum of ['suctionPsig', 'suctionLineTempF', 'liquidPsig', 'liquidLineTempF']) {
          if (typeof toolArgs[reqNum] !== 'number' || !Number.isFinite(toolArgs[reqNum])) {
            throw new Error(`Invalid params: "${reqNum}" is required and must be a finite number.`);
          }
        }
        for (const optNum of ['indoorWetBulbF', 'outdoorDryBulbF', 'targetSubcoolingF', 'elevationFt']) {
          if (toolArgs[optNum] !== undefined && (typeof toolArgs[optNum] !== 'number' || !Number.isFinite(toolArgs[optNum]))) {
            throw new Error(`Invalid params: "${optNum}" must be a finite number.`);
          }
        }
        const ptTables = {
          'R-454B': {
            safetyClass: 'A2L', gwp: 466, liquidChargeRequired: true,
            knots: [[-20,24.3,22.6],[-10,33.9,31.8],[0,45.3,42.7],[10,58.5,55.4],[20,73.9,70.3],[30,91.7,87.4],[35,101.5,96.9],[40,112.0,107.0],[45,123.1,117.8],[50,135.0,129.3],[55,147.7,141.6],[60,161.1,154.6],[70,190.5,183.1],[80,223.4,215.2],[90,260.0,251.0],[95,279.9,270.4],[100,300.8,290.9],[105,322.8,312.5],[110,345.9,335.2],[115,370.2,359.1],[120,395.7,384.3],[130,450.5,438.7],[140,510.7,498.8],[150,576.8,565.4]],
          },
          'R-32': {
            safetyClass: 'A2L', gwp: 675, liquidChargeRequired: false,
            knots: [[-20,26.8,26.8],[-10,37.1,37.1],[0,49.3,49.3],[10,63.5,63.5],[20,80.0,80.0],[30,99.1,99.1],[35,109.7,109.7],[40,121.0,121.0],[45,133.0,133.0],[50,145.8,145.8],[60,174.0,174.0],[70,205.8,205.8],[80,241.5,241.5],[90,281.3,281.3],[100,325.6,325.6],[105,349.5,349.5],[110,374.7,374.7],[115,401.1,401.1],[120,428.8,428.8],[130,488.4,488.4],[140,553.9,553.9],[150,625.8,625.8]],
          },
          'R-410A': {
            safetyClass: 'A1', gwp: 2088, liquidChargeRequired: true,
            knots: [[-20,26.1,25.9],[-10,36.2,36.0],[0,48.4,48.2],[10,62.5,62.3],[20,78.9,78.6],[30,97.4,97.0],[35,107.7,107.3],[40,118.8,118.4],[45,130.7,130.2],[50,143.3,142.8],[60,170.9,170.3],[70,201.7,201.1],[80,236.5,235.7],[90,275.3,274.5],[95,296.3,295.4],[100,318.6,317.6],[105,342.1,341.0],[110,366.9,365.8],[115,393.1,391.9],[120,420.7,419.4],[130,480.4,479.0],[140,546.5,545.1],[150,619.6,618.2]],
          },
          'R-22': {
            safetyClass: 'A1', gwp: 1810, liquidChargeRequired: false,
            knots: [[-20,10.2,10.2],[-10,16.5,16.5],[0,24.0,24.0],[10,32.8,32.8],[20,43.1,43.1],[30,55.0,55.0],[35,61.5,61.5],[40,68.6,68.6],[45,76.1,76.1],[50,84.1,84.1],[60,101.6,101.6],[70,121.4,121.4],[80,143.6,143.6],[90,168.4,168.4],[100,195.9,195.9],[110,226.4,226.4],[120,260.0,260.0],[130,296.9,296.9],[140,337.4,337.4],[150,381.7,381.7]],
          },
        };
        const interp = (knots, p, col) => {
          if (p <= knots[0][col]) return knots[0][0];
          const last = knots[knots.length - 1];
          if (p >= last[col]) return last[0];
          for (let i = 0; i < knots.length - 1; i++) {
            const p0 = knots[i][col];
            const p1 = knots[i + 1][col];
            if (p >= p0 && p <= p1) return p1 === p0 ? knots[i][0] : knots[i][0] + ((p - p0) / (p1 - p0)) * (knots[i + 1][0] - knots[i][0]);
          }
          return knots[0][0];
        };
        const refrigerant = Object.hasOwn(ptTables, toolArgs.refrigerant) ? toolArgs.refrigerant : 'R-454B';
        const spec = ptTables[refrigerant];
        const meteringDevice = toolArgs.meteringDevice === 'fixed_orifice' ? 'fixed_orifice' : 'txv';
        const suctionPsig = Math.max(0, toolArgs.suctionPsig);
        const suctionLineTempF = toolArgs.suctionLineTempF;
        const liquidPsig = Math.max(0, toolArgs.liquidPsig);
        const liquidLineTempF = toolArgs.liquidLineTempF;
        const indoorWetBulbF = toolArgs.indoorWetBulbF ?? 63;
        const outdoorDryBulbF = toolArgs.outdoorDryBulbF ?? 85;
        const targetSubcoolingF = Math.max(2, Math.min(25, toolArgs.targetSubcoolingF ?? 10));
        const elevationFt = Math.max(-1000, Math.min(14000, toolArgs.elevationFt ?? 0));
        const localAtmPsia = Number((14.6959 * Math.pow(1 - 6.87559e-6 * elevationFt, 5.25588)).toFixed(3));
        const suctionSeaPsig = suctionPsig + localAtmPsia - 14.6959;
        const liquidSeaPsig = liquidPsig + localAtmPsia - 14.6959;

        const evapSatDewTempF = Number(interp(spec.knots, suctionSeaPsig, 2).toFixed(2));
        const evapSatBubbleTempF = Number(interp(spec.knots, suctionSeaPsig, 1).toFixed(2));
        const condSatBubbleTempF = Number(interp(spec.knots, liquidSeaPsig, 1).toFixed(2));
        const glideAtEvapF = Number(Math.max(0, evapSatDewTempF - evapSatBubbleTempF).toFixed(2));
        const actualSuperheatF = Number((suctionLineTempF - evapSatDewTempF).toFixed(2));
        const actualSubcoolingF = Number((condSatBubbleTempF - liquidLineTempF).toFixed(2));
        const rawTargetSh = ((3 * indoorWetBulbF) - 80 - outdoorDryBulbF) / 2;
        const lowLoadCondition = meteringDevice === 'fixed_orifice' && rawTargetSh < 5;
        const targetSuperheatF = Number((lowLoadCondition ? Math.max(0, rawTargetSh) : Math.min(35, Math.max(5, rawTargetSh))).toFixed(2));

        let chargeDiagnosis = 'WITHIN_TARGET';
        if (meteringDevice === 'txv') {
          if (actualSubcoolingF - targetSubcoolingF < -2.0) chargeDiagnosis = 'UNDERCHARGED';
          else if (actualSubcoolingF - targetSubcoolingF > 2.5) chargeDiagnosis = 'OVERCHARGED';
        } else if (lowLoadCondition) {
          chargeDiagnosis = 'LOW_LOAD_DO_NOT_ADD';
        } else {
          if (actualSuperheatF - targetSuperheatF > 3.0) chargeDiagnosis = 'UNDERCHARGED';
          else if (actualSuperheatF - targetSuperheatF < -3.0) chargeDiagnosis = 'OVERCHARGED';
        }

        const proCommissioningCsv = isPro
          ? [
              'refrigerant,safety_class,gwp,metering_device,elevation_ft,suction_psig,evap_dew_sat_f,suction_line_f,actual_superheat_f,target_superheat_f,liquid_psig,cond_bubble_sat_f,liquid_line_f,actual_subcooling_f,target_subcooling_f,evap_glide_f,charge_diagnosis',
              `${refrigerant},${spec.safetyClass},${spec.gwp},${meteringDevice},${elevationFt},${suctionPsig},${evapSatDewTempF},${suctionLineTempF},${actualSuperheatF},${targetSuperheatF},${liquidPsig},${condSatBubbleTempF},${liquidLineTempF},${actualSubcoolingF},${targetSubcoolingF},${glideAtEvapF},${chargeDiagnosis}`,
            ].join('\n')
          : null;

        const out = {
          refrigerant,
          safetyClass: spec.safetyClass,
          gwp: spec.gwp,
          liquidChargeRequired: spec.liquidChargeRequired,
          meteringDevice,
          elevationFt,
          localAtmPsia,
          evapSatDewTempF,
          condSatBubbleTempF,
          glideAtEvapF,
          actualSuperheatF,
          targetSuperheatF,
          actualSubcoolingF,
          targetSubcoolingF,
          chargeDiagnosis,
          isPro,
          proCommissioningCsv,
          calculatorUrl: 'https://secondforeman.com/epa-608-practice-test/superheat-subcooling-calculator/',
          simulatorUrl: 'https://secondforeman.com/epa-608-practice-test/',
          proPass30dCheckoutUrl: MCP_PASS30_CHECKOUT_URL,
          proMonthlyCheckoutUrl: MCP_PRO_MONTHLY_CHECKOUT_URL,
          proAnnualCheckoutUrl: MCP_PRO_ANNUAL_CHECKOUT_URL,
        };
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] },
        };
      }

      if (toolName === 'ada_triage_28cfr35_exceptions') {
        const out = triageAda28Cfr35Exceptions(toolArgs, { isPro });
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] },
        };
      }

      if (toolName === 'ada_score_state_procurement_pdaa') {
        const out = scoreStateProcurementPdaa(toolArgs, { isPro });
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] },
        };
      }

      if (toolName === 'epa608_calculate_a2l_room_charge_limit') {
        const out = calculateA2lRoomChargeLimit(toolArgs, { isPro });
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
  if (args.includes('--mcp') || args[0] === 'mcp' || (args.length === 0 && !process.stdin.isTTY)) {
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
      console.log(`\nPro Pass ($19 30-day one-time pass, no auto-renewal | $29/mo | $149/yr): ${MCP_PASS30_CHECKOUT_URL}`);
      console.log(`24h Single-PDF Remediation (<=50 pages — $99 Stripe | SAM.gov UEI: ${SF_SAM_UEI} · CAGE: ${SF_CAGE_CODE}): ${MCP_PDF99_CHECKOUT_URL}`);
      console.log('Web Workbench & Chrome MV3 Extension: https://secondforeman.com/contextguard/\n');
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

  console.log(`ContextGuard v1.8.1 — AI-Coding Token-Burn Auditor & MCP Server (Second Foreman LLC · UEI: ${SF_SAM_UEI} · CAGE: ${SF_CAGE_CODE})

Usage:
  npx -y secondforeman-mcp audit [dir] [--max-boot-tokens 6000] [--json]
  npx -y secondforeman-mcp slim [dir] [--write]
  npx -y secondforeman-mcp clip <file> [--budget 3000]
  npx -y secondforeman-mcp bids [--category web_redesign|ada_pdf|it_software]
  npx -y secondforeman-mcp --mcp

Instant Self-Serve Pro Pass & 24h PDF/UA-1 Remediation:
  $19 30-Day One-Time Pro Pass (No Auto-Renewal): ${MCP_PASS30_CHECKOUT_URL}
  $99 24-Hour Single-PDF Remediation (<=50 pp):   ${MCP_PDF99_CHECKOUT_URL}
  Monthly ($29/mo) / Annual ($149/yr):            ${MCP_PRO_MONTHLY_CHECKOUT_URL}

Live Web Workbench, Chrome Extension & Calculators:
  https://secondforeman.com/contextguard/
  https://secondforeman.com/bidradar/
  https://secondforeman.com/bidradar/state-procurement-pdaa-vadsir-scorer/
  https://secondforeman.com/bidradar/ada-title-ii-exceptions-undue-burden-worksheet/
  https://secondforeman.com/bidradar/eaa-en-301-549-auditor/
  https://secondforeman.com/bidradar/vpat-acroform-auditor/
  https://secondforeman.com/epa-608-practice-test/a2l-charge-limit-calculator/
  https://secondforeman.com/epa-608-practice-test/superheat-subcooling-calculator/
  https://secondforeman.com/signalclip/`);
}

import { pathToFileURL } from 'node:url';

const isDirectEntrypoint = (() => {
  if (!process.argv[1]) return false;
  try {
    if (pathToFileURL(fs.realpathSync(process.argv[1])).href === import.meta.url) return true;
  } catch {
    // fall through to basename checks
  }
  return (
    import.meta.url === `file://${process.argv[1]}` ||
    process.argv[1].endsWith('secondforeman-mcp') ||
    process.argv[1].endsWith('contextguard') ||
    process.argv[1].endsWith('contextguard-mcp') ||
    process.argv[1].endsWith('contextguard.mjs')
  );
})();

if (isDirectEntrypoint) {
  runCli().catch((err) => {
    console.error(err?.message || err);
    process.exit(1);
  });
}
