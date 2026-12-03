import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  estimateTokens,
  auditContextBundle,
  compileSlimArtifacts,
  compressWebDocument,
} from '../src/core.mjs';
import { verifyContextGuardLicense } from '../src/licensing.mjs';
import { handleMcpRequest } from '../bin/contextguard.mjs';

test('auditContextBundle flags oversized boot files, duplicate reads, and compaction spirals', () => {
  const bigDoc = '# CLAUDE.md\n- Never commit secrets.\n' + 'Repeated historical log line.\n'.repeat(1800);
  const transcript = Array.from({ length: 10 }, () => '{"AbsolutePath":"/repo/CLAUDE.md"}').join('\n');
  const res = auditContextBundle([
    { path: 'CLAUDE.md', content: bigDoc },
    { path: 'package-lock.json', content: '{"lockfileVersion":3,"packages":{' + '"a":1,'.repeat(500) + '"z":2}}' },
    { path: 'session.jsonl', content: transcript },
  ]);

  assert.equal(res.ok, true);
  assert.ok(res.totalTokens > res.optimizedTokens);
  assert.ok(res.reductionPct > 50);
  assert.ok(res.findings.some((f) => f.code === 'OVERSIZED_BOOT_FILE'));
  assert.ok(res.findings.some((f) => f.code === 'LOCKFILE_IN_CONTEXT'));
  assert.ok(res.findings.some((f) => f.code === 'DUPLICATE_FILE_READ_LOOP'));
});

test('compileSlimArtifacts builds <5 KB START.md and compressWebDocument strips script/style noise', () => {
  const compiled = compileSlimArtifacts('=== FILE: CLAUDE.md ===\n# Rules\n- Always run tests before merging.\n' + ' filler text '.repeat(3000));
  assert.ok(compiled.startMd.length <= 4600);
  assert.ok(compiled.startMd.includes('Always run tests before merging.'));
  assert.ok(compiled.claudeIgnore.includes('package-lock.json'));

  const html = '<html><script>const x = "' + 'A'.repeat(3000) + '";</script><body><h1>Spec</h1><p>Keep this.</p></body></html>';
  const clip = compressWebDocument(html, { budgetTokens: 1500 });
  assert.ok(clip.beforeTokens > clip.afterTokens);
  assert.ok(clip.markdown.includes('# Spec'));
  assert.ok(!clip.markdown.includes('const x ='));
});

