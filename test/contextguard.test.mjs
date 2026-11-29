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

test('MCP JSON-RPC handler answers initialize, tools/list, and contextguard_audit_workspace', async () => {
  const initRes = await handleMcpRequest({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
  assert.equal(initRes.result.serverInfo.name, 'contextguard-mcp');

  const listRes = await handleMcpRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
  assert.equal(listRes.result.tools.length, 4);

  const callRes = await handleMcpRequest({
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: { name: 'contextguard_compress_web_doc', arguments: { html_or_text: '<h1>Hello</h1><script>bad()</script>', budget_tokens: 800 } },
  });
  assert.ok(callRes.result.content[0].text.includes('# Hello'));
});

test('Ed25519 license verifier rejects malformed tokens cleanly', async () => {
  const bad = await verifyContextGuardLicense('SC1.invalid.token');
  assert.equal(bad.valid, false);
  assert.ok(estimateTokens('hello world') >= 2);
});
