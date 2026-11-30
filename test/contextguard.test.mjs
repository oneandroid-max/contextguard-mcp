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

test('MCP JSON-RPC handler v1.2.0 answers initialize, tools/list (8 annotated tools), ADA/EPA/GovCon calculators, and SSRF-hardened WCAG webpage audit', async () => {
  const initRes = await handleMcpRequest({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
  assert.equal(initRes.result.serverInfo.name, 'contextguard-mcp');
  assert.equal(initRes.result.serverInfo.version, '1.2.0');

  const listRes = await handleMcpRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
  assert.equal(listRes.result.tools.length, 8);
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
});

test('Ed25519 license verifier rejects malformed tokens cleanly', async () => {
  const bad = await verifyContextGuardLicense('SC1.invalid.token');
  assert.equal(bad.valid, false);
  assert.ok(estimateTokens('hello world') >= 2);
});
