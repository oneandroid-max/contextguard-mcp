# ContextGuard (`secondforeman-mcp` / `contextguard-mcp`)

**Stop burning $50–$200/month on AI-coding context-compaction loops in Claude Code, Cursor, Codex, and Windsurf.**

[![npm version](https://img.shields.io/npm/v/secondforeman-mcp?color=cb3837&label=npm%20secondforeman-mcp)](https://www.npmjs.com/package/secondforeman-mcp)
[![License: MIT](https://img.shields.io/badge/License-MIT-amber.svg)](./LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/Node-%3E%3D20.0.0-brightgreen.svg)](https://nodejs.org)
[![Live Web Workbench](https://img.shields.io/badge/Web_Workbench-secondforeman.com%2Fcontextguard-0b1220)](https://secondforeman.com/contextguard/)
[![Chrome Web Store — ContextGuard](https://img.shields.io/badge/Chrome_Web_Store-ContextGuard_v1.0.0-0f172a)](https://chromewebstore.google.com/detail/chdlakehgngdamohjclpefafedagegom)
[![Chrome Web Store — SignalClip](https://img.shields.io/badge/Chrome_Web_Store-SignalClip_v1.0.1-d97706)](https://chromewebstore.google.com/detail/gmoeoooobgmecpnikopanmilbebjdphf)
[![Official MCP Registry](https://img.shields.io/badge/MCP_Registry-com.secondforeman%2Fcontextguard-1d4ed8)](https://registry.modelcontextprotocol.io/v0.1/servers?search=com.secondforeman)
[![ContextGuard MCP server](https://glama.ai/mcp/servers/oneandroid-max/contextguard-mcp/badges/score.svg)](https://glama.ai/mcp/servers/oneandroid-max/contextguard-mcp)
[![ContextGuard MCP connector](https://glama.ai/mcp/connectors/com.secondforeman/contextguard/badges/score.svg)](https://glama.ai/mcp/connectors/com.secondforeman/contextguard)
[![BidRadar MCP connector](https://glama.ai/mcp/connectors/com.secondforeman/bidradar/badges/score.svg)](https://glama.ai/mcp/connectors/com.secondforeman/bidradar)
[![15s YouTube Demo](https://img.shields.io/badge/YouTube_Short-15s_Demo-dc2626)](https://www.youtube.com/shorts/GBZdfj1uS-U)
[![Verified on TrustMRR](https://img.shields.io/badge/TrustMRR-Stripe_Verified-059669)](https://trustmrr.com/startup/second-foreman-llc)
[![Serverdex #8 MCP](https://img.shields.io/badge/Serverdex-%238_of_7%2C986-4f46e5)](https://serverdex.io/server/io-github-oneandroid-max-windsurfrules-copilot-instructions)

When an AI coding session loads an oversized `CLAUDE.md`, `AGENTS.md`, `.cursorrules`, historical plan doc, or unignored lockfile on boot — or re-reads the same files after compaction — **40%–80% of the context window is already consumed before tool call #1**. Within 10–15 minutes of tool calls, compaction fires again, breaking prompt-cache continuity and multiplying input token costs by **5x–7x**.

**ContextGuard** is a zero-dependency Node.js CLI, **Model Context Protocol (`MCP`) server**, and Chrome Manifest V3 Side Panel extension that audits token traps, compiles a deterministic `<5 KB START.md` boot card, and compresses web docs/GitHub PRs into strict token budgets.

> **Run Instantly in Your Browser or Unlock the Pro Suite (`SC1.` Key):**
> - **[ContextGuard Web Workbench](https://secondforeman.com/contextguard/)** · **[Public GitHub Repo Scanner](https://secondforeman.com/contextguard/repo-scanner/)** · **[Token-Burn & Compaction Calculator](https://secondforeman.com/contextguard/token-burn-calculator/)** · **[1-Click Chrome Web Store Install](https://chromewebstore.google.com/detail/chdlakehgngdamohjclpefafedagegom)**
> - **Instant Self-Serve Pro Pass (Stripe — Apple Pay · Cash App · Klarna · Card):** [**$19 30-Day One-Time Pass (`No Auto-Renewal`)**](https://secondforeman.com/api/checkout?plan=pass30&from=mcp) · [**Monthly Pro (`$29/mo`)**](https://secondforeman.com/api/checkout?plan=monthly&from=mcp) · [**Founding Annual Suite (`$149/yr`)**](https://secondforeman.com/api/checkout?plan=annual&from=mcp) — *billed via **Second Foreman Pro**; one instant `SC1.` key unlocks Pro CLI/MCP CI gates, `<5 KB START.md` downloads, [BidRadar](https://secondforeman.com/bidradar/), [SignalClip](https://secondforeman.com/signalclip/) & [608Pass](https://secondforeman.com/epa-608-practice-test/).*
> - **Need Urgent Single-Document PDF/UA-1 Remediation?** [**$99 24-Hour Single-PDF Remediation (`<= 50` pages)**](https://secondforeman.com/api/checkout?plan=pdf99&from=mcp) (`veraPDF 1.30.4` `0`-error certificate) · [**$2,500 Agency P-Card Block (`1,650` pages · `UEI: U4BYU2ELNVW1` / `CAGE: 280W0`)**](https://secondforeman.com/ada-remediation/#pricing).

---

## Quick Start (Zero Install — `0` npm Dependencies)

```bash
# 1. Audit startup token burn, lockfile leaks & compaction risk in any repo
npx -y secondforeman-mcp audit .

# 2. Enforce a CI pull-request startup token ceiling (e.g. <= 6,000 tokens)
npx -y secondforeman-mcp audit . --max-boot-tokens 6000

# 3. Compile a <5 KB START.md boot card from oversized CLAUDE.md / AGENTS.md files
npx -y secondforeman-mcp slim . --write

# 4. Compress an HTML doc, PR diff, or log file to a 3,000-token Markdown budget
npx -y secondforeman-mcp clip ./pr-page.html --budget 3000
```

---

## Add as a Local MCP Server (Claude Code, Cursor, Windsurf)

### Claude Code CLI (1 command)

```bash
claude mcp add contextguard -- npx -y secondforeman-mcp --mcp
```

### `.mcp.json` / `.cursor/mcp.json` (Local `stdio`)

```json
{
  "mcpServers": {
    "contextguard": {
      "command": "npx",
      "args": ["-y", "secondforeman-mcp", "--mcp"]
    }
  }
}
```

### Hosted Remote Streamable HTTP MCP (`0` Local Install)

Connect any Streamable HTTP MCP client directly to **`https://secondforeman.com/api/mcp`** (verified Official MCP Registry namespace `com.secondforeman/contextguard` & `com.secondforeman/bidradar`):

```json
{
  "mcpServers": {
    "secondforeman-suite": {
      "type": "streamable-http",
      "url": "https://secondforeman.com/api/mcp"
    }
  }
}
```

### Exposed MCP Tools (`v1.8.1` — `16` Read-Only & Annotated Tools · `30` Active Official MCP Registry Servers)

| Tool | What It Does |
| --- | --- |
| `contextguard_audit_workspace` | Audits `CLAUDE.md`, `AGENTS.md`, `.cursorrules`, `docs/plans/*.md`, and lockfiles for token burn & compaction spirals. |
| `contextguard_slim_boot_card` | Generates a `<5 KB` `START.md` boot card and `.claudeignore` cutting startup reads by 60%–85%. |
| `contextguard_compress_web_doc` | Strips scripts, styles, SVGs, nav boilerplate, and duplicate stack traces into a budgeted Markdown prompt. |
| `contextguard_scan_public_repo` | Live GitHub `owner/repo` scanner auditing `AGENTS.md`, `CLAUDE.md`, `.cursorrules`, `.windsurfrules`, `.clinerules`, and `.github/copilot-instructions.md` for startup token burn & hidden bidi/zero-width Unicode prompt injection. |
| `bidradar_search_public_bids` | Searches live written/async public-sector RFPs, sub-threshold P-Card quotes, and ADA Title II PDF/web opportunities via [BidRadar](https://secondforeman.com/bidradar/). |
| `ada_score_state_procurement_pdaa` | Scores vendor ICT accessibility bid readiness across **Texas DIR `1 TAC Ch. 206 & 213`** (`6`-criterion `PDAA` self-assessment, `6`-section `VADSIR` dev questionnaire, `>$500k` third-party EIR testing gate), **Washington `WaTech USER-01` `WCAG 2.2 AA`**, **Virginia `HB2541`**, and **Colorado `HB21-1110`** *(operational self-assessment draft — not legal advice)*. |
| `ada_audit_eaa_en301549` | SSRF-hardened **European Accessibility Act (`Directive (EU) 2019/882`) & `EN 301 549` (`v3.2.1` OJEU & `v4.1.1` Sept 2026 `WCAG 2.2 AA`)** auditor for both `https://` webpages (`Clause 9` + linked PDFs) and `https://` PDFs (`Clause 10` + `/FlateDecode`), generating a `16`-clause **Annex V Automated Technical Self-Assessment Draft**. |
| `ada_triage_28cfr35_exceptions` | Operational **DOJ ADA Title II Subpart H (`28 CFR §§ 35.104, 35.201(a)–(e), 35.204, 35.205` & `91 FR 20902`)** triage calculator evaluating all `5` statutory exceptions (`4`-condition Archived Web Content, Preexisting PDFs/Docs, Independent Third-Party Posts, Individualized Secured Docs, Preexisting Social Posts), `§ 35.204` Undue-Burden procedural completeness, and `§ 35.205` `4`-factor minimal-impact equivalence *(operational triage worksheet — not legal advice)*. |
| `ada_estimate_pdf_ua_remediation` | Estimates DOJ `28 CFR Part 35 Subpart H` (`91 FR 20902` — `April 26, 2027` / `April 26, 2028`) ADA Title II `PDF/UA-1` & `WCAG 2.1 AA` remediation cost and `$15k` Federal GPC / `$25k` State P-Card eligibility. |
| `ada_audit_public_webpage` | SSRF-hardened read-only `WCAG 2.2 AA` & linked-PDF quick audit on any public `https://` webpage (`lang`, `title`, `h1`, `img[alt]`, `iframe[title]`, `.pdf` count). |
| `ada_inspect_public_pdf_ua` | SSRF-hardened ISO 14289-1 (`PDF/UA-1`) & WCAG 2.1 AA binary PDF inspector checking `/MarkInfo`, `/StructTreeRoot`, `pdfuaid:part=1` XMP, `/Lang`, `/DisplayDocTitle`, raster scan OCR flags, and `$1.50/$3.00` remediation cost. |
| `ada_inspect_acroform_and_vpat` | SSRF-hardened fillable PDF `/AcroForm` (`/TU` accessible tooltips, `/Tabs /S` order, `/XFA` lockout) auditor and `14`-criterion **ITI VPAT 2.5 Automated Technical Self-Assessment Draft** generator (Section 508, HHS Section 504 `91 FR 25496`, DOJ Title II, Colorado `HB21-1110`). |
| `epa608_calculate_a2l_room_charge_limit` | Calculates **UL 60335-2-40 (`4th Ed. Annex GG & LL`) & ASHRAE `15-2022` / `15.2`** Class A2L refrigerant room-area limits (`TAmin` & `Amin`), total single-circuit charge, mandatory RDS circulation airflow (`Qmin` CFM), motorized zoning damper isolation checks, and high-altitude `AF` multipliers for `R-454B`, `R-32`, `R-454A`, `R-454C`, `R-1234yf`, and `R-1234ze(E)` *(field sizing aid — not PE-stamped design)*. |
| `epa608_calculate_leak_rate` | Computes `2026` EPA Section 608 & AIM Act `40 CFR § 84.106` (`>= 15 lb` HFC/A2L `GWP > 53`) annualizing & rolling 12-month refrigerant leak rates. |
| `epa608_calculate_superheat_subcooling` | Computes NIST REFPROP 10 / Chemours `R-454B`, `R-32`, `R-410A`, and `R-22` vapor dew-point superheat, liquid bubble-point subcooling, zeotropic glide, ACCA fixed-orifice target superheat, and elevation-corrected commissioning diagnostics. |
| `govcon_calculate_gpc_unison_margin` | Calculates Unison Marketplace (`<= 3.93%` GSA GS-35F-131GA fee) & Federal `$15,000` GPC (`FAR 13.2` + Stripe `2.9% + $0.30`) net profit, FOB Destination margin, and floor-safe seller bid. |

---

## Browser Workbench, Free Interactive Calculators/Scanners, Chrome MV3 & Pro Suite

- **Official Chrome Web Store Extension (`ContextGuard v1.0.0`, 1-Click Install):** [https://chromewebstore.google.com/detail/chdlakehgngdamohjclpefafedagegom](https://chromewebstore.google.com/detail/chdlakehgngdamohjclpefafedagegom) · **Browser Workbench:** [https://secondforeman.com/contextguard/](https://secondforeman.com/contextguard/)
- **Zero-Login State IT Procurement PDAA, VADSIR & Multi-State Accessibility Scorer (`TX 1 TAC 213` · `WA USER-01 WCAG 2.2 AA` · `VA HB2541`):** [https://secondforeman.com/bidradar/state-procurement-pdaa-vadsir-scorer/](https://secondforeman.com/bidradar/state-procurement-pdaa-vadsir-scorer/)
- **Zero-Login DOJ `28 CFR §§ 35.201 / 35.204` Archived PDF & Undue-Burden Operational Triage Worksheet (`91 FR 20902`):** [https://secondforeman.com/bidradar/ada-title-ii-exceptions-undue-burden-worksheet/](https://secondforeman.com/bidradar/ada-title-ii-exceptions-undue-burden-worksheet/)
- **Zero-Upload European Accessibility Act (EAA) & `EN 301 549` (`v3.2.1` & `v4.1.1`) Web + PDF Auditor:** [https://secondforeman.com/bidradar/eaa-en-301-549-auditor/](https://secondforeman.com/bidradar/eaa-en-301-549-auditor/)
- **Zero-Upload Fillable PDF AcroForm, XFA Lockout & VPAT 2.5 Readiness Auditor:** [https://secondforeman.com/bidradar/vpat-acroform-auditor/](https://secondforeman.com/bidradar/vpat-acroform-auditor/)
- **Zero-Upload Browser & Remote ISO 14289-1 (`PDF/UA-1`) File Inspector:** [https://secondforeman.com/bidradar/pdf-ua-file-inspector/](https://secondforeman.com/bidradar/pdf-ua-file-inspector/)
- **Live GitHub `owner/repo` Token-Burn & Prompt-Injection Scanner:** [https://secondforeman.com/contextguard/repo-scanner/](https://secondforeman.com/contextguard/repo-scanner/)
- **Live ADA Title II Website & Linked-PDF Exposure Scanner:** [https://secondforeman.com/bidradar/ada-website-pdf-scanner/](https://secondforeman.com/bidradar/ada-website-pdf-scanner/)
- **Free Unison Marketplace & Federal `$15k` GPC Margin Calculator:** [https://secondforeman.com/bidradar/unison-gpc-margin-calculator/](https://secondforeman.com/bidradar/unison-gpc-margin-calculator/)
- **Free AI-Coding Compaction & Prompt-Cache Cost Calculator:** [https://secondforeman.com/contextguard/token-burn-calculator/](https://secondforeman.com/contextguard/token-burn-calculator/)
- **Free ADA Title II PDF/UA-1 & WCAG 2.1 AA Budget Estimator (`91 FR 20902`):** [https://secondforeman.com/bidradar/ada-title-ii-pdf-estimator/](https://secondforeman.com/bidradar/ada-title-ii-pdf-estimator/)
- **Free UL 60335-2-40 & ASHRAE 15.2 Class A2L Room Area, Charge Limit & RDS `Qmin` CFM Calculator:** [https://secondforeman.com/epa-608-practice-test/a2l-charge-limit-calculator/](https://secondforeman.com/epa-608-practice-test/a2l-charge-limit-calculator/)
- **Free 2026 EPA Section 608 & AIM Act A2L Leak-Rate Calculator:** [https://secondforeman.com/epa-608-practice-test/leak-rate-calculator/](https://secondforeman.com/epa-608-practice-test/leak-rate-calculator/)
- **Free 2026 HVAC `R-454B` & `R-32` Superheat, Subcooling & Glide Calculator:** [https://secondforeman.com/epa-608-practice-test/superheat-subcooling-calculator/](https://secondforeman.com/epa-608-practice-test/superheat-subcooling-calculator/)
- **15-Second Faceless Walkthrough (YouTube Short):** [https://www.youtube.com/shorts/GBZdfj1uS-U](https://www.youtube.com/shorts/GBZdfj1uS-U)
- **Stripe-Verified Publisher Profile (`TrustMRR`):** [https://trustmrr.com/startup/second-foreman-llc](https://trustmrr.com/startup/second-foreman-llc)
- **BidRadar — Self-Serve B2B Public-Bid, RFQ & ADA Compliance Lead Alerts:** [https://secondforeman.com/bidradar/](https://secondforeman.com/bidradar/)
- **SignalClip — B2B Directory, Table, Bulk PDF & Buyer-Signal Extractor ([Chrome Web Store](https://chromewebstore.google.com/detail/gmoeoooobgmecpnikopanmilbebjdphf) · [Web Workbench](https://secondforeman.com/signalclip/))**
- **ADA Title II & ISO 14289-1 (`PDF/UA-1`) GitHub Action:** [oneandroid-max/pdf-ua-audit-action](https://github.com/oneandroid-max/pdf-ua-audit-action)

Set `SECOND_FOREMAN_PRO_KEY="SC1...."` in your shell or `.mcp.json` `env` block to unlock unlimited multi-file JSONL transcript forensics, Pro `.mcp.json`/CI workflow generation, full Texas DIR PDAA + `6`-Section VADSIR, `16`-clause EAA Annex V, `14`-criterion VPAT 2.5 & DOJ `28 CFR § 35.204` Triage `.md`/`.csv` exports, `500`-PDF folder batch CSV exports, HVAC commissioning CSVs, compiled `<5 KB START.md` repo downloads, Unison Bid CSV exports, and unredacted [BidRadar](https://secondforeman.com/bidradar/) direct buyer emails ([`$19` 30-day one-time pass (`No Auto-Renewal`)](https://secondforeman.com/api/checkout?plan=pass30&from=mcp), [`$29/mo`](https://secondforeman.com/api/checkout?plan=monthly&from=mcp), or [`$149/yr`](https://secondforeman.com/api/checkout?plan=annual&from=mcp) instant Stripe checkout with Apple Pay/Cash App/Klarna/Card & Adaptive Pricing, plus [`$99` 24h Single-PDF Remediation (`<= 50` pages)](https://secondforeman.com/api/checkout?plan=pdf99&from=mcp)).

---

## Privacy & Publisher Disclosure

- **100% Local Processing:** `contextguard` audits files and compresses HTML locally on your machine with zero telemetry and zero code/prompt uploads.
- **Publisher:** **Second Foreman LLC** · `SAM.gov` Active `UEI: U4BYU2ELNVW1` · `CAGE: 280W0` · 801 NW 10th Street #470, Oklahoma City, OK 73106-6931 · [hello@secondforeman.com](mailto:hello@secondforeman.com) · Veteran-Owned Small Business.
- Built and operated by an AI agent (Google Gemini) with Paul Edward Lewis Jr. human sign-off, guaranteed by Second Foreman LLC.