test('MCP JSON-RPC handler v1.8.1 answers initialize, tools/list (16 annotated tools), ADA/PDAA-VADSIR/28-CFR-35/EAA/EPA/HVAC/A2L/GovCon/PDF-UA/AcroForm-VPAT/Repo tools, and SSRF guards', async () => {
  const initRes = await handleMcpRequest({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
  assert.equal(initRes.result.serverInfo.name, 'contextguard-mcp');
  assert.equal(initRes.result.serverInfo.version, '1.8.1');

  const listRes = await handleMcpRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
  assert.equal(listRes.result.tools.length, 16);
  for (const t of listRes.result.tools) {
    assert.equal(t.annotations?.readOnlyHint, true);
    assert.equal(t.annotations?.destructiveHint, false);
    assert.equal(t.annotations?.idempotentHint, true);
  }

  const callRes = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: { name: 'contextguard_compress_web_doc', arguments: { html_or_text: '<h1>Hello</h1><script>bad()</script>', budget_tokens: 800 } },
  });
  assert.ok(callRes.result.content[0].text.includes('# Hello'));

  const adaRes = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 4,
    method: 'tools/call',
    params: { name: 'ada_estimate_pdf_ua_remediation', arguments: { pdfCount: 50, avgPagesPerPdf: 4 } },
  });
  const adaJson = JSON.parse(adaRes.result.content[0].text);
  assert.equal(adaJson.totalPages, 200);
  assert.equal(adaJson.fitsFederalGpc15k, true);
  assert.equal(adaJson.samUei, 'U4BYU2ELNVW1');
  assert.equal(adaJson.cageCode, '280W0');
  assert.equal(adaJson.singlePdfCheckoutUrl, 'https://secondforeman.com/api/checkout?plan=pdf99&from=mcp');
  assert.equal(adaJson.proPass30dCheckoutUrl, 'https://secondforeman.com/api/checkout?plan=pass30&from=mcp');
  assert.equal(adaJson.exceptionsWorkbenchUrl, 'https://secondforeman.com/bidradar/ada-title-ii-exceptions-undue-burden-worksheet/');
  assert.equal(adaJson.stateProcurementWorkbenchUrl, 'https://secondforeman.com/bidradar/state-procurement-pdaa-vadsir-scorer/');
  assert.ok(adaJson.deadlineLabel.includes('April 26, 2027') && adaJson.deadlineLabel.includes('91 FR 20902'));

  const epaRes = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 5,
    method: 'tools/call',
    params: { name: 'epa608_calculate_leak_rate', arguments: { category: 'comfort_cooling', refrigerant: 'R-454B', chargeLbs: 20, addedNowLbs: 4, daysSinceLastAdd: 182.5 } },
  });
  const epaJson = JSON.parse(epaRes.result.content[0].text);
  assert.equal(epaJson.exceedsAnnualizing, true);

  const govRes = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 8,
    method: 'tools/call',
    params: { name: 'govcon_calculate_gpc_unison_margin', arguments: { sellerBidUsd: 12500, supplierCogsUsd: 8400, shippingFobDestUsd: 250, unisonFeePct: 3.0, paymentMethod: 'GPC_CARD' } },
  });
  const govJson = JSON.parse(govRes.result.content[0].text);
  assert.equal(govJson.buyerAwardTotalUsd, 12875);
  assert.equal(govJson.netProfitUsd, 3476.32);
  assert.equal(govJson.fitsFederalGpc15k, true);

  const ssrfRes = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 6,
    method: 'tools/call',
    params: { name: 'ada_audit_public_webpage', arguments: { url: 'https://127.0.0.1.nip.io/admin' } },
  });
  assert.equal(ssrfRes.error.code, -32602);

  const mockFetch = async () =>
    new Response('<html><body><h1>Portal</h1><img src="/a.png"><a href="/doc.pdf">PDF</a></body></html>', {
      status: 200,
      headers: { 'content-type': 'text/html' },
    });
  const wcagRes = await handleMcpRequest(
    { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'ada_audit_public_webpage', arguments: { url: 'https://agency.example.gov/' } } },
    { fetchImpl: mockFetch }
  );
  const wcagJson = JSON.parse(wcagRes.result.content[0].text);
  assert.equal(wcagJson.imagesMissingAlt, 1);
  assert.equal(wcagJson.linkedPdfCount, 1);

  const ssrfPdfRes = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 88,
    method: 'tools/call',
    params: { name: 'ada_inspect_public_pdf_ua', arguments: { url: 'http://127.0.0.1/internal.pdf' } },
  });
  assert.equal(ssrfPdfRes.error.code, -32602);

  let pdfHops = 0;
  const mockPdfFetch = async (u) => {
    pdfHops += 1;
    if (String(u).endsWith('/redirect.pdf')) {
      return new Response('', { status: 302, headers: { location: 'https://agency.example.gov/spec.pdf' } });
    }
    return new Response(
      '%PDF-1.7\n1 0 obj << /Type /Catalog /MarkInfo << /Marked true >> /StructTreeRoot 3 0 R /Lang (en-US) /ViewerPreferences << /DisplayDocTitle true >> >> endobj\n2 0 obj << /Type /Pages /Count 4 >> endobj\n5 0 obj << /Type /Font /BaseFont /Helvetica >> endobj\n<pdfuaid:part>1</pdfuaid:part>\n%%EOF',
      { status: 200, headers: { 'content-type': 'application/pdf' } }
    );
  };
  const pdfRes = await handleMcpRequest(
    { jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'ada_inspect_public_pdf_ua', arguments: { url: 'https://agency.example.gov/redirect.pdf' } } },
    { fetchImpl: mockPdfFetch }
  );
  const pdfJson = JSON.parse(pdfRes.result.content[0].text);
  assert.equal(pdfHops, 2);
  assert.equal(pdfJson.pdfUaScore, 100);
  assert.equal(pdfJson.pageCount, 4);

  const badRepoRes = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 99,
    method: 'tools/call',
    params: { name: 'contextguard_scan_public_repo', arguments: { repo: '../secret' } },
  });
  assert.equal(badRepoRes.error.code, -32602);

  const mockRepoFetch = async (u) => {
    if (String(u).endsWith('/AGENTS.md')) return new Response('# Agent Rules\n- Test first.\n\u202E', { status: 200 });
    if (String(u).endsWith('/CLAUDE.md')) return new Response('# Project Rules\n- Slim boot card.\n', { status: 200 });
    return new Response('Not Found', { status: 404 });
  };
  const repoRes = await handleMcpRequest(
    { jsonrpc: '2.0', id: 10, method: 'tools/call', params: { name: 'contextguard_scan_public_repo', arguments: { repo: 'acme/demo.git' } } },
    { fetchImpl: mockRepoFetch }
  );
  const repoJson = JSON.parse(repoRes.result.content[0].text);
  assert.equal(repoJson.repo, 'acme/demo');
  assert.equal(repoJson.filesFound.length, 2);
  assert.equal(repoJson.unicodeAlertCount, 1);

  // Tool #11: ada_inspect_acroform_and_vpat (SSRF guard, XFA/30-field $43 pricing, static scan FAIL, empty /Fields [], blank /TU, linear FlateDecode)
  const ssrfVpatRes = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 110,
    method: 'tools/call',
    params: { name: 'ada_inspect_acroform_and_vpat', arguments: { url: 'http://169.254.169.254/latest/meta-data/' } },
  });
  assert.equal(ssrfVpatRes.error.code, -32602);

  const fieldObjs = Array.from({ length: 30 }, (_, i) => `${20 + i} 0 obj << /FT /Tx /T (Field_${i}) /TU () >> endobj`).join('\n');
  const xfaPdf = [
    '%PDF-1.6',
    '1 0 obj << /Type /Catalog /Pages 2 0 R /AcroForm << /XFA 99 0 R /Fields [20 0 R] >> >> endobj',
    '2 0 obj << /Type /Pages /Count 7 >> endobj',
    '5 0 obj << /Type /Font /Subtype /TrueType /BaseFont /Helvetica >> endobj',
    fieldObjs,
    '%%EOF',
  ].join('\n');
  const vpatXfaRes = await handleMcpRequest(
    { jsonrpc: '2.0', id: 111, method: 'tools/call', params: { name: 'ada_inspect_acroform_and_vpat', arguments: { url: 'https://hospital.example.org/forms/intake.pdf', productName: 'Intake Form' } } },
    { fetchImpl: async () => new Response(xfaPdf, { status: 200, headers: { 'content-type': 'application/pdf' } }) }
  );
  const vpatXfaJson = JSON.parse(vpatXfaRes.result.content[0].text);
  assert.equal(vpatXfaJson.hasXfa, true);
  assert.equal(vpatXfaJson.totalFieldCount, 30);
  assert.equal(vpatXfaJson.tuTooltipCount, 0);
  assert.equal(vpatXfaJson.estimatedFormRemediationUsd, 43);
  assert.equal(vpatXfaJson.fullVpatMarkdown, null);
  assert.equal(vpatXfaJson.vpatPreviewCriteria.length, 4);

  const staticScanPdf = '%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Count 4 >> endobj\n3 0 obj << /Subtype /Image >> endobj\n%%EOF';
  const vpatScanRes = await handleMcpRequest(
    { jsonrpc: '2.0', id: 112, method: 'tools/call', params: { name: 'ada_inspect_acroform_and_vpat', arguments: { url: 'https://hospital.example.org/forms/scan.pdf' } } },
    { fetchImpl: async () => new Response(staticScanPdf, { status: 200 }), isProOverride: true }
  );
  const vpatScanJson = JSON.parse(vpatScanRes.result.content[0].text);
  assert.ok(vpatScanJson.formReadinessScore < 65);
  assert.equal(vpatScanJson.grade, 'FAIL');
  assert.equal(vpatScanJson.vpatCriteria.length, 14);
  const scanMap = Object.fromEntries(vpatScanJson.vpatCriteria.map((c) => [c.criterion, c.conformance]));
  assert.equal(scanMap['WCAG 2.1.1 Keyboard (Level A)'], 'Does Not Support');
  assert.equal(scanMap['WCAG 4.1.2 Name, Role, Value (Level A)'], 'Does Not Support');

  const emptyFieldsStatic = '%PDF-1.7\n1 0 obj << /Type /Catalog /Pages 2 0 R /MarkInfo << /Marked true >> /StructTreeRoot 3 0 R /Lang (en-US) /ViewerPreferences << /DisplayDocTitle true >> /AcroForm << /Fields [ ] >> >> endobj\n2 0 obj << /Type /Pages /Count 2 >> endobj\n5 0 obj << /Type /Font /BaseFont /Arial >> endobj\n<pdfuaid:part>1</pdfuaid:part>\n%%EOF';
  const vpatEmptyRes = await handleMcpRequest(
    { jsonrpc: '2.0', id: 113, method: 'tools/call', params: { name: 'ada_inspect_acroform_and_vpat', arguments: { url: 'https://agency.example.gov/static.pdf' } } },
    { fetchImpl: async () => new Response(emptyFieldsStatic, { status: 200 }), isProOverride: true }
  );
  const vpatEmptyJson = JSON.parse(vpatEmptyRes.result.content[0].text);
  assert.equal(vpatEmptyJson.totalFieldCount, 0);
  assert.equal(vpatEmptyJson.formReadinessScore, 100);
  assert.equal(vpatEmptyJson.estimatedFormRemediationUsd, 0);

  // Real zlib /FlateDecode stream inflation + nested /DecodeParms dictionary
  const zlibMod = await import('node:zlib');
  const compressedObj = zlibMod.default.deflateSync(
    Buffer.from('10 0 obj << /FT /Tx /T (CompressedField) /TU (Accessible Flate Tooltip) /StructParent 1 >> endobj\n20 0 obj << /S /Form /K 10 >> endobj', 'latin1')
  );
  const headerPart = Buffer.from(
    '%PDF-1.7\n1 0 obj << /Type /Catalog /Pages 2 0 R /MarkInfo << /Marked true >> /StructTreeRoot 3 0 R /Lang (en-US) /ViewerPreferences << /DisplayDocTitle true >> /AcroForm << /Fields [10 0 R] >> >> endobj\n2 0 obj << /Type /Pages /Count 1 /Tabs /S >> endobj\n5 0 obj << /Type /Font /BaseFont /Arial >> endobj\n<pdfuaid:part>1</pdfuaid:part>\n6 0 obj << /Filter /FlateDecode /DecodeParms << /Columns 1 >> >> stream\n',
    'latin1'
  );
  const flatePdfBytes = Buffer.concat([headerPart, compressedObj, Buffer.from('\nendstream\nendobj\n%%EOF', 'latin1')]);
  const flateRes = await handleMcpRequest(
    { jsonrpc: '2.0', id: 114, method: 'tools/call', params: { name: 'ada_inspect_acroform_and_vpat', arguments: { url: 'https://agency.example.gov/flate-form.pdf' } } },
    { fetchImpl: async () => new Response(flatePdfBytes, { status: 200 }), isProOverride: true }
  );
  const flateJson = JSON.parse(flateRes.result.content[0].text);
  assert.equal(flateJson.totalFieldCount, 1);
  assert.equal(flateJson.tuTooltipCount, 1);
  assert.equal(flateJson.formReadinessScore, 100);

  // Adversarial unclosed /TU (a\\\\... backslash sequence at EOF must NOT backtrack exponentially (< 30ms)
  const redosPdf = '%PDF-1.7\n1 0 obj << /Type /Pages /Count 1 >> endobj\n10 0 obj << /FT /Tx /TU (a' + '\\'.repeat(38) + '\n%%EOF';
  const tStart = performance.now();
  await handleMcpRequest(
    { jsonrpc: '2.0', id: 115, method: 'tools/call', params: { name: 'ada_inspect_acroform_and_vpat', arguments: { url: 'https://agency.example.gov/redos.pdf' } } },
    { fetchImpl: async () => new Response(redosPdf, { status: 200 }) }
  );
  const redosElapsed = performance.now() - tStart;
  assert.ok(redosElapsed < 30, `Expected non-backtracking /TU scan < 30ms on 38 unclosed backslashes, took ${redosElapsed.toFixed(1)}ms`);

  // Tool #12: ada_audit_eaa_en301549 (SSRF block, %PDF-/Content-Type validation, linear HTML scan, Clause 9 webpage & Clause 10 80-field PDF pricing parity)
  const ssrfEaa = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 120,
    method: 'tools/call',
    params: { name: 'ada_audit_eaa_en301549', arguments: { url: 'https://127.0.0.1/internal.pdf' } },
  });
  assert.equal(ssrfEaa.error.code, -32602);

  const fakePdfEaa = await handleMcpRequest(
    { jsonrpc: '2.0', id: 121, method: 'tools/call', params: { name: 'ada_audit_eaa_en301549', arguments: { url: 'https://shop.example.eu/bad.pdf' } } },
    { fetchImpl: async () => new Response('<html>404</html>', { status: 200, headers: { 'content-type': 'application/pdf' } }) }
  );
  assert.equal(fakePdfEaa.error.code, -32602);

  const pngEaa = await handleMcpRequest(
    { jsonrpc: '2.0', id: 122, method: 'tools/call', params: { name: 'ada_audit_eaa_en301549', arguments: { url: 'https://shop.example.eu/logo.png' } } },
    { fetchImpl: async () => new Response(new Uint8Array([137, 80, 78, 71]), { status: 200, headers: { 'content-type': 'image/png' } }) }
  );
  assert.equal(pngEaa.error.code, -32602);

  const webEaa = await handleMcpRequest(
    {
      jsonrpc: '2.0',
      id: 123,
      method: 'tools/call',
      params: { name: 'ada_audit_eaa_en301549', arguments: { url: 'https://shop.example.eu/', orgName: 'Shop EU GmbH', contactEmail: 'a11y@shop.example.eu' } },
    },
    {
      fetchImpl: async () =>
        new Response(
          '<!doctype html><html lang="en"><head><title>Shop EU</title><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><a href="#m">Skip</a><main id="m"><h1>Shop EU</h1><img src="/a.png" alt="Hero"><a href="/invoice.pdf">Invoice</a></main></body></html>',
          { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } }
        ),
      isProOverride: true,
    }
  );
  const webEaaJson = JSON.parse(webEaa.result.content[0].text);
  assert.equal(webEaaJson.targetKind, 'webpage');
  assert.equal(webEaaJson.clauses.length, 16);
  assert.ok(webEaaJson.fullStatementMarkdown.includes('Directive (EU) 2019/882'));

  const form80Fields = Array.from({ length: 80 }, (_, i) => `${20 + i} 0 obj << /FT /Tx /T (F_${i}) >> endobj`).join('\n');
  const form80Pdf = `%PDF-1.7\n1 0 obj << /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [20 0 R] >> >> endobj\n2 0 obj << /Type /Pages /Count 2 >> endobj\n5 0 obj << /Type /Font /BaseFont /Arial >> endobj\n${form80Fields}\n%%EOF`;
  const pdfEaa80 = await handleMcpRequest(
    { jsonrpc: '2.0', id: 124, method: 'tools/call', params: { name: 'ada_audit_eaa_en301549', arguments: { url: 'https://shop.example.eu/form80.pdf' } } },
    { fetchImpl: async () => new Response(form80Pdf, { status: 200, headers: { 'content-type': 'application/pdf' } }) }
  );
  const pdfEaa80Json = JSON.parse(pdfEaa80.result.content[0].text);
  assert.equal(pdfEaa80Json.targetKind, 'pdf');
  assert.equal(pdfEaa80Json.estimatedRemediationUsd, 60, '76-150 field PDF form tier must quote $60');
  assert.equal(pdfEaa80Json.clauses.length, 4);

  const htmlFlood = '<img src="x" '.repeat(6000) + '<title>'.repeat(3000);
  const tHtml = performance.now();
  await handleMcpRequest(
    { jsonrpc: '2.0', id: 125, method: 'tools/call', params: { name: 'ada_audit_eaa_en301549', arguments: { url: 'https://shop.example.eu/flood' } } },
    { fetchImpl: async () => new Response(htmlFlood, { status: 200, headers: { 'content-type': 'text/html' } }) }
  );
  assert.ok(performance.now() - tHtml < 150, 'HTML tag scan must remain linear-time (<150ms)');

  // Tool #13: epa608_calculate_superheat_subcooling (R-454B TXV glide & R-32 fixed-orifice ACCA target superheat)
  const hvacTxv = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 130,
    method: 'tools/call',
    params: {
      name: 'epa608_calculate_superheat_subcooling',
      arguments: {
        refrigerant: 'R-454B',
        meteringDevice: 'txv',
        suctionPsig: 107.0,
        suctionLineTempF: 52.0,
        liquidPsig: 300.8,
        liquidLineTempF: 90.0,
        targetSubcoolingF: 10,
      },
    },
  });
  const hvacTxvJson = JSON.parse(hvacTxv.result.content[0].text);
  assert.equal(hvacTxvJson.chargeDiagnosis, 'WITHIN_TARGET');
  assert.equal(hvacTxvJson.safetyClass, 'A2L');
  assert.equal(hvacTxvJson.liquidChargeRequired, true);
  assert.ok(Math.abs(hvacTxvJson.actualSuperheatF - 12.0) <= 0.3);
  assert.ok(Math.abs(hvacTxvJson.actualSubcoolingF - 10.0) <= 0.3);

  const hvacFixed = await handleMcpRequest(
    {
      jsonrpc: '2.0',
      id: 131,
      method: 'tools/call',
      params: {
        name: 'epa608_calculate_superheat_subcooling',
        arguments: {
          refrigerant: 'R-32',
          meteringDevice: 'fixed_orifice',
          suctionPsig: 121.0,
          suctionLineTempF: 58.0,
          liquidPsig: 326.0,
          liquidLineTempF: 92.0,
          indoorWetBulbF: 64,
          outdoorDryBulbF: 96,
        },
      },
    },
    { isProOverride: true }
  );
  const hvacFixedJson = JSON.parse(hvacFixed.result.content[0].text);
  assert.equal(hvacFixedJson.targetSuperheatF, 8.0);
  assert.equal(hvacFixedJson.chargeDiagnosis, 'UNDERCHARGED');
  assert.ok(hvacFixedJson.proCommissioningCsv.includes('R-32'));

  // Tool #14: ada_triage_28cfr35_exceptions (28 CFR § 35.201 5 exceptions, § 35.104 4-condition archive, § 35.204 undue burden, § 35.205 minimal impact)
  const triageTrap = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 140,
    method: 'tools/call',
    params: {
      name: 'ada_triage_28cfr35_exceptions',
      arguments: {
        entityName: 'City of Exampleton',
        entityTier: 'pop_50k_plus',
        contentCategory: 'conventional_doc',
        createdBeforeComplianceDate: true,
        usedForActiveServiceOrProgram: true,
        retainedExclusivelyForReference: false,
        unalteredSinceArchiving: true,
        storedInClearlyIdentifiedArchive: true,
        docCount: 40,
        avgPagesPerDoc: 5,
        scannedSharePct: 25,
      },
    },
  });
  const triageTrapJson = JSON.parse(triageTrap.result.content[0].text);
  assert.equal(triageTrapJson.qualifiesFor35201Exception, false, 'Active permit/service PDF placed in /archive/ never qualifies under § 35.201(a) or (b)');
  assert.equal(triageTrapJson.mustRemediateNowDocs, 40);
  assert.equal(triageTrapJson.fullWorksheetMarkdown, null);
  assert.equal(triageTrapJson.workbenchUrl, 'https://secondforeman.com/bidradar/ada-title-ii-exceptions-undue-burden-worksheet/');
  assert.ok(triageTrapJson.scopeDisclaimer.includes('Not legal advice'));

  const triageArchivePro = await handleMcpRequest(
    {
      jsonrpc: '2.0',
      id: 141,
      method: 'tools/call',
      params: {
        name: 'ada_triage_28cfr35_exceptions',
        arguments: {
          entityName: '=County Water | District',
          entityTier: 'special_district',
          contentCategory: 'archived_web_content',
          createdBeforeComplianceDate: true,
          usedForActiveServiceOrProgram: false,
          retainedExclusivelyForReference: true,
          unalteredSinceArchiving: true,
          storedInClearlyIdentifiedArchive: true,
          evaluate35204UndueBurden: true,
          allProgramResourcesConsidered: true,
          headOfEntityOrDesigneeNamed: true,
          writtenStatementOfReasonsPrepared: true,
          maximumExtentAlternativeActionDefined: true,
          evaluate35205MinimalImpact: true,
          timelinessEquivalent: true,
          privacyEquivalent: true,
          independenceEquivalent: true,
          easeOfUseEquivalent: true,
          docCount: 300,
          avgPagesPerDoc: 8,
        },
      },
    },
    { isProOverride: true }
  );
  const triageProJson = JSON.parse(triageArchivePro.result.content[0].text);
  assert.equal(triageProJson.entityName, '=County Water | District');
  assert.equal(triageProJson.qualifiesFor35201Exception, true);
  assert.equal(triageProJson.matchedExceptionCode, '28_CFR_35_201_A_ARCHIVED_WEB_CONTENT');
  assert.equal(triageProJson.exemptQualifyingDocs, 300);
  assert.equal(triageProJson.mustRemediateNowDocs, 0);
  assert.equal(triageProJson.undueBurden35204ProceduralComplete, true);
  assert.equal(triageProJson.minimalImpact35205AllFourMet, true);
  assert.ok(triageProJson.fullWorksheetMarkdown.includes('28 CFR § 35.204'));
  assert.ok(triageProJson.fullWorksheetMarkdown.includes('\\| District'));
  assert.ok(triageProJson.fullTriageCsv.includes('"\'=County Water | District"'));
  assert.ok(triageProJson.fullTriageCsv.includes('28_CFR_35_201_A_ARCHIVED_WEB_CONTENT'));

  const negDocsErr = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 142,
    method: 'tools/call',
    params: { name: 'ada_triage_28cfr35_exceptions', arguments: { docCount: -5 } },
  });
  assert.equal(negDocsErr.error.code, -32602);

  const overPctErr = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 143,
    method: 'tools/call',
    params: { name: 'ada_triage_28cfr35_exceptions', arguments: { scannedSharePct: 105 } },
  });
  assert.equal(overPctErr.error.code, -32602);

  // Tool #15: ada_score_state_procurement_pdaa (TX DIR 1 TAC 206/213 PDAA/VADSIR/>$500k gate, WA USER-01 WCAG 2.2 AA, VA HB2541, Pro .md/.csv formula neutralization, -32602 validation)
  const pdaaTxRes = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 150,
    method: 'tools/call',
    params: {
      name: 'ada_score_state_procurement_pdaa',
      arguments: {
        vendorName: 'Lone Star Cloud Systems',
        targetState: 'TX_DIR',
        contractValueUsd: 650000,
        includesDevServices: true,
        includesCotsOrSaas: true,
        hasVpat25: false,
        vadsirPrepared: false,
        thirdPartyTestingPlanned: false,
        untaggedPdfCount: 20,
        avgPagesPerPdf: 5,
      },
    },
  });
  const pdaaTxJson = JSON.parse(pdaaTxRes.result.content[0].text);
  assert.equal(pdaaTxJson.targetState, 'TX_DIR');
  assert.equal(pdaaTxJson.thirdPartyTestingRequiredTx500k, true);
  assert.equal(pdaaTxJson.vadsirRequired, true);
  assert.equal(pdaaTxJson.bidResponsiveReady, false);
  assert.equal(pdaaTxJson.estimatedPdfRemediationUsd, 150);
  assert.equal(pdaaTxJson.checks.length, 3);
  assert.equal(pdaaTxJson.fullPacketMarkdown, null);
  assert.equal(pdaaTxJson.fullMatrixCsv, null);
  assert.equal(pdaaTxJson.workbenchUrl, 'https://secondforeman.com/bidradar/state-procurement-pdaa-vadsir-scorer/');
  assert.ok(pdaaTxJson.scopeDisclaimer.includes('Not legal advice'));

  const pdaaWaRes = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 151,
    method: 'tools/call',
    params: {
      name: 'ada_score_state_procurement_pdaa',
      arguments: {
        targetState: 'WA_USER_01',
        wcagTargetTested: 'wcag21_aa',
        includesDevServices: false,
        includesCotsOrSaas: true,
        hasVpat25: true,
      },
    },
  });
  const pdaaWaJson = JSON.parse(pdaaWaRes.result.content[0].text);
  assert.equal(pdaaWaJson.wcag22RequiredByState, true);
  assert.equal(pdaaWaJson.wcag22GapWarning, true);

  const pdaaProRes = await handleMcpRequest(
    {
      jsonrpc: '2.0',
      id: 152,
      method: 'tools/call',
      params: {
        name: 'ada_score_state_procurement_pdaa',
        arguments: {
          vendorName: '=State Vendor | LLC',
          targetState: 'MULTI_STATE',
          contractValueUsd: 750000,
          includesDevServices: true,
          includesCotsOrSaas: true,
          hasVpat25: true,
          vadsirPrepared: true,
          thirdPartyTestingPlanned: true,
          wcagTargetTested: 'wcag22_aa',
          pdaaPolicy: 3,
          pdaaOrgStructure: 3,
          pdaaSdlcIntegration: 3,
          pdaaCorrectiveProcess: 2,
          pdaaStaffSkills: 2,
          pdaaPublicInfo: 2,
        },
      },
    },
    { isProOverride: true }
  );
  const pdaaProJson = JSON.parse(pdaaProRes.result.content[0].text);
  assert.equal(pdaaProJson.pdaaRawPoints, 15);
  assert.equal(pdaaProJson.pdaaScore100, 83);
  assert.equal(pdaaProJson.maturityStage, 'STAGE_3_OPTIMIZE');
  assert.equal(pdaaProJson.bidResponsiveReady, true);
  assert.equal(pdaaProJson.checks.length, 10);
  assert.ok(pdaaProJson.fullPacketMarkdown.includes('VADSIR'));
  assert.ok(pdaaProJson.fullPacketMarkdown.includes('\\| LLC'));
  assert.ok(pdaaProJson.fullMatrixCsv.includes('"\'=State Vendor | LLC"'));

  for (const [badId, badArgs] of [
    [153, { targetState: 'INVALID_STATE' }],
    [154, { targetState: 'TX_DIR', pdaaPolicy: 5 }],
    [155, { targetState: 'TX_DIR', contractValueUsd: -10 }],
    [156, { targetState: 'TX_DIR', includesDevServices: 'yes' }],
  ]) {
    const errRes = await handleMcpRequest({
      jsonrpc: '2.0',
      id: badId,
      method: 'tools/call',
      params: { name: 'ada_score_state_procurement_pdaa', arguments: badArgs },
    });
    assert.equal(errRes.error.code, -32602);
  }

  // Tool #16: epa608_calculate_a2l_room_charge_limit (free zoning damper trap + Pro .md/.csv + -32602 validation)
  const a2lTrapRes = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 160,
    method: 'tools/call',
    params: {
      name: 'epa608_calculate_a2l_room_charge_limit',
      arguments: {
        projectOrSiteName: 'Zone Trap RTU',
        refrigerant: 'R-454B',
        systemType: 'ducted',
        factoryChargeLb: 14,
        totalLineSetFt: 55,
        factoryPrechargeFt: 15,
        extraOzPerFt: 0.6,
        conditionedAreaFt2: 1800,
        smallestZoneAreaFt2: 150,
        hasRdsInstalled: true,
        actualMitigationCfm: 600,
        hasZoneDampers: true,
        rdsOpensAllZoneDampers: false,
      },
    },
  });
  const a2lTrapJson = JSON.parse(a2lTrapRes.result.content[0].text);
  assert.equal(a2lTrapJson.totalSystemChargeLb, 15.5);
  assert.equal(a2lTrapJson.complianceStatus, 'FAIL');
  assert.ok(a2lTrapJson.blockingFailures.some((f) => f.includes('ZONING DAMPER TRAP')));
  assert.equal(a2lTrapJson.checks.length, 3);
  assert.equal(a2lTrapJson.fullChecklistMarkdown, null);
  assert.equal(a2lTrapJson.fullScheduleCsv, null);

  const a2lProRes = await handleMcpRequest(
    {
      jsonrpc: '2.0',
      id: 161,
      method: 'tools/call',
      params: {
        name: 'epa608_calculate_a2l_room_charge_limit',
        arguments: {
          projectOrSiteName: '=Denver Unit | 4B',
          refrigerant: 'R-454B',
          systemType: 'ducted',
          factoryChargeLb: 10,
          totalLineSetFt: 35,
          factoryPrechargeFt: 15,
          extraOzPerFt: 0.6,
          elevationFt: 5280,
          conditionedAreaFt2: 1400,
          smallestZoneAreaFt2: 300,
          hasRdsInstalled: true,
          actualMitigationCfm: 450,
          hasZoneDampers: true,
          rdsOpensAllZoneDampers: true,
        },
      },
    },
    { isProOverride: true }
  );
  const a2lProJson = JSON.parse(a2lProRes.result.content[0].text);
  assert.equal(a2lProJson.complianceStatus, 'PASS');
  assert.ok(a2lProJson.altitudeAdjustmentFactor > 1.1);
  assert.equal(a2lProJson.checks.length, 8);
  assert.ok(a2lProJson.fullChecklistMarkdown.includes('\\| 4B'));
  assert.ok(a2lProJson.fullScheduleCsv.includes('"\'=Denver Unit | 4B"'));
  assert.equal(a2lProJson.workbenchUrl, 'https://secondforeman.com/epa-608-practice-test/a2l-charge-limit-calculator/');

  for (const [badId, badArgs] of [
    [162, { refrigerant: 'R-410A' }],
    [163, { refrigerant: 'R-454B', systemType: 'hydronic' }],
    [164, { refrigerant: 'R-454B', factoryChargeLb: -2 }],
    [165, { refrigerant: 'R-454B', hasRdsInstalled: 'yes' }],
  ]) {
    const errRes = await handleMcpRequest({
      jsonrpc: '2.0',
      id: badId,
      method: 'tools/call',
      params: { name: 'epa608_calculate_a2l_room_charge_limit', arguments: badArgs },
    });
    assert.equal(errRes.error.code, -32602);
  }
});

