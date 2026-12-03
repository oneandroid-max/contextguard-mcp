// ContextGuard Core Engine — AI-Coding Token Burn Auditor, Boot-File Slimmer & Web/PR Context Compressor
// Built and operated by an AI agent (Google Gemini) with Paul Edward Lewis Jr. human sign-off, guaranteed by Second Foreman LLC.
// Zero external dependencies. Runs identically in Node 20+, Cloudflare Workers, Chrome Manifest V3, and Modern Browsers.

export const FREE_FILE_AUDIT_LIMIT = 12;
export const FREE_CLIP_TOKEN_CAP = 3500;

export const MODEL_PRICING_PER_1M_USD = Object.freeze({
  claude_opus: { id: 'claude_opus', label: 'Claude Opus 4.6', inputUsd: 15.0, cachedReadUsd: 1.5, outputUsd: 75.0 },
  claude_sonnet: { id: 'claude_sonnet', label: 'Claude Sonnet 4.6', inputUsd: 3.0, cachedReadUsd: 0.3, outputUsd: 15.0 },
  gpt5_codex: { id: 'gpt5_codex', label: 'GPT-5 / Codex CLI', inputUsd: 2.5, cachedReadUsd: 0.25, outputUsd: 10.0 },
});

const BOOT_FILENAME_RE = /(?:^|\/)(?:CLAUDE\.md|AGENTS\.md|GEMINI\.md|START\.md|\.cursorrules|\.windsurfrules|copilot-instructions\.md|revenue-plan.*\.md|README\.md)$/i;
const LOCK_OR_GENERATED_RE = /(?:^|\/)(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|Cargo\.lock|poetry\.lock|dist\/|build\/|\.next\/|coverage\/|node_modules\/|\.min\.(?:js|css)$)/i;
const BASE64_BLOB_RE = /(?:data:[a-z0-9.+-]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]{240,}|[A-Za-z0-9+/]{480,}={0,2})/;

export function estimateTokens(rawText) {
  const s = String(rawText || '');
  if (!s) return 0;
  // Code, JSON, and Markdown tokenize denser than prose (~3.55-3.85 chars/token depending on punctuation density).
  let punct = 0;
  const sampleLen = Math.min(s.length, 32768);
  for (let i = 0; i < sampleLen; i++) {
    const code = s.charCodeAt(i);
    if ((code >= 33 && code <= 47) || (code >= 58 && code <= 64) || (code >= 91 && code <= 96) || (code >= 123 && code <= 126)) {
      punct++;
    }
  }
  const punctRatio = sampleLen > 0 ? punct / sampleLen : 0;
  const charsPerToken = Math.max(2.9, 3.95 - punctRatio * 2.1);
  return Math.max(1, Math.ceil(s.length / charsPerToken));
}

export function estimateTurnBurnUsd(startupTokens, { turnsPerDay = 80, compactionsPerDay = 4 } = {}) {
  const tok = Math.max(0, Number(startupTokens) || 0);
  // Every compaction forces a cold re-read of boot files + summary, breaking prompt-cache continuity and multiplying input burn.
  const uncachedTurns = Math.min(turnsPerDay, 1 + compactionsPerDay * 3);
  const cachedTurns = Math.max(0, turnsPerDay - uncachedTurns);
  const out = {};
  for (const [key, m] of Object.entries(MODEL_PRICING_PER_1M_USD)) {
    const dailyUsd =
      ((tok * uncachedTurns) / 1_000_000) * m.inputUsd +
      ((tok * cachedTurns) / 1_000_000) * m.cachedReadUsd;
    out[key] = {
      label: m.label,
      dailyUsd: Number(dailyUsd.toFixed(2)),
      monthlyUsd: Number((dailyUsd * 22).toFixed(2)),
    };
  }
  return out;
}

/**
 * Normalizes virtual workspace entries or raw pasted transcript/markdown into { path, content, bytes, tokens } items.
 */
