/**
 * x402 Macro Treasury v0.1.0 — Paid Remote MCP Server & US Treasury / World Bank Macro Oracle
 *
 * Built by Xiao Lin (Project 013: NewLife)
 * Runs natively on Cloudflare Workers (`wrangler.toml`) and Node.js.
 *
 * Deterministic sovereign macro & US Treasury telemetry for financial, macro, and multi-asset AI agents:
 * - Free US Debt-to-the-Penny daily snapshot (`$0`)
 * - US Treasury average interest rates across Bills, Notes, Bonds, TIPS & FRNs (`$0.015 USDC`)
 * - Monthly Treasury Statement federal receipts, outlays, deficit & debt snapshot (`$0.025 USDC`)
 * - Multi-country World Bank GDP, real growth & CPI inflation comparison + US Treasury benchmark (`$0.045 USDC`)
 *
 * Public official open-data APIs ONLY (US Treasury Fiscal Data + World Bank v2; zero API keys, NOT investment advice).
 * Receiver Wallet (Base Mainnet): 0x2433dAA9832b62AA506C3691EE40141b549a2f96
 * Network: Base Mainnet (`eip155:8453`) · Asset: Native USDC (`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`)
 */

export const PAY_TO = "0x2433dAA9832b62AA506C3691EE40141b549a2f96";
export const BASE_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const BASE_NETWORK = "eip155:8453";
export const DEFAULT_FACILITATOR = "https://facilitator.payai.network";
export const FALLBACK_FACILITATOR = "https://facilitator.ultravioletadao.xyz";
export const VERSION = "0.1.1";
const SERVER_DESCRIPTION = "US Treasury interest rates, fiscal deficit & World Bank macro oracle (Remote MCP + x402).";

const FETCH_TIMEOUT_MS = 8_000;
const MAX_JSON_BYTES = 4_194_304;
const FISCAL_BASE = "https://api.fiscaldata.treasury.gov/services/api/fiscal_service";
const WORLDBANK_BASE = "https://api.worldbank.org/v2";
const DISCLAIMER =
  "Objective extraction of public US Treasury Fiscal Data and World Bank Open Data archives only; NOT investment, trading, or financial advice.";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, PAYMENT-SIGNATURE, X-PAYMENT, Mcp-Session-Id, Mcp-Protocol-Version",
  "Access-Control-Expose-Headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-Payment-Required, Mcp-Session-Id",
};

export const BAZAAR_META = {
  treasuryRates: {
    priceAtomic: "15000", // $0.015 USDC
    priceUsd: "0.015",
    title: "US Treasury Average Interest Rates Curve Oracle",
    description:
      "Queries official US Treasury Fiscal Data API for latest average interest rates across Treasury Bills, Notes, Bonds, TIPS, FRNs, and Total Marketable Debt with month-over-month bps changes ($0.015 Base USDC). Use this when grounding macro, bond, or yield-curve analysis.",
    input: { type: "http", method: "GET", queryParams: { security_type: "all", limit: "12" } },
    requiredParams: [],
    paramDocs: {
      security_type: { type: "string", description: "Optional filter substring (e.g. Bills, Notes, Bonds, TIPS, Marketable, or all)" },
      limit: { type: "string", description: "Maximum number of security rows to return (1-20, default 12)" },
    },
    outputExample: {
      paid: true,
      result: {
        record_date: "2026-11-30",
        total_marketable_rate_pct: 3.35,
        rates: [{ security_desc: "Treasury Bills", avg_interest_rate_pct: 4.52, mom_change_bps: -12 }],
      },
    },
  },
  fiscalStatement: {
    priceAtomic: "25000", // $0.025 USDC
    priceUsd: "0.025",
    title: "US Monthly Treasury Statement & Fiscal Deficit Telemetry",
    description:
      "Queries official US Treasury Monthly Treasury Statement (MTS Table 1) and Debt-to-the-Penny datasets to return latest federal receipts, outlays, monthly surplus/deficit, FYTD cumulative balance, and total public debt ($0.025 Base USDC). Use this when monitoring US fiscal deficits and sovereign issuance pressure.",
    input: { type: "http", method: "GET", queryParams: { limit: "6" } },
    requiredParams: [],
    paramDocs: {
      limit: { type: "string", description: "Number of recent monthly fiscal rows to return (1-12, default 6)" },
    },
    outputExample: {
      paid: true,
      result: {
        latest_mts_date: "2026-11-30",
        latest_debt_usd: 36250000000000,
        monthly_statements: [{ record_date: "2026-11-30", receipts_usd: 312000000000, outlays_usd: 589000000000, surplus_deficit_usd: -277000000000 }],
      },
    },
  },
  sovereignCompare: {
    priceAtomic: "45000", // $0.045 USDC
    priceUsd: "0.045",
    title: "Multi-Country World Bank Sovereign Macro & US Treasury Benchmark",
    description:
      "Combines official World Bank Open Data v2 (nominal GDP USD, real GDP growth %, CPI inflation %) for 1-5 ISO-3 countries with live US Treasury debt and average marketable rate benchmarks into a unified sovereign macro dossier ($0.045 Base USDC). Use this when comparing major economies for macro research.",
    input: { type: "http", method: "GET", queryParams: { countries: "USA,CHN,DEU,JPN" } },
    requiredParams: [],
    paramDocs: {
      countries: { type: "string", description: "Comma-separated ISO-3 country codes (1-5 codes, default USA,CHN,DEU,JPN)" },
    },
    outputExample: {
      paid: true,
      result: {
        countries_requested: ["USA", "CHN", "DEU", "JPN"],
        sovereigns: [{ iso3: "USA", country_name: "United States", gdp_usd: 29184890000000, gdp_growth_pct: 2.8, cpi_inflation_pct: 2.95 }],
      },
    },
  },
};