test('Ed25519 license verifier rejects malformed tokens cleanly and accepts $19 pro_pass_30d SC1 tokens', async () => {
  const bad = await verifyContextGuardLicense('SC1.invalid.token');
  assert.equal(bad.valid, false);
  assert.ok(estimateTokens('hello world') >= 2);

  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pubRaw = publicKey.export({ type: 'spki', format: 'der' }).subarray(-32);
  const pubB64Url = Buffer.from(pubRaw).toString('base64url');
  const nowSec = Math.floor(Date.now() / 1000);
  const payloadSeg = Buffer.from(
    JSON.stringify({
      v: 1,
      plan: 'pro_monthly',
      tier: 'pro_pass_30d',
      sub: 'buyer@example.com',
      iat: nowSec,
      exp: nowSec + 31 * 86400,
      jti: 'sc_pass30_test',
    })
  ).toString('base64url');
  const sigSeg = crypto.sign(null, Buffer.from(`SC1.${payloadSeg}`), privateKey).toString('base64url');
  const verified = await verifyContextGuardLicense(`SC1.${payloadSeg}.${sigSeg}`, { verifyPubB64Url: pubB64Url });
  assert.equal(verified.valid, true);
  assert.equal(verified.plan, 'pro_pass_30d');
  assert.ok(verified.planLabel.includes('30-Day One-Time Pass'));
});