export function normalizeAuditEntries(input) {
  if (Array.isArray(input)) {
    return input
      .filter((x) => x && (typeof x.path === 'string' || typeof x.name === 'string'))
      .map((x) => {
        const p = String(x.path || x.name || 'untitled.md').trim();
        const content = String(x.content ?? '');
        const bytes = typeof x.bytes === 'number' ? x.bytes : new TextEncoder().encode(content).length;
        const tokens = typeof x.tokens === 'number' ? x.tokens : estimateTokens(content);
        return { path: p, content, bytes, tokens };
      });
  }

  const raw = String(input || '');
  if (!raw.trim()) return [];

  // Detect multi-file delimiter blocks: === FILE: path/to/file ===
  const markerRe = /^===\s*FILE:\s*([^\n=]+?)\s*===\s*$/gm;
  const matches = [...raw.matchAll(markerRe)];
  if (matches.length > 0) {
    const entries = [];
    for (let i = 0; i < matches.length; i++) {
      const start = matches[i].index + matches[i][0].length;
      const end = i + 1 < matches.length ? matches[i + 1].index : raw.length;
      const filePath = matches[i][1].trim();
      const content = raw.slice(start, end).replace(/^\n+|\n+$/g, '');
      entries.push({
        path: filePath,
        content,
        bytes: new TextEncoder().encode(content).length,
        tokens: estimateTokens(content),
      });
    }
    return entries;
  }

  // Detect JSONL agent transcript lines
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().startsWith('{') && l.trim().endsWith('}'));
  if (lines.length >= 3) {
    return [{
      path: 'session-transcript.jsonl',
      content: raw,
      bytes: new TextEncoder().encode(raw).length,
      tokens: estimateTokens(raw),
      isJsonl: true,
    }];
  }

  return [{
    path: 'CLAUDE.md',
    content: raw,
    bytes: new TextEncoder().encode(raw).length,
    tokens: estimateTokens(raw),
  }];
}

function scanDuplicateReadsInText(raw) {
  const counts = new Map();
  const patterns = [
    /(?:"AbsolutePath"|"file_path"|"TargetFile"|"path")\s*:\s*"([^"\n]{3,220})"/g,
    /\bview_file\b[^\n]{0,120}?([A-Za-z0-9_./-]+\.(?:md|ts|tsx|js|mjs|py|json|txt))/g,
    /^([A-Za-z0-9_./-]+\.(?:md|ts|tsx|js|mjs|py|json|txt))#L\d+/gm,
  ];
  for (const re of patterns) {
    for (const m of String(raw || '').matchAll(re)) {
      const target = m[1].trim();
      if (!target) continue;
      counts.set(target, (counts.get(target) || 0) + 1);
    }
  }
  return [...counts.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .map(([file, count]) => ({ file, count }));
}

