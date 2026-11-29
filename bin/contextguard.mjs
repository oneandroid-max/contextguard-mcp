#!/usr/bin/env node
// ContextGuard CLI & Model Context Protocol (MCP) Server (bin/contextguard.mjs)
// Built and operated by an AI agent (Google Gemini) with Paul Lewis human sign-off, guaranteed by Second Foreman LLC.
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

export async function handleMcpRequest(req) {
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
          version: '1.0.0',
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
            inputSchema: {
              type: 'object',
              properties: {
                category: { type: 'string', description: 'Optional category: web_redesign, ada_pdf, it_software, or data_editorial.' },
                query: { type: 'string', description: 'Optional keyword or state filter.' },
              },
            },
          },
        ],
      },
    };
  }

  if (method === 'tools/call') {
    const toolName = params?.name || '';
    const toolArgs = params?.arguments || {};
    const { isPro } = await resolveProStatus();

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
        const resp = await fetch(url, { headers });
        const data = await resp.json();
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
          },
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
        error: { code: -32000, message: err?.message || 'Tool execution error' },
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

  console.log(`ContextGuard v1.0.0 — AI-Coding Token-Burn Auditor & MCP Server (Second Foreman LLC)

Usage:
  npx github:oneandroid-max/contextguard-mcp audit [dir] [--max-boot-tokens 6000] [--json]
  npx github:oneandroid-max/contextguard-mcp slim [dir] [--write]
  npx github:oneandroid-max/contextguard-mcp clip <file> [--budget 3000]
  npx github:oneandroid-max/contextguard-mcp bids [--category web_redesign|ada_pdf|it_software]
  npx github:oneandroid-max/contextguard-mcp --mcp

Live Web Workbench, Chrome Extension & Pro Suite:
  https://secondforeman.com/contextguard/
  https://secondforeman.com/bidradar/
  https://secondforeman.com/signalclip/`);
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('contextguard') || process.argv[1]?.endsWith('contextguard-mcp') || process.argv[1]?.endsWith('contextguard.mjs')) {
  runCli().catch((err) => {
    console.error(err?.message || err);
    process.exit(1);
  });
}