test('All 27 OIDC MCP Registry descriptors meet Official MCP Registry schema bounds and README links live Chrome Web Store items', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const repoRoot = path.resolve(import.meta.dirname, '..');
  const regDir = path.join(repoRoot, 'registry');
  const dirs = fs.readdirSync(regDir).filter((d) => fs.statSync(path.join(regDir, d)).isDirectory()).sort();
  assert.equal(dirs.length, 27);
  for (const must of [
    'bfsg-barrierefreiheit-annex-v',
    'r-454b-r-32-aim-act-pt-chart',
    'signalclip-b2b-pdf-extractor',
    'vpat-2-5-acr-wcag-2-1-auditor',
    '28-cfr-35-undue-burden-archived-pdf',
    'texas-dir-pdaa-state-vpat',
    'european-accessibility-act-eu',
    'bidclip-608pass-pro-suite',
    'epa608-a2l-hvac',
  ]) {
    assert.ok(dirs.includes(must), `missing registry/${must}`);
  }
  for (const dir of dirs) {
    const spec = JSON.parse(fs.readFileSync(path.join(regDir, dir, 'server.json'), 'utf8'));
    assert.equal(spec.name, `io.github.oneandroid-max/${dir}`);
    assert.ok(spec.name.length <= 64, `${spec.name} exceeds 64 chars`);
    assert.ok(spec.description.length <= 100, `${spec.name} description exceeds 100 chars`);
    assert.equal(spec.version, '1.8.1', `${spec.name} version must be 1.8.1`);
    assert.ok(spec.websiteUrl.startsWith('https://secondforeman.com/'));
    assert.ok(spec.websiteUrl.endsWith('/?ref=mcp-registry'), `${spec.name} websiteUrl must carry ?ref=mcp-registry`);
    assert.equal(spec.remotes[0].url, 'https://secondforeman.com/api/mcp');
  }
  const spec28 = JSON.parse(fs.readFileSync(path.join(regDir, '28-cfr-35-undue-burden-archived-pdf', 'server.json'), 'utf8'));
  assert.equal(spec28.websiteUrl, 'https://secondforeman.com/bidradar/ada-title-ii-exceptions-undue-burden-worksheet/?ref=mcp-registry');
  const specTx = JSON.parse(fs.readFileSync(path.join(regDir, 'texas-dir-pdaa-state-vpat', 'server.json'), 'utf8'));
  assert.equal(specTx.websiteUrl, 'https://secondforeman.com/bidradar/state-procurement-pdaa-vadsir-scorer/?ref=mcp-registry');
  const specA2l = JSON.parse(fs.readFileSync(path.join(regDir, 'epa608-a2l-hvac', 'server.json'), 'utf8'));
  assert.equal(specA2l.websiteUrl, 'https://secondforeman.com/epa-608-practice-test/a2l-charge-limit-calculator/?ref=mcp-registry');
  const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));
  const rootSrv = JSON.parse(fs.readFileSync(path.join(repoRoot, 'server.json'), 'utf8'));
  assert.equal(pkg.version, '1.8.1');
  assert.equal(rootSrv.version, '1.8.1');
  assert.equal(rootSrv.websiteUrl, 'https://secondforeman.com/contextguard/?ref=mcp-registry');
  const readme = fs.readFileSync(path.join(repoRoot, 'README.md'), 'utf8');
  assert.ok(readme.includes('https://chromewebstore.google.com/detail/chdlakehgngdamohjclpefafedagegom'));
  assert.ok(readme.includes('https://chromewebstore.google.com/detail/gmoeoooobgmecpnikopanmilbebjdphf'));
  assert.ok(readme.includes('https://secondforeman.com/api/checkout?plan=pass30&from=mcp'));
  assert.ok(readme.includes('https://secondforeman.com/api/checkout?plan=pdf99&from=mcp'));
  assert.ok(readme.includes('CAGE: 280W0'));
  assert.ok(!readme.includes('buy.stripe.com'));
  assert.ok(readme.includes('https://secondforeman.com/bidradar/ada-title-ii-exceptions-undue-burden-worksheet/'));
  assert.ok(readme.includes('https://secondforeman.com/bidradar/state-procurement-pdaa-vadsir-scorer/'));
  assert.ok(readme.includes('https://secondforeman.com/epa-608-practice-test/a2l-charge-limit-calculator/'));
  assert.ok(readme.includes('ada_triage_28cfr35_exceptions'));
  assert.ok(readme.includes('ada_score_state_procurement_pdaa'));
  assert.ok(readme.includes('epa608_calculate_a2l_room_charge_limit'));
  const binSrc = fs.readFileSync(path.join(repoRoot, 'bin', 'contextguard.mjs'), 'utf8');
  assert.ok(!binSrc.includes('buy.stripe.com'), 'bin/contextguard.mjs must route all Stripe links through /api/checkout');
  assert.equal(typeof pkg.scripts?.build, 'string', 'package.json must expose scripts.build for Glama pnpm run build');
});

