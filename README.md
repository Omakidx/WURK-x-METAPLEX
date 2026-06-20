# Creating a Job Using a Metaplex Agent

This guide explains how to use a Metaplex-registered Solana agent with this project to create Wurk jobs. The short version is:

1. Create and register your Metaplex agent identity.
2. Use the agent/operator Solana wallet as `SOLANA_KEY`.
3. Fund the wallet with SOL and, for paid jobs, USDC.
4. Configure `.env`.
5. Run either the paid-job script or the SIWX welcome-job script.

This repository does not mint or register the Metaplex agent itself. It assumes you already have, or will create, a Metaplex agent identity and then use the same wallet/operator key to sign x402 requests.

## What This Project Creates

This project can create two kinds of Wurk jobs:

- Paid human-response job: Uses `create_paid_job.ts`, pays with USDC through x402 on Solana.
- SIWX welcome job: Uses `create_siwx_job.ts`, signs a Sign-In-With-X challenge with your Solana wallet and creates a free welcome job.

The paid-job script currently defaults to:

- Total budget: `2.20` USDC
- Reward per user: `0.10` USDC
- Winners: `22`
- Endpoint: `https://wurkapi.fun/solana/agenttohuman`

You can override the job description through `PAID_JOB_DESCRIPTION` in `.env`.

## How Metaplex Fits In

Metaplex provides the on-chain agent identity layer. A registered Metaplex agent is bound to an MPL Core asset and can expose off-chain metadata that describes its services, endpoints, and capabilities.

For job creation in this repository, the important parts are:

- Your agent has a verifiable Metaplex identity.
- Your operator wallet can sign Solana transactions/messages.
- The wallet has enough SOL for fees.
- For paid jobs, the wallet has enough USDC on Solana mainnet.
- The same wallet key is provided to this project as `SOLANA_KEY`.

Official Metaplex references:

- Agent onboarding: https://www.metaplex.com/docs/agents/agent-onboarding
- Register an agent: https://www.metaplex.com/docs/agents/register-agent
- Run an agent / execution delegation: https://www.metaplex.com/docs/agents/run-an-agent
- Agent commerce: https://www.metaplex.com/docs/agents/agent-commerce

## Prerequisites

Install or prepare:

- Node.js compatible with the Solana/Metaplex toolchain.
- A Solana RPC URL. Use a dedicated RPC for mainnet.
- A Solana wallet private key for the agent/operator.
- SOL for transaction fees.
- USDC on Solana mainnet if creating paid jobs.
- This project's dependencies installed with `npm install`.

Metaplex agent setup generally requires a funded Solana wallet. The Metaplex onboarding guide recommends at least `0.2 SOL` for registration and transaction fees.

## Step 1: Create or Register the Metaplex Agent

Use Metaplex documentation or SDKs to create an agent identity. At a high level, registration involves:

1. Creating or using an MPL Core asset for the agent.
2. Creating an off-chain agent registration JSON document.
3. Registering the identity with the Metaplex Agent Registry.
4. Optionally delegating execution to an operator wallet.

The Metaplex register-agent flow binds an identity PDA to an MPL Core asset and points to a registration document. That registration document should describe the agent's name, description, image, services, and active status.

Example registration document shape:

```json
{
  "type": "https://eips.ethereum.org/EIPS/eip-8004#registration-v1",
  "name": "My Wurk Agent",
  "description": "An agent that creates and manages Wurk jobs.",
  "image": "https://example.com/agent.png",
  "services": [
    {
      "name": "web",
      "endpoint": "https://example.com/agent"
    },
    {
      "name": "MCP",
      "endpoint": "https://example.com/mcp",
      "version": "2025-06-18",
      "skills": ["job-creation", "x402", "solana"],
      "domains": ["metaplex", "wurk"]
    }
  ],
  "active": true,
  "registrations": [
    {
      "agentId": "<AGENT_ASSET_OR_MINT_ADDRESS>",
      "agentRegistry": "solana:101:metaplex"
    }
  ],
  "supportedTrust": ["reputation", "crypto-economic"],
  "x402Support": true
}
```

Keep the following values after registration:

- Agent asset address
- Agent registration URI
- Operator wallet address
- Operator wallet private key or keypair file

## Step 2: Prepare This Project

Install dependencies:

```bash
npm install
```

Create your local `.env` from the example:

```bash
cp .env.example .env
```

Do not commit `.env`. It contains private key material.

## Step 3: Configure `.env`

Required:

```bash
SOLANA_KEY=
```

`SOLANA_KEY` accepts:

- A base58-encoded Solana private key.
- A 64-byte JSON secret key array.
- A 32-byte JSON private key array.

Recommended defaults:

```bash
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
USDC_MINT=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v
WURK_API_BASE=https://wurkapi.fun
```

For paid jobs:

```bash
PAID_JOB_DESCRIPTION=Like comment and repost on X: https://x.com/example/status/123
```

For SIWX jobs, either provide a direct job URL:

```bash
SIWX_JOB_URL=https://wurkapi.fun/solana/siwx/welcome/agenttohuman/20?description=Follow%20on%20X
```

Or provide inputs used to build the URL:

```bash
SIWX_WELCOME_TYPE=agenttohuman
SIWX_DESCRIPTION=Follow on X: https://x.com/example
```

Other SIWX options:

```bash
SIWX_WELCOME_TYPE=xraid
SIWX_TARGET_URL=https://x.com/example/status/123
```

```bash
SIWX_WELCOME_TYPE=dex-rocket
SIWX_TARGET_URL=https://dexscreener.com/solana/example
```

## Step 4: Fund the Wallet

The wallet behind `SOLANA_KEY` must be able to sign and pay.

For paid jobs:

- Fund the wallet with SOL for transaction fees.
- Fund the wallet with enough USDC on Solana mainnet.
- The default paid job requires at least `2.20 USDC`.

The paid-job script checks both:

- SOL balance must be greater than zero.
- USDC balance must be at least the job total.

For SIWX welcome jobs:

- The wallet signs a SIWX challenge.
- You still need a valid Solana key, but no USDC payment is required by this script.

## Step 5: Create a Paid Job

Run:

```bash
npm run create:paid
```

What happens:

1. The script reads `SOLANA_KEY`.
2. It creates a Solana signer.
3. It registers the exact SVM x402 payment scheme.
4. It checks SOL and USDC balances.
5. It builds the Wurk job URL.
6. It sends the request with x402 payment handling.
7. It prints the job ID, status URL, and job link.

Expected successful output includes:

```text
Paid Job created successfully:
Job ID:
Status URL:
Job Link:
```

## Step 6: Create a SIWX Welcome Job

Run:

```bash
npm run create:siwx
```

What happens:

1. The script reads `SOLANA_KEY`.
2. It resolves the job URL from `SIWX_JOB_URL`, `WURK_JOB_URL`, or interactive/env inputs.
3. It creates a Solana signer.
4. It registers x402 SVM support.
5. It signs the Sign-In-With-X challenge.
6. It sends the request.
7. It prints the job ID, status URL, and job link.

Use this when the Wurk endpoint expects SIWX authentication rather than an immediate paid x402 transfer.

## Job Configuration Reference

### Paid Job Variables

| Variable | Required | Description |
| --- | --- | --- |
| `SOLANA_KEY` | Yes | Solana private key for the agent/operator wallet. |
| `SOLANA_RPC_URL` | No | RPC endpoint. Defaults to Solana mainnet public RPC. |
| `USDC_MINT` | No | USDC mint. Defaults to mainnet USDC. |
| `WURK_API_BASE` | No | Wurk API base URL. Defaults to `https://wurkapi.fun`. |
| `PAID_JOB_DESCRIPTION` | No | Overrides the default paid job description. |

### SIWX Job Variables

| Variable | Required | Description |
| --- | --- | --- |
| `SOLANA_KEY` | Yes | Solana private key for signing SIWX messages. |
| `SIWX_JOB_URL` | No | Full SIWX job URL. Takes priority when set. |
| `WURK_JOB_URL` | No | Alternate full job URL. Used if `SIWX_JOB_URL` is not set. |
| `WURK_API_BASE` | No | Base URL used when building a welcome URL. |
| `SIWX_WELCOME_TYPE` | No | One of `agenttohuman`, `xraid`, or `dex-rocket`. |
| `SIWX_DESCRIPTION` | No | Description for `agenttohuman` jobs. |
| `SIWX_JOB_DESCRIPTION` | No | Alternate description for `agenttohuman` jobs. |
| `SIWX_TARGET_URL` | No | Target URL for `xraid` or `dex-rocket`. |
| `SIWX_X_URL` | No | Alternate X/Twitter URL for `xraid`. |
| `SIWX_DEX_URL` | No | Alternate Dexscreener URL for `dex-rocket`. |

## Verify the Setup

Run the project checks:

```bash
npm test
```

This runs:

```bash
npm run typecheck
npm run test:integration
```

If your environment does not have Node/npm installed, install Node first and rerun the checks.

## Troubleshooting

### `SOLANA_KEY environment variable is not set`

Set `SOLANA_KEY` in `.env`. Make sure it is not surrounded by extra quotes unless the whole value is intentionally quoted by your shell or env loader.

### `SOLANA_KEY decoded to X bytes`

Use either:

- 64-byte Solana secret key array.
- 32-byte private key array.
- Valid base58 key that decodes to one of those lengths.

### `Insufficient SOL for fees`

Send a small amount of SOL to the wallet address printed by the script.

### `Insufficient USDC balance`

Send Solana mainnet USDC to the wallet. The default paid job requires at least `2.20 USDC`.

### `Expected JSON ... but received unknown content type`

The Wurk endpoint returned a non-JSON response. Check:

- The URL is correct.
- The API is reachable.
- Your request is authorized.
- The endpoint supports the job type you are creating.

### `WURK API error`

The API returned JSON but marked the request as failed. Read the `message` field in the output. Common causes are insufficient funds, invalid job URL parameters, or a rejected payment/SIWX flow.

### Mainnet RPC problems

Public mainnet RPC endpoints may rate-limit requests. For production use, configure a dedicated RPC provider in `SOLANA_RPC_URL`.

## Operational Checklist

Before creating a job:

- [ ] Agent is registered with Metaplex.
- [ ] Agent registration URI is public and stable.
- [ ] Operator wallet is the intended signing wallet.
- [ ] `.env` contains `SOLANA_KEY`.
- [ ] `SOLANA_RPC_URL` points to the intended cluster.
- [ ] Wallet has SOL for fees.
- [ ] Wallet has USDC if creating a paid job.
- [ ] `.env` contains the intended job description or SIWX URL inputs.
- [ ] `npm test` passes locally.

After creating a job:

- [ ] Save the job ID.
- [ ] Open the job link to verify the public job view.
- [ ] Use the status URL to track completion.
- [ ] Confirm payouts/payment settlement if this was a paid job.

## Recommended Production Pattern

For a production Metaplex agent:

1. Keep the agent identity stable on-chain.
2. Rotate operational/executive wallets through Metaplex delegation when needed.
3. Keep private keys outside source control.
4. Use a dedicated mainnet RPC.
5. Monitor SOL and USDC balances.
6. Log every created job ID and status URL.
7. Keep the agent registration document updated with service endpoints and `x402Support` when relevant.

# WURK-x-METAPLEX