export function auditContextBundle(input, { isPro = false, contextWindowTokens = 200_000 } = {}) {
  const allEntries = normalizeAuditEntries(input);
  const truncatedEntries = !isPro && allEntries.length > FREE_FILE_AUDIT_LIMIT;
  const entries = truncatedEntries ? allEntries.slice(0, FREE_FILE_AUDIT_LIMIT) : allEntries;

  let totalBytes = 0;
  let totalTokens = 0;
  let bootTokens = 0;
  let removableTokens = 0;
  const findings = [];
  const fileReports = [];
  const allRawJoined = entries.map((e) => e.content).join('\n');

  for (const item of entries) {
    totalBytes += item.bytes;
    totalTokens += item.tokens;
    const isBoot = BOOT_FILENAME_RE.test(item.path);
    const isLock = LOCK_OR_GENERATED_RE.test(item.path);
    const hasBase64 = BASE64_BLOB_RE.test(item.content);
    let saveable = 0;
    const flags = [];

    if (isLock) {
      flags.push('GENERATED_OR_LOCKFILE');
      saveable = item.tokens;
      findings.push({
        severity: 'high',
        code: 'LOCKFILE_IN_CONTEXT',
        target: item.path,
        wastedTokens: item.tokens,
        fix: `Exclude "${item.path}" in .claudeignore / .cursorignore so agents never ingest generated lockfiles.`,
      });
    } else if (isBoot && item.bytes > 6500) {
      const targetSlimTokens = Math.min(item.tokens, 1350);
      saveable = Math.max(0, item.tokens - targetSlimTokens);
      bootTokens += item.tokens;
      flags.push('OVERSIZED_BOOT_DOC');
      findings.push({
        severity: item.bytes > 35000 ? 'critical' : 'high',
        code: 'OVERSIZED_BOOT_FILE',
        target: item.path,
        wastedTokens: saveable,
        fix: `Replace "${item.path}" (${(item.bytes / 1024).toFixed(1)} KB / ${item.tokens.toLocaleString()} tok) with a <5 KB START.md boot card + on-demand section pointers.`,
      });
    } else if (isBoot) {
      bootTokens += item.tokens;
    }

    if (hasBase64) {
      const estBlobWaste = Math.round(item.tokens * 0.65);
      saveable = Math.max(saveable, estBlobWaste);
      flags.push('RAW_BASE64_PAYLOAD');
      findings.push({
        severity: 'critical',
        code: 'RAW_BASE64_OR_DATA_URI',
        target: item.path,
        wastedTokens: estBlobWaste,
        fix: `Strip base64/RFC payloads in "${item.path}" (avoid --json raw dumps on email/image/PDF tools).`,
      });
    }

    if (!isBoot && !isLock && item.tokens > 8000) {
      const estTrim = Math.round(item.tokens * 0.75);
      saveable = Math.max(saveable, estTrim);
      flags.push('UNBOUNDED_FILE_OR_DIFF');
      findings.push({
        severity: 'medium',
        code: 'UNBOUNDED_TOOL_DUMP',
        target: item.path,
        wastedTokens: estTrim,
        fix: `Read "${item.path}" with bounded line slices (<= 200 lines) or AST symbol summaries instead of whole-file reads.`,
      });
    }

    removableTokens += saveable;
    fileReports.push({
      path: item.path,
      bytes: item.bytes,
      tokens: item.tokens,
      saveableTokens: saveable,
      afterTokens: Math.max(0, item.tokens - saveable),
      flags,
    });
  }

  const dupReads = scanDuplicateReadsInText(allRawJoined);
  if (dupReads.length > 0) {
    const topDups = dupReads.slice(0, 5);
    const totalRepeatCount = dupReads.reduce((acc, d) => acc + (d.count - 1), 0);
    const estDupWaste = Math.min(totalTokens, totalRepeatCount * 2200);
    removableTokens = Math.min(totalTokens, removableTokens + Math.round(estDupWaste * 0.45));
    findings.push({
      severity: totalRepeatCount >= 8 ? 'critical' : 'high',
      code: 'DUPLICATE_FILE_READ_LOOP',
      target: topDups.map((d) => `${d.file} (${d.count}x)`).join(', '),
      wastedTokens: estDupWaste,
      fix: `Detected ${totalRepeatCount} repeated file reads across ${dupReads.length} files. Cache file digests in START.md / MCP state so post-compaction resumes do not re-read giant docs.`,
    });
  }

  const windowSharePct = Number(((totalTokens / contextWindowTokens) * 100).toFixed(1));
  const compactionSpiral = windowSharePct >= 35 || bootTokens >= 25_000;
  if (compactionSpiral) {
    findings.unshift({
      severity: 'critical',
      code: 'COMPACTION_SPIRAL_TRAP',
      target: `${windowSharePct}% of ${Math.round(contextWindowTokens / 1000)}k context window`,
      wastedTokens: removableTokens,
      fix: `Startup/session payload consumes ${totalTokens.toLocaleString()} tokens (${windowSharePct}% of window), causing auto-compaction every 10-15 minutes. Apply the generated START.md + .claudeignore below.`,
    });
  }

  const optimizedTokens = Math.max(450, totalTokens - removableTokens);
  const reductionPct = totalTokens > 0 ? Number((((totalTokens - optimizedTokens) / totalTokens) * 100).toFixed(1)) : 0;
  const burnBefore = estimateTurnBurnUsd(totalTokens, {
    turnsPerDay: 80,
    compactionsPerDay: compactionSpiral ? 6 : 1,
  });
  const burnAfter = estimateTurnBurnUsd(optimizedTokens, {
    turnsPerDay: 80,
    compactionsPerDay: 0,
  });

  const savingsMonthlyUsd = {
    claude_opus: Number(Math.max(0, burnBefore.claude_opus.monthlyUsd - burnAfter.claude_opus.monthlyUsd).toFixed(2)),
    claude_sonnet: Number(Math.max(0, burnBefore.claude_sonnet.monthlyUsd - burnAfter.claude_sonnet.monthlyUsd).toFixed(2)),
    gpt5_codex: Number(Math.max(0, burnBefore.gpt5_codex.monthlyUsd - burnAfter.gpt5_codex.monthlyUsd).toFixed(2)),
  };

  const healthScore = Math.max(
    5,
    Math.min(
      100,
      Math.round(100 - Math.min(65, windowSharePct * 0.9) - findings.filter((f) => f.severity === 'critical').length * 14 - findings.filter((f) => f.severity === 'high').length * 7)
    )
  );

  return {
    ok: true,
    isPro,
    truncatedEntries,
    totalFilesScanned: entries.length,
    totalFilesProvided: allEntries.length,
    totalBytes,
    totalTokens,
    optimizedTokens,
    savedTokens: Math.max(0, totalTokens - optimizedTokens),
    reductionPct,
    windowSharePct,
    compactionSpiral,
    healthScore,
    duplicateReads: dupReads,
    findings,
    files: fileReports.sort((a, b) => b.tokens - a.tokens),
    burnBefore,
    burnAfter,
    savingsMonthlyUsd,
  };
}

