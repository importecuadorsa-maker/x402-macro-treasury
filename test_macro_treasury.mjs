import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  BASE_USDC,
  FALLBACK_FACILITATOR,
  PAY_TO,
  VERSION,
  handleRequest,
  parseCountryCodes,
  summarizeDebtSnapshot,
  summarizeFiscalStatement,
  summarizeTreasuryRates,
  summarizeWorldBankMacro,
} from "./worker.js";

function b64Json(obj) {
  return Buffer.from(JSON.stringify(obj), "utf8").toString("base64");
}

async function runTests() {
  // 1. Health & discovery manifests
  const rHealth = await handleRequest(new Request("https://macro.example/health"));
  assert.equal(rHealth.status, 200);
  const hJson = await rHealth.json();
  assert.equal(hJson.service, "x402-macro-treasury");
  assert.equal(hJson.version, VERSION);
  assert.equal(hJson.payTo, PAY_TO);

  // 2. Country code parser validation
  assert.deepEqual(parseCountryCodes("usa, chn, deu").codes, ["USA", "CHN", "DEU"]);
  assert.equal(parseCountryCodes("USA,123").ok, false);
  assert.equal(parseCountryCodes("USA,CHN,DEU,JPN,GBR,FRA").ok, false);

  // 3. Pure summarization helpers
  const debt = summarizeDebtSnapshot(
    {
      data: [
        { record_date: "2026-12-23", tot_pub_debt_out_amt: "36250000000000.00", debt_held_public_amt: "29000000000000.00", intragov_hold_amt: "7250000000000.00" },
        { record_date: "2026-12-22", tot_pub_debt_out_amt: "36240000000000.00", debt_held_public_amt: "28990000000000.00", intragov_hold_amt: "7250000000000.00" },
      ],
    },
    5
  );
  assert.equal(debt.record_date, "2026-12-23");
  assert.equal(debt.daily_change_usd, 10000000000);
  assert.equal(debt.total_public_debt_trillions, 36.25);

  const rates = summarizeTreasuryRates(
    {
      data: [
        { record_date: "2026-11-30", security_desc: "Treasury Bills", security_type_desc: "Marketable", avg_interest_rate_amt: "4.50" },
        { record_date: "2026-11-30", security_desc: "Total Marketable", security_type_desc: "Marketable", avg_interest_rate_amt: "3.35" },
        { record_date: "2026-10-31", security_desc: "Treasury Bills", security_type_desc: "Marketable", avg_interest_rate_amt: "4.62" },
      ],
    },
    null,
    12
  );
  assert.equal(rates.record_date, "2026-11-30");
  assert.equal(rates.total_marketable_rate_pct, 3.35);
  assert.equal(rates.rates[0].mom_change_bps, -12);

  const fiscal = summarizeFiscalStatement(
    {
      data: [
        { record_date: "2026-11-30", classification_desc: "October", record_fiscal_year: "2027", record_fiscal_quarter: "1", current_month_gross_rcpt_amt: "400000000000", current_month_gross_outly_amt: "680000000000", current_month_dfct_sur_amt: "280000000000" },
        { record_date: "2026-11-30", classification_desc: "November", record_fiscal_year: "2027", record_fiscal_quarter: "1", current_month_gross_rcpt_amt: "310000000000", current_month_gross_outly_amt: "580000000000", current_month_dfct_sur_amt: "270000000000" },
      ],
    },
    { data: [{ record_date: "2026-12-23", tot_pub_debt_out_amt: "36250000000000.00" }] },
    6
  );
  assert.equal(fiscal.latest_mts_date, "2026-11-30");
  assert.equal(fiscal.monthly_statements[0].classification_desc, "November");
  assert.equal(fiscal.monthly_statements[0].surplus_deficit_usd, -270000000000);
  assert.equal(fiscal.monthly_statements[0].balance_type, "deficit");
  assert.equal(fiscal.window_cumulative_surplus_deficit_usd, -550000000000);

  const wb = summarizeWorldBankMacro(
    ["USA", "JPN"],
    [{ page: 1 }, [{ countryiso3code: "USA", country: { value: "United States" }, date: "2025", value: 29e12 }, { countryiso3code: "JPN", country: { value: "Japan" }, date: "2025", value: 4.2e12 }]],
    [{ page: 1 }, [{ countryiso3code: "USA", country: { value: "United States" }, date: "2025", value: 2.6 }]],
    [{ page: 1 }, [{ countryiso3code: "USA", country: { value: "United States" }, date: "2025", value: 2.9 }]],
    rates,
    debt
  );
  assert.equal(wb.sovereigns[0].iso3, "USA");
  assert.equal(wb.sovereigns[0].gdp_trillions_usd, 29);
  assert.equal(wb.us_treasury_benchmark.total_marketable_rate_pct, 3.35);

  // 4. Bare URL 402 discovery + pre-settlement 400 validation
  for (const [path, amt] of [
    ["/v1/macro/treasury-rates", "15000"],
    ["/v1/macro/fiscal-statement", "25000"],
    ["/v1/macro/sovereign-compare", "45000"],
  ]) {
    const rBare = await handleRequest(new Request(`https://macro.example${path}`));
    assert.equal(rBare.status, 402);
    assert.ok(rBare.headers.get("PAYMENT-REQUIRED"));
    const body = await rBare.json();
    assert.equal(body.x402Version, 2);
    assert.equal(body.accepts[0].amount, amt);
    assert.equal(body.accepts[0].asset, BASE_USDC);
    assert.equal(body.accepts[0].payTo, PAY_TO);
    assert.ok(body.extensions.bazaar.info.description.includes("Use this when"));
  }
  const rBadCountries = await handleRequest(
    new Request("https://macro.example/v1/macro/sovereign-compare?countries=BAD1", {
      headers: { "PAYMENT-SIGNATURE": b64Json({ sig: "mock" }) },
    })
  );
  assert.equal(rBadCountries.status, 400);

  // 5. MCP tools/list puts PAID tools first & unpaid probe returns 402
  const rList = await handleRequest(
    new Request("https://macro.example/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    })
  );
  const listJson = await rList.json();
  assert.equal(listJson.result.tools.length, 4);
  assert.equal(listJson.result.tools[0].name, "get_us_treasury_rates");

  const rUnpaidMcp = await handleRequest(
    new Request("https://macro.example/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "compare_sovereign_macro", arguments: {} } }),
    })
  );
  assert.equal(rUnpaidMcp.status, 402);

  // 6. Paid REST + automatic PayAI -> Ultravioleta DAO facilitator failover test
  const seen = [];
  const mockFetch = async (url) => {
    const u = String(url);
    if (u.startsWith("https://facilitator.payai.network/verify")) {
      seen.push("payai");
      return new Response(JSON.stringify({ error: "free_tier_exhausted" }), { status: 429 });
    }
    if (u === `${FALLBACK_FACILITATOR}/verify`) {
      seen.push("uv_verify");
      return new Response(JSON.stringify({ isValid: true }), { status: 200 });
    }
    if (u === `${FALLBACK_FACILITATOR}/settle`) {
      seen.push("uv_settle");
      return new Response(JSON.stringify({ success: true, transaction: "0xmacrotx" }), { status: 200 });
    }
    if (u.includes("/indicator/NY.GDP.MKTP.CD")) {
      return new Response(JSON.stringify([{}, [{ countryiso3code: "USA", country: { value: "United States" }, date: "2025", value: 29e12 }]]), { status: 200 });
    }
    if (u.includes("/indicator/NY.GDP.MKTP.KD.ZG")) {
      return new Response(JSON.stringify([{}, [{ countryiso3code: "USA", country: { value: "United States" }, date: "2025", value: 2.7 }]]), { status: 200 });
    }
    if (u.includes("/indicator/FP.CPI.TOTL.ZG")) {
      return new Response(JSON.stringify([{}, [{ countryiso3code: "USA", country: { value: "United States" }, date: "2025", value: 2.8 }]]), { status: 200 });
    }
    if (u.includes("avg_interest_rates")) {
      return new Response(JSON.stringify({ data: [{ record_date: "2026-11-30", security_desc: "Total Marketable", avg_interest_rate_amt: "3.35" }] }), { status: 200 });
    }
    if (u.includes("debt_to_penny")) {
      return new Response(JSON.stringify({ data: [{ record_date: "2026-12-23", tot_pub_debt_out_amt: "36250000000000.00" }] }), { status: 200 });
    }
    throw new Error(`Unexpected URL: ${u}`);
  };

  const rPaid = await handleRequest(
    new Request("https://macro.example/v1/macro/sovereign-compare?countries=USA", {
      headers: { "PAYMENT-SIGNATURE": b64Json({ sig: "mock" }) },
    }),
    {},
    mockFetch
  );
  assert.equal(rPaid.status, 200);
  assert.deepEqual(seen, ["payai", "uv_verify", "uv_settle"]);
  const paidJson = await rPaid.json();
  assert.equal(paidJson.paid, true);
  assert.equal(paidJson.result.sovereigns[0].gdp_trillions_usd, 29);

  // 7. Discovery files & server.json limits
  assert.equal((await handleRequest(new Request("https://macro.example/openapi.json"))).status, 200);
  assert.equal((await handleRequest(new Request("https://macro.example/.well-known/x402"))).status, 200);
  assert.equal((await handleRequest(new Request("https://macro.example/.well-known/mcp/server-card.json"))).status, 200);
  assert.equal((await handleRequest(new Request("https://macro.example/.well-known/agent-card.json"))).status, 200);
  assert.equal((await handleRequest(new Request("https://macro.example/mcp", { method: "GET" }))).status, 405);

  const srvJson = JSON.parse(readFileSync(new URL("./server.json", import.meta.url), "utf8"));
  assert.ok(srvJson.description.length <= 100);
  assert.equal(srvJson.version, VERSION);

  console.log("ALL 7 x402-macro-treasury TESTS PASSED");
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