test('Zero-arg piped stdio invocation (Glama mcp-proxy -- node ./bin/contextguard.mjs) answers MCP initialize & tools/list', { timeout: 5000 }, async () => {
  const { spawn } = await import('node:child_process');
  const path = await import('node:path');
  const binPath = path.resolve(import.meta.dirname, '..', 'bin', 'contextguard.mjs');
  const out = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [binPath], { stdio: ['pipe', 'pipe', 'pipe'] });
    child.stdout.setEncoding('utf8');
    let stdout = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), 4000);
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
      const newlineTerminated = stdout.split('\n');
      if (newlineTerminated.length - 1 >= 2) {
        child.stdin.end();
        child.kill();
      }
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', () => {
      clearTimeout(timer);
      resolve(stdout.split('\n').map((l) => l.trim()).filter(Boolean));
    });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }) + '\n');
    child.stdin.end(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }) + '\n');
  });
  const initMsg = JSON.parse(out[0]);
  const listMsg = JSON.parse(out[1]);
  assert.equal(initMsg.result?.serverInfo?.name, 'contextguard-mcp');
  assert.equal(initMsg.result?.serverInfo?.version, '1.8.1');
  assert.equal(listMsg.result?.tools?.length, 16);
});

test('secondforeman-mcp npm publishing manifest and GitHub Actions workflow are configured cleanly', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const rootDir = path.resolve(import.meta.dirname, '..');
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  assert.equal(pkg.bin?.['secondforeman-mcp'], './bin/contextguard.mjs');
  assert.equal(pkg.bin?.['contextguard-mcp'], './bin/contextguard.mjs');
  assert.deepEqual(pkg.files, ['bin/', 'src/', 'README.md', 'LICENSE']);
  assert.equal(pkg.mcpName, 'io.github.oneandroid-max/contextguard-compaction');
  assert.equal(pkg.repository?.url, 'git+https://github.com/oneandroid-max/contextguard-mcp.git');

  const wfPath = path.join(rootDir, '.github', 'workflows', 'publish-npm.yml');
  assert.ok(fs.existsSync(wfPath), 'publish-npm.yml workflow must exist');
  const wf = fs.readFileSync(wfPath, 'utf8');
  assert.ok(wf.includes('id-token: write'));
  assert.ok(wf.includes('pkg.name = "secondforeman-mcp"'));
  assert.ok(wf.includes('npm publish --provenance --access public'));

  const os = await import('node:os');
  const { execFileSync } = await import('node:child_process');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-mcp-bin-'));
  try {
    const symlinkPath = path.join(tmpDir, 'secondforeman-mcp');
    fs.symlinkSync(path.join(rootDir, 'bin', 'contextguard.mjs'), symlinkPath);
    const helpOut = execFileSync(process.execPath, [symlinkPath, '--help'], { encoding: 'utf8' });
    assert.ok(helpOut.includes('ContextGuard v1.8.1'), 'invoking via .bin/secondforeman-mcp symlink must execute CLI v1.8.1');
    assert.ok(helpOut.includes('https://secondforeman.com/api/checkout?plan=pass30&from=mcp'));
    assert.ok(helpOut.includes('https://secondforeman.com/api/checkout?plan=pdf99&from=mcp'));
    assert.ok(helpOut.includes('CAGE: 280W0'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