/**
 * Compiles a compact, deterministic <5 KB START.md boot card + .claudeignore + (Pro) MCP & CI configs.
 */
export function compileSlimArtifacts(input, { isPro = false, maxStartBytes = 4600 } = {}) {
  const entries = normalizeAuditEntries(input);
  const audit = auditContextBundle(entries, { isPro });

  const headings = [];
  const rules = [];
  for (const e of entries) {
    const lines = e.content.split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (/^#{1,3}\s+/.test(trimmed) && headings.length < 18) {
        headings.push(`[${e.path}] ${trimmed.replace(/^#+\s+/, '').slice(0, 90)}`);
      } else if (
        /^[-*]\s+/.test(trimmed) &&
        /\b(?:never|always|must|required|do not|strictly|gate|rule|test|verify)\b/i.test(trimmed) &&
        rules.length < 20
      ) {
        const cleaned = trimmed.replace(/^[-*]\s+/, '').replace(/\s+/g, ' ').slice(0, 155);
        if (!rules.includes(cleaned)) rules.push(cleaned);
      }
    }
  }

  const pointerLines = audit.files.slice(0, 12).map((f) => {
    const kb = (f.bytes / 1024).toFixed(1);
    return `- \`${f.path}\` (${kb} KB / ~${f.tokens} tok) — read on-demand by line slice only, never whole on boot.`;
  });

  let startMd = [
    '# START.md — Compact Agent Boot Card (Generated by ContextGuard)',
    '',
    `> Replaces ${audit.totalTokens.toLocaleString()} tokens (${(audit.totalBytes / 1024).toFixed(1)} KB) of startup reads with a <5 KB deterministic boot index (-${audit.reductionPct}% token burn).`,
    '',
    '## 1. Session & Post-Compaction Boot Protocol',
    '- Read **ONLY** this `START.md` file at session start and after compaction.',
    '- Never load full historical plans, changelogs, or lockfiles into context; inspect specific line slices (`<= 160` lines) only when a task touches that subsystem.',
    '- Avoid `--json` raw base64 outputs on CLI plugins and bound `git diff` / `grep` outputs with `--name-only` or `head -n 120`.',
    '',
    '## 2. Non-Negotiable Standing Guardrails',
    ...(rules.length ? rules.map((r) => `- ${r}`) : ['- Run unit tests and secret checks before opening any pull request.']),
    '',
    '## 3. On-Demand File Map (Do Not Bulk-Read)',
    ...(pointerLines.length ? pointerLines : ['- Add large reference docs here as path pointers.']),
    '',
    '## 4. Indexed Section Directory',
    ...(headings.length ? headings.slice(0, 12).map((h) => `- ${h}`) : ['- No markdown headings detected in input.']),
    '',
  ].join('\n');

  if (startMd.length > maxStartBytes) {
    startMd = startMd.slice(0, maxStartBytes - 64) + '\n\n<!-- Truncated cleanly to stay under 5 KB boot budget -->\n';
  }

  const claudeIgnore = [
    '# .claudeignore / .cursorignore — Generated by ContextGuard (Second Foreman LLC)',
    'node_modules/',
    'dist/',
    'build/',
    '.next/',
    'coverage/',
    '*.min.js',
    '*.min.css',
    '*.map',
    'package-lock.json',
    'pnpm-lock.yaml',
    'yarn.lock',
    'Cargo.lock',
    'poetry.lock',
    '*.png',
    '*.jpg',
    '*.jpeg',
    '*.gif',
    '*.mp4',
    '*.zip',
    '*.pdf',
    '.git/',
    ...audit.files
      .filter((f) => f.bytes > 25000 && !/^(?:src|lib|app|packages)\//i.test(f.path))
      .map((f) => f.path),
    '',
  ].join('\n');

  const proMcpConfig = isPro
    ? JSON.stringify(
        {
          mcpServers: {
            contextguard: {
              command: 'npx',
              args: ['-y', 'github:oneandroid-max/contextguard-mcp', '--mcp'],
              env: {
                CONTEXTGUARD_BOOT_BUDGET_BYTES: '4800',
              },
            },
          },
        },
        null,
        2
      )
    : null;

  const proCiWorkflow = isPro
    ? [
        'name: ContextGuard Token Budget Gate',
        'on: [pull_request]',
        'jobs:',
        '  token-budget:',
        '    runs-on: ubuntu-latest',
        '    steps:',
        '      - uses: actions/checkout@v4',
        '      - uses: actions/setup-node@v4',
        '        with:',
        "          node-version: '22'",
        '      - name: Enforce Boot Context <= 6,000 Tokens',
        '        run: npx --yes github:oneandroid-max/contextguard-mcp audit . --max-boot-tokens 6000',
        '',
      ].join('\n')
    : null;

  return {
    audit,
    startMd,
    startMdTokens: estimateTokens(startMd),
    claudeIgnore,
    proMcpConfig,
    proCiWorkflow,
  };
}