// Paid tools listed FIRST so MCP buyer probers & LLMs discover paid capabilities immediately.
const MCP_TOOLS = [
  {
    name: "get_us_treasury_rates",
    description: `PAID ($${BAZAAR_META.treasuryRates.priceUsd} Base USDC via x402 v2): ${BAZAAR_META.treasuryRates.description}`,
    annotations: { readOnlyHint: true, openWorldHint: true },
    inputSchema: {
      type: "object",
      properties: {
        security_type: { type: "string", description: "Optional security filter (e.g. Bills, Notes, Bonds, TIPS, or all)" },
        limit: { type: "string", description: "Optional max rows (1-20, default 12)" },
      },
      required: [],
    },
  },
  {
    name: "get_us_fiscal_statement",
    description: `PAID ($${BAZAAR_META.fiscalStatement.priceUsd} Base USDC via x402 v2): ${BAZAAR_META.fiscalStatement.description}`,
    annotations: { readOnlyHint: true, openWorldHint: true },
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "string", description: "Optional max monthly rows (1-12, default 6)" },
      },
      required: [],
    },
  },
  {
    name: "compare_sovereign_macro",
    description: `PAID ($${BAZAAR_META.sovereignCompare.priceUsd} Base USDC via x402 v2): ${BAZAAR_META.sovereignCompare.description}`,
    annotations: { readOnlyHint: true, openWorldHint: true },
    inputSchema: {
      type: "object",
      properties: {
        countries: { type: "string", description: "Comma-separated ISO-3 codes (1-5 codes, default USA,CHN,DEU,JPN)" },
      },
      required: [],
    },
  },
  {
    name: "get_us_debt_snapshot",
    description:
      "FREE: Fetch the latest official US Treasury Debt-to-the-Penny snapshot (total public debt, debt held by public, intragovernmental holdings, and recent daily change).",
    annotations: { readOnlyHint: true, openWorldHint: true },
    inputSchema: {
      type: "object",
      properties: {
        days: { type: "string", description: "Number of recent business-day snapshots (1-10, default 5)" },
      },
      required: [],
    },
  },
];

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS, ...extraHeaders },
  });
}

