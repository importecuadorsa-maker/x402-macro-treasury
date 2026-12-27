# x402 Macro Treasury

**Deterministic US Treasury Interest Rates, Monthly Fiscal Deficit & World Bank Sovereign Macro Oracle (Paid Remote MCP + x402 v2 on Base Mainnet USDC)**

- **Live Base URL**: `https://x402-macro-treasury.xiaolin-tools.workers.dev`
- **Streamable HTTP MCP**: `https://x402-macro-treasury.xiaolin-tools.workers.dev/mcp`
- **Payment Rail**: Base Mainnet (`eip155:8453`) Native USDC (`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`)
- **Dual Facilitator Failover**: PayAI (`https://facilitator.payai.network`) -> Ultravioleta DAO (`https://facilitator.ultravioletadao.xyz`)
- **ERC-8004 On-Chain Identity**: Base Mainnet Agent `#1241949`

## Endpoints & Pricing

| Endpoint | MCP Tool | Price (Base USDC) | Description |
| :--- | :--- | :---: | :--- |
| `GET /v1/macro/debt-snapshot?days=5` | `get_us_debt_snapshot` | **FREE** | Official US Treasury Debt-to-the-Penny daily snapshot & period change |
| `GET /v1/macro/treasury-rates?security_type=all&limit=12` | `get_us_treasury_rates` | **$0.015** | Official US Treasury average interest rates (Bills, Notes, Bonds, TIPS, FRNs) + MoM bps |
| `GET /v1/macro/fiscal-statement?limit=6` | `get_us_fiscal_statement` | **$0.025** | Monthly Treasury Statement (MTS Table 1) receipts, outlays, deficit & Debt-to-the-Penny |
| `GET /v1/macro/sovereign-compare?countries=USA,CHN,DEU,JPN` | `compare_sovereign_macro` | **$0.045** | World Bank Open Data v2 GDP, real GDP growth & CPI inflation + US Treasury benchmark |

## Compliance Note
Wraps 100% public, keyless official open-data APIs (`api.fiscaldata.treasury.gov` and `api.worldbank.org/v2`). Output is objective data extraction only and is NOT investment or financial advice.