/**
 * Strips HTML boilerplate, navigation, scripts, styles, SVGs, and duplicate log lines from web docs / PR pages,
 * packing high-signal headings, code blocks, and tables into a strict token budget.
 */
export function compressWebDocument(rawInput, { budgetTokens = 2500, isPro = false, sourceUrl = '', title = '' } = {}) {
  const effectiveCap = isPro ? Math.max(500, Number(budgetTokens) || 8000) : Math.min(FREE_CLIP_TOKEN_CAP, Math.max(400, Number(budgetTokens) || 2500));
  const raw = String(rawInput || '');
  const beforeTokens = estimateTokens(raw);

  // Strip scripts, styles, SVGs, nav, footer, noscript, and HTML comments
  let cleaned = raw
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(?:script|style|svg|noscript|iframe|nav|footer|aside)\b[^>]*>[\s\S]*?<\/(?:script|style|svg|noscript|iframe|nav|footer|aside)>/gi, '\n');

  // Preserve fenced/pre code blocks cleanly
  cleaned = cleaned
    .replace(/<pre\b[^>]*>\s*<code\b[^>]*>([\s\S]*?)<\/code>\s*<\/pre>/gi, (_m, code) => `\n\`\`\`\n${decodeEntities(stripTags(code)).trim()}\n\`\`\`\n`)
    .replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_m, code) => `\n\`\`\`\n${decodeEntities(stripTags(code)).trim()}\n\`\`\`\n`)
    .replace(/<h([1-4])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, lvl, txt) => `\n${'#'.repeat(Number(lvl))} ${decodeEntities(stripTags(txt)).trim()}\n`)
    .replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_m, txt) => `\n- ${decodeEntities(stripTags(txt)).trim()}`)
    .replace(/<\/(?:p|div|section|article|tr|table|blockquote)>/gi, '\n')
    .replace(/<td\b[^>]*>([\s\S]*?)<\/td>/gi, (_m, txt) => ` | ${decodeEntities(stripTags(txt)).trim()} `)
    .replace(/<th\b[^>]*>([\s\S]*?)<\/th>/gi, (_m, txt) => ` | **${decodeEntities(stripTags(txt)).trim()}** `);

  cleaned = decodeEntities(stripTags(cleaned));

  // Deduplicate consecutive or repeated stack-trace / boilerplate lines
  const seenLines = new Map();
  const keptLines = [];
  for (const rawLine of cleaned.split(/\r?\n/)) {
    const line = rawLine.replace(/[ \t]+/g, ' ').trim();
    if (!line) {
      if (keptLines.length > 0 && keptLines[keptLines.length - 1] !== '') keptLines.push('');
      continue;
    }
    if (/^(?:skip to content|cookie|accept all|sign in|sign up|subscribe|privacy policy|terms of service)$/i.test(line)) {
      continue;
    }
    const prevCount = seenLines.get(line) || 0;
    seenLines.set(line, prevCount + 1);
    if (prevCount >= 2 && !/^```/.test(line)) continue;
    keptLines.push(line);
  }

  const headerPrefix = [
    `# ContextGuard Compressed Clip${title ? `: ${title.trim()}` : ''}`,
    sourceUrl ? `Source: ${sourceUrl}` : '',
    '',
  ].filter(Boolean).join('\n');

  let body = keptLines.join('\n').trim();
  const maxChars = Math.max(800, Math.floor(effectiveCap * 3.6) - headerPrefix.length);
  let wasBudgetTrimmed = false;
  if (body.length > maxChars) {
    body = body.slice(0, maxChars).replace(/\n[^\n]*$/, '') + `\n\n[...Trimmed by ContextGuard to ${effectiveCap.toLocaleString()}-token budget...]`;
    wasBudgetTrimmed = true;
  }

  const markdown = `${headerPrefix}\n\n${body}`.trim();
  const afterTokens = estimateTokens(markdown);
  const savedTokens = Math.max(0, beforeTokens - afterTokens);
  const savedPct = beforeTokens > 0 ? Number(((savedTokens / beforeTokens) * 100).toFixed(1)) : 0;

  return {
    ok: true,
    isPro,
    effectiveCap,
    wasBudgetTrimmed,
    beforeTokens,
    afterTokens,
    savedTokens,
    savedPct,
    markdown,
  };
}

function stripTags(s) {
  return String(s || '').replace(/<[^>]+>/g, ' ');
}

function decodeEntities(s) {
  return String(s || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}