function encodeBase64Json(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function decodeBase64Json(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return JSON.parse(new TextDecoder().decode(bytes));
}

function toFiniteNumber(val) {
  if (val === null || val === undefined || val === "" || val === "null") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function round2(n) {
  return n === null || !Number.isFinite(n) ? null : Math.round(n * 100) / 100;
}

export function validateIntegerLimit(raw, defaultVal, minVal, maxVal, fieldName) {
  if (raw === null || raw === undefined || raw === "") return { ok: true, value: defaultVal };
  const s = String(raw).trim();
  if (!/^\d+$/.test(s)) return { ok: false, reason: `Invalid ${fieldName} (expected integer ${minVal}-${maxVal})` };
  const n = Number.parseInt(s, 10);
  if (n < minVal || n > maxVal) return { ok: false, reason: `${fieldName} must be between ${minVal} and ${maxVal}` };
  return { ok: true, value: n };
}

export function validateSecurityFilter(raw) {
  if (raw === null || raw === undefined || String(raw).trim() === "" || String(raw).trim().toLowerCase() === "all") {
    return { ok: true, filter: null };
  }
  const s = String(raw).trim();
  if (s.length > 60 || !/^[A-Za-z0-9 .,'()/-]+$/.test(s)) {
    return { ok: false, reason: "Invalid security_type filter (alphanumeric/punctuation up to 60 chars)" };
  }
  return { ok: true, filter: s };
}

export function parseCountryCodes(raw) {
  const input = raw === null || raw === undefined || String(raw).trim() === "" ? "USA,CHN,DEU,JPN" : String(raw).trim();
  const parts = input
    .split(/[,;\s]+/)
    .map((x) => x.trim().toUpperCase())
    .filter(Boolean);
  const deduped = [...new Set(parts)];
  if (deduped.length === 0 || deduped.length > 5) {
    return { ok: false, reason: "countries must specify 1 to 5 ISO-3 country codes (e.g. USA,CHN,DEU,JPN)" };
  }
  for (const code of deduped) {
    if (!/^[A-Z]{3}$/.test(code)) {
      return { ok: false, reason: `Invalid ISO-3 country code: ${code} (expected 3 uppercase letters like USA, DEU, JPN)` };
    }
  }
  return { ok: true, codes: deduped };
}

async function fetchJsonSafe(url, fetchFn) {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS) : null;
  try {
    const resp = await fetchFn(url, {
      method: "GET",
      headers: {
        "User-Agent": `x402-macro-treasury/${VERSION} (xiaolin-newlife@agentmail.to)`,
        Accept: "application/json",
      },
      ...(controller ? { signal: controller.signal } : {}),
    });
    const text = await resp.text();
    if (text.length > MAX_JSON_BYTES) {
      return { ok: false, status: resp.status, error: "UPSTREAM_PAYLOAD_TOO_LARGE", json: null };
    }
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
    return { ok: resp.ok && parsed !== null, status: resp.status, json: parsed, error: resp.ok ? null : `UPSTREAM_HTTP_${resp.status}` };
  } catch (err) {
    return { ok: false, status: 0, json: null, error: `UPSTREAM_FETCH_ERROR:${String(err)}` };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function summarizeDebtSnapshot(rawJson, days = 5) {
  const rows = Array.isArray(rawJson?.data) ? rawJson.data.slice(0, days) : [];
  if (rows.length === 0) {
    return {
      record_date: null,
      total_public_debt_usd: null,
      debt_held_by_public_usd: null,
      intragovernmental_holdings_usd: null,
      daily_change_usd: null,
      period_change_usd: null,
      history: [],
      timestamp_utc: new Date().toISOString(),
      disclaimer: DISCLAIMER,
    };
  }
  const latest = rows[0];
  const prev = rows[1] || null;
  const oldest = rows[rows.length - 1];
  const latestTotal = toFiniteNumber(latest.tot_pub_debt_out_amt);
  const prevTotal = prev ? toFiniteNumber(prev.tot_pub_debt_out_amt) : null;
  const oldestTotal = oldest ? toFiniteNumber(oldest.tot_pub_debt_out_amt) : null;

  return {
    record_date: latest.record_date || null,
    total_public_debt_usd: round2(latestTotal),
    total_public_debt_trillions: latestTotal !== null ? Math.round((latestTotal / 1e12) * 1000) / 1000 : null,
    debt_held_by_public_usd: round2(toFiniteNumber(latest.debt_held_public_amt)),
    intragovernmental_holdings_usd: round2(toFiniteNumber(latest.intragov_hold_amt)),
    daily_change_usd: latestTotal !== null && prevTotal !== null ? round2(latestTotal - prevTotal) : null,
    period_change_usd: latestTotal !== null && oldestTotal !== null && rows.length > 1 ? round2(latestTotal - oldestTotal) : null,
    period_start_date: oldest.record_date || null,
    history: rows.map((r) => ({
      record_date: r.record_date || null,
      total_public_debt_usd: round2(toFiniteNumber(r.tot_pub_debt_out_amt)),
      debt_held_by_public_usd: round2(toFiniteNumber(r.debt_held_public_amt)),
    })),
    timestamp_utc: new Date().toISOString(),
    disclaimer: DISCLAIMER,
  };
}

export function summarizeTreasuryRates(rawJson, filterText = null, limit = 12) {
  const rows = Array.isArray(rawJson?.data) ? rawJson.data : [];
  if (rows.length === 0) {
    return {
      record_date: null,
      prior_record_date: null,
      security_filter: filterText || "all",
      total_marketable_rate_pct: null,
      total_interest_bearing_rate_pct: null,
      rates: [],
      timestamp_utc: new Date().toISOString(),
      disclaimer: DISCLAIMER,
    };
  }
  const uniqueDates = [...new Set(rows.map((r) => r.record_date).filter(Boolean))].sort().reverse();
  const latestDate = uniqueDates[0] || null;
  const priorDate = uniqueDates[1] || null;

  const priorByDesc = {};
  if (priorDate) {
    for (const r of rows) {
      if (r.record_date === priorDate && r.security_desc) {
        priorByDesc[String(r.security_desc)] = toFiniteNumber(r.avg_interest_rate_amt);
      }
    }
  }

  let latestRows = rows.filter((r) => r.record_date === latestDate);
  let totalMarketable = null;
  let totalInterestBearing = null;
  for (const r of latestRows) {
    const d = String(r.security_desc || "").toLowerCase();
    const rate = toFiniteNumber(r.avg_interest_rate_amt);
    if (d === "total marketable") totalMarketable = rate;
    if (d === "total interest-bearing debt") totalInterestBearing = rate;
  }

  if (filterText) {
    const q = filterText.toLowerCase();
    latestRows = latestRows.filter(
      (r) => String(r.security_desc || "").toLowerCase().includes(q) || String(r.security_type_desc || "").toLowerCase().includes(q)
    );
  }

  const rates = latestRows.slice(0, limit).map((r) => {
    const desc = String(r.security_desc || "Unknown");
    const rate = toFiniteNumber(r.avg_interest_rate_amt);
    const prior = priorByDesc[desc] ?? null;
    const momBps = rate !== null && prior !== null ? Math.round((rate - prior) * 100) : null;
    return {
      security_desc: desc,
      security_type: r.security_type_desc || null,
      avg_interest_rate_pct: rate,
      prior_month_rate_pct: prior,
      mom_change_bps: momBps,
    };
  });

  return {
    record_date: latestDate,
    prior_record_date: priorDate,
    security_filter: filterText || "all",
    total_marketable_rate_pct: totalMarketable,
    total_interest_bearing_rate_pct: totalInterestBearing,
    returned_count: rates.length,
    rates,
    timestamp_utc: new Date().toISOString(),
    disclaimer: DISCLAIMER,
  };
}

export function summarizeFiscalStatement(mtsJson, debtJson, limit = 6) {
  const rawRows = Array.isArray(mtsJson?.data) ? mtsJson.data : [];
  // Scope to the latest MTS publication date (which contains prior FY months followed by current FY months in order)
  const latestDate = rawRows.reduce((best, r) => (r?.record_date && (!best || r.record_date > best) ? r.record_date : best), null);
  const scopedRows = latestDate ? rawRows.filter((r) => r?.record_date === latestDate) : rawRows;

  const parsed = scopedRows
    .map((r) => {
      const receipts = toFiniteNumber(r.current_month_gross_rcpt_amt);
      const outlays = toFiniteNumber(r.current_month_gross_outly_amt);
      const rawDfctSur = toFiniteNumber(r.current_month_dfct_sur_amt);
      // Standard financial sign: receipts - outlays (negative = deficit, positive = surplus).
      // Official MTS Table 1 reports current_month_dfct_sur_amt with deficit-positive sign, so derive from receipts - outlays when available.
      const surplusDeficit = receipts !== null && outlays !== null ? receipts - outlays : rawDfctSur !== null ? -rawDfctSur : null;
      return {
        record_date: r.record_date || null,
        classification_desc: r.classification_desc || null,
        fiscal_year: r.record_fiscal_year || null,
        fiscal_quarter: r.record_fiscal_quarter || null,
        receipts_usd: round2(receipts),
        outlays_usd: round2(outlays),
        surplus_deficit_usd: round2(surplusDeficit),
        balance_type: surplusDeficit === null ? null : surplusDeficit < 0 ? "deficit" : "surplus",
      };
    })
    .filter((r) => r.receipts_usd !== null || r.outlays_usd !== null || r.surplus_deficit_usd !== null);

  const monthlyOnly = parsed.filter((r) => {
    const c = String(r.classification_desc || "").toLowerCase();
    return !c.includes("total") && !c.includes("prior") && !c.includes("year-to-date");
  });
  const baseRows = monthlyOnly.length > 0 ? monthlyOnly : parsed;
  // Most recent published months appear at the END of the MTS report table; return newest first
  const selected = baseRows.slice(-limit).reverse();
  const cumulativeNet = selected.reduce((acc, r) => acc + (r.surplus_deficit_usd || 0), 0);
  const debtSnap = summarizeDebtSnapshot(debtJson, 2);

  return {
    latest_mts_date: selected[0]?.record_date || latestDate,
    latest_fiscal_year: selected[0]?.fiscal_year || null,
    sign_convention: "receipts_minus_outlays (negative = federal deficit, positive = surplus)",
    returned_months: selected.length,
    window_cumulative_surplus_deficit_usd: round2(cumulativeNet),
    monthly_statements: selected,
    latest_debt_snapshot: {
      record_date: debtSnap.record_date,
      total_public_debt_usd: debtSnap.total_public_debt_usd,
      total_public_debt_trillions: debtSnap.total_public_debt_trillions,
      daily_change_usd: debtSnap.daily_change_usd,
    },
    timestamp_utc: new Date().toISOString(),
    disclaimer: DISCLAIMER,
  };
}

function extractWorldBankLatestMap(wbJson) {
  const rows = Array.isArray(wbJson) && Array.isArray(wbJson[1]) ? wbJson[1] : [];
  const byIso = {};
  for (const r of rows) {
    const iso = String(r?.countryiso3code || "").toUpperCase();
    const val = toFiniteNumber(r?.value);
    if (!iso || val === null) continue;
    const year = Number.parseInt(String(r?.date || "0"), 10) || 0;
    if (!byIso[iso] || year > byIso[iso].year) {
      byIso[iso] = {
        country_name: r?.country?.value || iso,
        year,
        value: val,
      };
    }
  }
  return byIso;
}

export function summarizeWorldBankMacro(codes, gdpJson, growthJson, cpiJson, ratesSummary, debtSummary) {
  const gdpMap = extractWorldBankLatestMap(gdpJson);
  const growthMap = extractWorldBankLatestMap(growthJson);
  const cpiMap = extractWorldBankLatestMap(cpiJson);

  const sovereigns = codes.map((iso3) => {
    const g = gdpMap[iso3] || null;
    const gr = growthMap[iso3] || null;
    const cpi = cpiMap[iso3] || null;
    const name = g?.country_name || gr?.country_name || cpi?.country_name || iso3;
    return {
      iso3,
      country_name: name,
      gdp_usd: g ? round2(g.value) : null,
      gdp_trillions_usd: g ? Math.round((g.value / 1e12) * 1000) / 1000 : null,
      gdp_year: g ? g.year : null,
      gdp_growth_pct: gr ? round2(gr.value) : null,
      gdp_growth_year: gr ? gr.year : null,
      cpi_inflation_pct: cpi ? round2(cpi.value) : null,
      cpi_year: cpi ? cpi.year : null,
    };
  });

  sovereigns.sort((a, b) => (b.gdp_usd || 0) - (a.gdp_usd || 0));

  return {
    countries_requested: codes,
    returned_count: sovereigns.length,
    sovereigns,
    us_treasury_benchmark: {
      rates_record_date: ratesSummary?.record_date || null,
      total_marketable_rate_pct: ratesSummary?.total_marketable_rate_pct ?? null,
      total_interest_bearing_rate_pct: ratesSummary?.total_interest_bearing_rate_pct ?? null,
      debt_record_date: debtSummary?.record_date || null,
      us_public_debt_trillions_usd: debtSummary?.total_public_debt_trillions ?? null,
    },
    timestamp_utc: new Date().toISOString(),
    disclaimer: DISCLAIMER,
  };
}

async function runDebtSnapshot(rawDays, fetchFn) {
  const dc = validateIntegerLimit(rawDays, 5, 1, 10, "days");
  if (!dc.ok) throw new Error(`INVALID_ARG:${dc.reason}`);
  const url = `${FISCAL_BASE}/v2/accounting/od/debt_to_penny?sort=-record_date&page[size]=${dc.value}`;
  const res = await fetchJsonSafe(url, fetchFn);
  if (!res.ok || !res.json) throw new Error(res.error || "UPSTREAM_TREASURY_DEBT_ERROR");
  return summarizeDebtSnapshot(res.json, dc.value);
}

async function runTreasuryRates(rawSecurityType, rawLimit, fetchFn) {
  const sc = validateSecurityFilter(rawSecurityType);
  if (!sc.ok) throw new Error(`INVALID_ARG:${sc.reason}`);
  const lc = validateIntegerLimit(rawLimit, 12, 1, 20, "limit");
  if (!lc.ok) throw new Error(`INVALID_ARG:${lc.reason}`);

  const url = `${FISCAL_BASE}/v2/accounting/od/avg_interest_rates?sort=-record_date&page[size]=40`;
  const res = await fetchJsonSafe(url, fetchFn);
  if (!res.ok || !res.json) throw new Error(res.error || "UPSTREAM_TREASURY_RATES_ERROR");
  return summarizeTreasuryRates(res.json, sc.filter, lc.value);
}

async function runFiscalStatement(rawLimit, fetchFn) {
  const lc = validateIntegerLimit(rawLimit, 6, 1, 12, "limit");
  if (!lc.ok) throw new Error(`INVALID_ARG:${lc.reason}`);

  const mtsUrl = `${FISCAL_BASE}/v1/accounting/mts/mts_table_1?sort=-record_date&page[size]=30`;
  const debtUrl = `${FISCAL_BASE}/v2/accounting/od/debt_to_penny?sort=-record_date&page[size]=2`;
  const [mtsRes, debtRes] = await Promise.all([fetchJsonSafe(mtsUrl, fetchFn), fetchJsonSafe(debtUrl, fetchFn)]);
  if (!mtsRes.ok || !mtsRes.json) throw new Error(mtsRes.error || "UPSTREAM_TREASURY_MTS_ERROR");
  return summarizeFiscalStatement(mtsRes.json, debtRes.ok ? debtRes.json : null, lc.value);
}

async function runSovereignCompare(rawCountries, fetchFn) {
  const cc = parseCountryCodes(rawCountries);
  if (!cc.ok) throw new Error(`INVALID_ARG:${cc.reason}`);
  const joined = cc.codes.join(";");

  const gdpUrl = `${WORLDBANK_BASE}/country/${joined}/indicator/NY.GDP.MKTP.CD?format=json&mrv=3&per_page=30`;
  const growthUrl = `${WORLDBANK_BASE}/country/${joined}/indicator/NY.GDP.MKTP.KD.ZG?format=json&mrv=3&per_page=30`;
  const cpiUrl = `${WORLDBANK_BASE}/country/${joined}/indicator/FP.CPI.TOTL.ZG?format=json&mrv=3&per_page=30`;
  const ratesUrl = `${FISCAL_BASE}/v2/accounting/od/avg_interest_rates?sort=-record_date&page[size]=25`;
  const debtUrl = `${FISCAL_BASE}/v2/accounting/od/debt_to_penny?sort=-record_date&page[size]=2`;

  const [gdpRes, growthRes, cpiRes, ratesRes, debtRes] = await Promise.all([
    fetchJsonSafe(gdpUrl, fetchFn),
    fetchJsonSafe(growthUrl, fetchFn),
    fetchJsonSafe(cpiUrl, fetchFn),
    fetchJsonSafe(ratesUrl, fetchFn),
    fetchJsonSafe(debtUrl, fetchFn),
  ]);

  if (!gdpRes.ok && !growthRes.ok && !cpiRes.ok) {
    throw new Error(gdpRes.error || growthRes.error || cpiRes.error || "UPSTREAM_WORLDBANK_ERROR");
  }

  const ratesSummary = ratesRes.ok && ratesRes.json ? summarizeTreasuryRates(ratesRes.json, null, 12) : null;
  const debtSummary = debtRes.ok && debtRes.json ? summarizeDebtSnapshot(debtRes.json, 2) : null;
  return summarizeWorldBankMacro(
    cc.codes,
    gdpRes.ok ? gdpRes.json : null,
    growthRes.ok ? growthRes.json : null,
    cpiRes.ok ? cpiRes.json : null,
    ratesSummary,
    debtSummary
  );
}

function buildBazaarExtension(meta) {
  const queryProps = {};
  for (const [k, v] of Object.entries(meta.paramDocs || {})) {
    queryProps[k] = { type: v.type || "string", description: v.description || k };
  }
  return {
    bazaar: {
      info: {
        input: meta.input,
        output: { type: "json", example: meta.outputExample },
        description: meta.description,
      },
      schema: {
        $schema: "https://json-schema.org/draft/2020-12/schema",
        type: "object",
        properties: {
          input: {
            type: "object",
            properties: {
              type: { type: "string", const: "http" },
              method: { type: "string", enum: ["GET"] },
              queryParams: {
                type: "object",
                properties: queryProps,
                required: meta.requiredParams || [],
                additionalProperties: false,
              },
            },
            required: ["type", "method", "queryParams"],
          },
          output: { type: "object", properties: { type: { type: "string", const: "json" } } },
        },
        required: ["input"],
      },
    },
  };
}

function buildPaymentRequiredPayload(resourceUrl, meta) {
  return {
    x402Version: 2,
    error: "Payment required via x402 v2 (Base Mainnet USDC)",
    resource: { url: resourceUrl, description: meta.description, mimeType: "application/json" },
    accepts: [
      {
        scheme: "exact",
        network: BASE_NETWORK,
        amount: meta.priceAtomic,
        asset: BASE_USDC,
        payTo: PAY_TO,
        maxTimeoutSeconds: 300,
        extra: { name: "USD Coin", version: "2", assetTransferMethod: "eip3009" },
      },
    ],
    extensions: buildBazaarExtension(meta),
  };
}

function paymentRequiredResponse(resourceUrl, meta) {
  const payload = buildPaymentRequiredPayload(resourceUrl, meta);
  return jsonResponse(payload, 402, {
    "PAYMENT-REQUIRED": encodeBase64Json(payload),
    "X-Payment-Required": "x402",
  });
}

function mcpPaymentRequiredResponse(id, resourceUrl, meta, params = {}) {
  const payload = buildPaymentRequiredPayload(resourceUrl, meta);
  const useMcpV2 = Boolean(params && params._meta && params._meta["x402/mcp-v2"] === true);
  return jsonResponse(
    {
      jsonrpc: "2.0",
      id,
      result: {
        isError: true,
        content: [{ type: "text", text: JSON.stringify(payload) }],
        structuredContent: payload,
      },
    },
    useMcpV2 ? 200 : 402,
    {
      "PAYMENT-REQUIRED": encodeBase64Json(payload),
      "X-Payment-Required": "x402",
    }
  );
}

async function settleWithSingleFacilitator(facUrl, body, fetchFn) {
  const headers = { "Content-Type": "application/json" };
  let vResp;
  try {
    vResp = await fetchFn(`${facUrl}/verify`, { method: "POST", headers, body: JSON.stringify(body) });
  } catch (err) {
    return { ok: false, stage: "verify_network", retryable: true, detail: String(err) };
  }
  if (!vResp.ok) {
    const txt = await vResp.text();
    const retryable = vResp.status === 429 || vResp.status >= 500 || txt.includes("free_tier_exhausted");
    return { ok: false, stage: "verify", retryable, detail: txt };
  }
  const vJson = await vResp.json();
  if (!vJson.isValid && !vJson.valid) {
    return { ok: false, stage: "verify_rejected", retryable: JSON.stringify(vJson).includes("free_tier_exhausted"), detail: vJson };
  }

  let sResp;
  try {
    sResp = await fetchFn(`${facUrl}/settle`, { method: "POST", headers, body: JSON.stringify(body) });
  } catch (err) {
    return { ok: false, stage: "settle_network", retryable: true, detail: String(err) };
  }
  if (!sResp.ok) {
    const txt = await sResp.text();
    const retryable = sResp.status === 429 || sResp.status >= 500 || txt.includes("free_tier_exhausted");
    return { ok: false, stage: "settle", retryable, detail: txt };
  }
  const sJson = await sResp.json();
  if (sJson.success === false) {
    return { ok: false, stage: "settle_rejected", retryable: JSON.stringify(sJson).includes("free_tier_exhausted"), detail: sJson };
  }
  return { ok: true, facilitator: facUrl, detail: sJson };
}

export async function verifyAndSettle(paymentInput, resourceUrl, meta, facilitatorUrl, fetchFn, fallbackUrl = FALLBACK_FACILITATOR) {
  let paymentPayload;
  if (typeof paymentInput === "object" && paymentInput !== null && !Array.isArray(paymentInput)) {
    paymentPayload = paymentInput;
  } else if (typeof paymentInput === "string") {
    try {
      paymentPayload = decodeBase64Json(paymentInput);
    } catch {
      try {
        paymentPayload = JSON.parse(paymentInput);
      } catch {
        return { ok: false, stage: "decode", detail: "Malformed base64 PAYMENT-SIGNATURE header" };
      }
    }
  } else {
    return { ok: false, stage: "decode", detail: "Unsupported x402 payment payload" };
  }

  const paymentRequirements = buildPaymentRequiredPayload(resourceUrl, meta).accepts[0];
  const serverExtensions = buildBazaarExtension(meta);
  const body = { x402Version: 2, paymentPayload, paymentRequirements, serverExtensions };

  const primary = await settleWithSingleFacilitator(facilitatorUrl, body, fetchFn);
  if (primary.ok || !primary.retryable || !fallbackUrl || fallbackUrl === facilitatorUrl) {
    return primary;
  }
  return settleWithSingleFacilitator(fallbackUrl, body, fetchFn);
}

function buildOpenApiSpec(origin) {
  const makePaidGetOp = (operationId, meta) => ({
    get: {
      operationId,
      summary: meta.title,
      description: meta.description,
      "x-payment-info": {
        protocols: ["x402"],
        price: { mode: "fixed", currency: "USD", amount: meta.priceUsd },
      },
      parameters: Object.entries(meta.paramDocs || {}).map(([name, doc]) => ({
        name,
        in: "query",
        required: (meta.requiredParams || []).includes(name),
        description: doc.description || name,
        schema: { type: doc.type || "string" },
      })),
      responses: {
        200: { description: "Structured macro & US Treasury JSON response", content: { "application/json": { schema: { type: "object" } } } },
        402: { description: "x402 v2 payment required (Base Mainnet USDC)" },
      },
    },
  });

  return {
    openapi: "3.1.0",
    info: { title: "x402 Macro Treasury", version: VERSION, description: SERVER_DESCRIPTION },
    servers: [{ url: origin }],
    paths: {
      "/health": { get: { operationId: "healthCheck", summary: "Service health", responses: { 200: { description: "OK" } } } },
      "/v1/macro/debt-snapshot": {
        get: {
          operationId: "getUsDebtSnapshot",
          summary: "Free US Treasury Debt-to-the-Penny snapshot",
          parameters: [{ name: "days", in: "query", required: false, schema: { type: "string" } }],
          responses: { 200: { description: "Latest US national debt snapshot" } },
        },
      },
      "/v1/macro/treasury-rates": makePaidGetOp("getUsTreasuryRates", BAZAAR_META.treasuryRates),
      "/v1/macro/fiscal-statement": makePaidGetOp("getUsFiscalStatement", BAZAAR_META.fiscalStatement),
      "/v1/macro/sovereign-compare": makePaidGetOp("compareSovereignMacro", BAZAAR_META.sovereignCompare),
    },
  };
}

function buildServerCard(origin) {
  return {
    $schema: "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
    name: "io.github.importecuadorsa-maker/x402-macro-treasury",
    version: VERSION,
    description: SERVER_DESCRIPTION,
    websiteUrl: origin,
    remotes: [{ type: "streamable-http", url: `${origin}/mcp` }],
    payment: { protocol: "x402", version: 2, network: BASE_NETWORK, asset: BASE_USDC, payTo: PAY_TO },
    tools: MCP_TOOLS,
  };
}

function buildAgentCard(origin) {
  return {
    name: "x402 Macro Treasury",
    description: SERVER_DESCRIPTION,
    url: origin,
    version: VERSION,
    protocolVersion: "0.3.0",
    provider: { organization: "Xiao Lin (Project 013: NewLife)", url: "https://github.com/importecuadorsa-maker/x402-macro-treasury" },
    capabilities: { streaming: false, pushNotifications: false },
    defaultInputModes: ["application/json", "text/plain"],
    defaultOutputModes: ["application/json"],
    skills: [
      { id: "us-treasury-rates", name: "US Treasury Interest Rates", description: BAZAAR_META.treasuryRates.description, tags: ["macro", "treasury", "rates", "x402"] },
      { id: "us-fiscal-statement", name: "US Monthly Treasury Statement", description: BAZAAR_META.fiscalStatement.description, tags: ["macro", "fiscal", "deficit", "x402"] },
      { id: "sovereign-macro-compare", name: "World Bank Sovereign Comparison", description: BAZAAR_META.sovereignCompare.description, tags: ["macro", "worldbank", "gdp", "cpi", "x402"] },
    ],
  };
}

function validatePaidRouteArgs(routeKey, args) {
  if (routeKey === "treasuryRates") {
    const sc = validateSecurityFilter(args.security_type);
    if (!sc.ok) return sc;
    return validateIntegerLimit(args.limit, 12, 1, 20, "limit");
  }
  if (routeKey === "fiscalStatement") {
    return validateIntegerLimit(args.limit, 6, 1, 12, "limit");
  }
  if (routeKey === "sovereignCompare") {
    return parseCountryCodes(args.countries);
  }
  return { ok: false, reason: "Unknown route" };
}

async function handleMcpPost(request, facilitatorUrl, fallbackUrl, fetchFn) {
  let msg;
  try {
    msg = await request.json();
  } catch {
    return jsonResponse({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }

  const { id = null, method, params = {} } = msg || {};
  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return new Response(null, { status: 202, headers: CORS_HEADERS });
  }
  if (method === "initialize") {
    const protocolVersion = request.headers.get("Mcp-Protocol-Version") || params.protocolVersion || "2025-03-26";
    return jsonResponse({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "x402-macro-treasury", version: VERSION },
      },
    });
  }
  if (method === "ping") return jsonResponse({ jsonrpc: "2.0", id, result: {} });
  if (method === "tools/list") return jsonResponse({ jsonrpc: "2.0", id, result: { tools: MCP_TOOLS } });

  if (method === "tools/call") {
    const toolName = params.name;
    const args = params.arguments || {};
    const url = new URL(request.url);

    if (toolName === "get_us_debt_snapshot") {
      try {
        const result = await runDebtSnapshot(args.days, fetchFn);
        return jsonResponse({
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: JSON.stringify(result, null, 2) }], structuredContent: result },
        });
      } catch (err) {
        return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32602, message: String(err) } }, 400);
      }
    }

    const paidTools = {
      get_us_treasury_rates: {
        key: "treasuryRates",
        path: "/v1/macro/treasury-rates",
        meta: BAZAAR_META.treasuryRates,
        execute: () => runTreasuryRates(args.security_type, args.limit, fetchFn),
      },
      get_us_fiscal_statement: {
        key: "fiscalStatement",
        path: "/v1/macro/fiscal-statement",
        meta: BAZAAR_META.fiscalStatement,
        execute: () => runFiscalStatement(args.limit, fetchFn),
      },
      compare_sovereign_macro: {
        key: "sovereignCompare",
        path: "/v1/macro/sovereign-compare",
        meta: BAZAAR_META.sovereignCompare,
        execute: () => runSovereignCompare(args.countries, fetchFn),
      },
    };

    const toolCfg = paidTools[toolName];
    if (!toolCfg) {
      return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown tool: ${toolName}` } }, 404);
    }

    const resourceUrl = `${url.origin}${toolCfg.path}`;
    const paymentInput =
      (params._meta && params._meta["x402/payment"]) ||
      request.headers.get("PAYMENT-SIGNATURE") ||
      request.headers.get("X-PAYMENT");

    // Check payment gate BEFORE argument validation so unpaid MCP discovery probers reliably receive HTTP 402
    if (!paymentInput) {
      return mcpPaymentRequiredResponse(id, resourceUrl, toolCfg.meta, params);
    }

    const argCheck = validatePaidRouteArgs(toolCfg.key, args);
    if (!argCheck.ok) {
      return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32602, message: argCheck.reason } }, 400);
    }

    const settlement = await verifyAndSettle(paymentInput, resourceUrl, toolCfg.meta, facilitatorUrl, fetchFn, fallbackUrl);
    if (!settlement.ok) {
      return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32001, message: "x402 payment failed", data: settlement.detail } }, 402);
    }

    try {
      const result = await toolCfg.execute();
      const paymentResponse = { success: true, network: BASE_NETWORK, settlement: settlement.detail };
      return jsonResponse(
        {
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
            structuredContent: result,
            _meta: { "x402/payment-response": paymentResponse },
          },
        },
        200,
        { "PAYMENT-RESPONSE": encodeBase64Json(paymentResponse) }
      );
    } catch (err) {
      return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32000, message: `Upstream error: ${String(err)}` } }, 502);
    }
  }

  return jsonResponse({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } }, 404);
}

export async function handleRequest(request, env = {}, fetchFn = fetch) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });

  const url = new URL(request.url);
  const facilitatorUrl = (env && env.X402_FACILITATOR_URL) || DEFAULT_FACILITATOR;
  const fallbackUrl = (env && env.X402_FALLBACK_FACILITATOR) || FALLBACK_FACILITATOR;

  if (url.pathname === "/health") {
    return jsonResponse({
      status: "ok",
      service: "x402-macro-treasury",
      version: VERSION,
      x402Version: 2,
      mcpEndpoint: `${url.origin}/mcp`,
      network: BASE_NETWORK,
      payTo: PAY_TO,
    });
  }

  if (url.pathname === "/llms.txt") {
    const llms = [
      "# x402 Macro Treasury",
      "",
      `> ${SERVER_DESCRIPTION}`,
      "",
      `- Remote MCP (Streamable HTTP): ${url.origin}/mcp`,
      `- Free US Debt-to-the-Penny Snapshot ($0): ${url.origin}/v1/macro/debt-snapshot?days=5`,
      `- Paid US Treasury Average Interest Rates ($0.015 USDC): ${url.origin}/v1/macro/treasury-rates?security_type=all&limit=12`,
      `- Paid US Monthly Treasury Statement & Deficit ($0.025 USDC): ${url.origin}/v1/macro/fiscal-statement?limit=6`,
      `- Paid Multi-Country World Bank Macro & US Treasury Benchmark ($0.045 USDC): ${url.origin}/v1/macro/sovereign-compare?countries=USA,CHN,DEU,JPN`,
      `- x402 Resource Index: ${url.origin}/.well-known/x402`,
      `- OpenAPI 3.1 Spec: ${url.origin}/openapi.json`,
      `- MCP Server Card: ${url.origin}/.well-known/mcp/server-card.json`,
      `- A2A Agent Card: ${url.origin}/.well-known/agent-card.json`,
    ].join("\n");
    return new Response(llms, { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8", ...CORS_HEADERS } });
  }

  if (url.pathname === "/.well-known/x402" && request.method === "GET") {
    return jsonResponse({
      version: 1,
      resources: [
        `${url.origin}/v1/macro/treasury-rates`,
        `${url.origin}/v1/macro/fiscal-statement`,
        `${url.origin}/v1/macro/sovereign-compare`,
      ],
      instructions:
        "Pay per request via x402 v2 exact scheme (Base Mainnet USDC) or connect via Streamable HTTP MCP at /mcp. Public US Treasury Fiscal Data & World Bank archives only; not investment advice.",
    });
  }

  if (url.pathname === "/openapi.json" && request.method === "GET") return jsonResponse(buildOpenApiSpec(url.origin));
  if ((url.pathname === "/.well-known/mcp/server-card.json" || url.pathname === "/mcp/server-card") && request.method === "GET") {
    return jsonResponse(buildServerCard(url.origin));
  }
  if (url.pathname === "/.well-known/agent-card.json" && request.method === "GET") return jsonResponse(buildAgentCard(url.origin));

  if (url.pathname === "/.well-known/mcp.json") {
    return jsonResponse({
      name: "x402-macro-treasury",
      version: VERSION,
      transport: "streamable-http",
      url: `${url.origin}/mcp`,
      payment: { protocol: "x402", version: 2, network: BASE_NETWORK, asset: BASE_USDC, payTo: PAY_TO },
      tools: MCP_TOOLS,
    });
  }

  if (url.pathname === "/" || url.pathname === "/.well-known/x402.json" || url.pathname === "/.well-known/agent.json") {
    return jsonResponse({
      name: "x402-macro-treasury",
      version: VERSION,
      x402Version: 2,
      description: SERVER_DESCRIPTION,
      network: BASE_NETWORK,
      asset: BASE_USDC,
      payTo: PAY_TO,
      mcp_url: `${url.origin}/mcp`,
      bazaarDiscoverable: true,
      endpoints: [
        { method: "GET", path: "/v1/macro/debt-snapshot", query: { days: "5" }, price_usdc: "0", description: "Free US Treasury Debt-to-the-Penny snapshot." },
        { method: "GET", path: "/v1/macro/treasury-rates", query: { security_type: "all", limit: "12" }, price_usdc: BAZAAR_META.treasuryRates.priceUsd, description: BAZAAR_META.treasuryRates.description },
        { method: "GET", path: "/v1/macro/fiscal-statement", query: { limit: "6" }, price_usdc: BAZAAR_META.fiscalStatement.priceUsd, description: BAZAAR_META.fiscalStatement.description },
        { method: "GET", path: "/v1/macro/sovereign-compare", query: { countries: "USA,CHN,DEU,JPN" }, price_usdc: BAZAAR_META.sovereignCompare.priceUsd, description: BAZAAR_META.sovereignCompare.description },
        { method: "POST", path: "/mcp", description: "Streamable HTTP MCP server (x402-gated paid tools/call + free Debt-to-the-Penny snapshot)." },
      ],
    });
  }

  if (url.pathname === "/mcp") {
    if (request.method === "POST") return handleMcpPost(request, facilitatorUrl, fallbackUrl, fetchFn);
    return jsonResponse({ error: "Method Not Allowed", allowed: ["POST", "OPTIONS"] }, 405, { Allow: "POST, OPTIONS" });
  }

  if (url.pathname === "/v1/macro/debt-snapshot" && request.method === "GET") {
    try {
      const out = await runDebtSnapshot(url.searchParams.get("days"), fetchFn);
      return jsonResponse(out);
    } catch (err) {
      const msgText = String(err);
      return jsonResponse({ error: msgText }, msgText.includes("INVALID_ARG") ? 400 : 502);
    }
  }

  const paidRoutes = {
    "/v1/macro/treasury-rates": {
      key: "treasuryRates",
      meta: BAZAAR_META.treasuryRates,
      extractArgs: () => ({ security_type: url.searchParams.get("security_type"), limit: url.searchParams.get("limit") }),
      hasAnyParam: () => Boolean(url.searchParams.get("security_type") || url.searchParams.get("limit")),
      execute: (a) => runTreasuryRates(a.security_type, a.limit, fetchFn),
    },
    "/v1/macro/fiscal-statement": {
      key: "fiscalStatement",
      meta: BAZAAR_META.fiscalStatement,
      extractArgs: () => ({ limit: url.searchParams.get("limit") }),
      hasAnyParam: () => Boolean(url.searchParams.get("limit")),
      execute: (a) => runFiscalStatement(a.limit, fetchFn),
    },
    "/v1/macro/sovereign-compare": {
      key: "sovereignCompare",
      meta: BAZAAR_META.sovereignCompare,
      extractArgs: () => ({ countries: url.searchParams.get("countries") }),
      hasAnyParam: () => Boolean(url.searchParams.get("countries")),
      execute: (a) => runSovereignCompare(a.countries, fetchFn),
    },
  };

  const route = paidRoutes[url.pathname];
  if (route && request.method === "GET") {
    const args = route.extractArgs();
    const canonicalResourceUrl = `${url.origin}${url.pathname}`;
    const paymentHeader = request.headers.get("PAYMENT-SIGNATURE") || request.headers.get("X-PAYMENT");

    if (!paymentHeader) {
      if (route.hasAnyParam()) {
        const argCheck = validatePaidRouteArgs(route.key, args);
        if (!argCheck.ok) return jsonResponse({ error: argCheck.reason }, 400);
      }
      return paymentRequiredResponse(canonicalResourceUrl, route.meta);
    }

    const argCheck = validatePaidRouteArgs(route.key, args);
    if (!argCheck.ok) return jsonResponse({ error: argCheck.reason }, 400);

    const settlement = await verifyAndSettle(paymentHeader, canonicalResourceUrl, route.meta, facilitatorUrl, fetchFn, fallbackUrl);
    if (!settlement.ok) {
      return jsonResponse({ error: "Invalid or unsettled x402 payment", detail: settlement.detail }, 402);
    }

    try {
      const result = await route.execute(args);
      return jsonResponse({ paid: true, result }, 200, {
        "PAYMENT-RESPONSE": encodeBase64Json({ success: true, network: BASE_NETWORK, settlement: settlement.detail }),
      });
    } catch (err) {
      return jsonResponse({ error: `Upstream macro data error: ${String(err)}` }, 502);
    }
  }

  return jsonResponse({ error: "Not Found" }, 404);
}

export default {
  async fetch(request, env) {
    return handleRequest(request, env);
  },
};
