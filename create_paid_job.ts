import "dotenv/config";
import { wrapFetchWithPayment, x402Client } from "@x402/fetch";
import { registerExactSvmScheme } from "@x402/svm/exact/client";
import { toClientSvmSigner } from "@x402/svm";
import {
  address,
  createSolanaRpc,
  type Address,
} from "@solana/kit";
import {
  asWurkJobResponse,
  buildPaidJobPlan,
  createSolanaSignerFromKey,
  getResponseString,
  isDirectRun,
  parseJsonResponse,
} from "./wurk_utils.js";

const DEFAULT_USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const DEFAULT_SOLANA_RPC_URL = "https://api.mainnet-beta.solana.com";
const DEFAULT_DESCRIPTION =
  "Like comment and repost on X: https://x.com/fearless_245/status/2062225168101978194?s=46. Failure to do so will result in rejection and report.";
const DEFAULT_PER_USER_CENTS = 10;
const DEFAULT_TOTAL_COST_CENTS = 220;

export type CreatePaidJobOptions = {
  solanaKey?: string;
  solanaRpcUrl?: string;
  usdcMint?: string;
  apiBaseUrl?: string;
  description?: string;
  perUserCents?: number;
  totalCostCents?: number;
};

type FundingConfig = {
  solanaRpcUrl: string;
  usdcMint: string;
};

function sumUsdcBalance(tokenAccounts: readonly unknown[]): number {
  let total = 0;
  for (const tokenAccount of tokenAccounts) {
    const amountString = getParsedTokenAccountAmount(tokenAccount);
    if (amountString) {
      const amount = Number(amountString);
      if (!Number.isNaN(amount)) {
        total += amount;
      }
    }
  }
  return total;
}

function getParsedTokenAccountAmount(tokenAccount: unknown): string | undefined {
  if (!isRecord(tokenAccount)) return undefined;
  const account = tokenAccount.account;
  if (!isRecord(account)) return undefined;
  const data = account.data;
  if (!isRecord(data)) return undefined;
  const parsed = data.parsed;
  if (!isRecord(parsed)) return undefined;
  const info = parsed.info;
  if (!isRecord(info)) return undefined;
  const tokenAmount = info.tokenAmount;
  if (!isRecord(tokenAmount)) return undefined;
  return typeof tokenAmount.uiAmountString === "string" ? tokenAmount.uiAmountString : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function validateFunding(
  ownerAddress: Address,
  requiredUsdc: number,
  { solanaRpcUrl, usdcMint }: FundingConfig,
) {
  const rpc = createSolanaRpc(solanaRpcUrl);
  const usdcMintAddress = address(usdcMint);

  const [solBalance, tokenAccounts] = await Promise.all([
    rpc.getBalance(ownerAddress, { commitment: "confirmed" }).send(),
    rpc.getTokenAccountsByOwner(ownerAddress, { mint: usdcMintAddress }, {
      commitment: "confirmed",
      encoding: "jsonParsed",
    }).send(),
  ]);

  const solLamports = solBalance.value;
  const solAmount = Number(solLamports) / 1_000_000_000;
  const usdcAmount = sumUsdcBalance(tokenAccounts.value);

  console.log(`Payer address: ${ownerAddress}`);
  console.log(`RPC endpoint: ${solanaRpcUrl}`);
  console.log(`SOL balance: ${solAmount.toFixed(6)} SOL`);
  console.log(`USDC balance: ${usdcAmount} USDC (mint ${usdcMint})`);

  if (usdcAmount < requiredUsdc) {
    throw new Error(
      `Insufficient USDC balance. Need at least ${requiredUsdc} USDC on mainnet, but found ${usdcAmount}.`,
    );
  }
  if (solLamports === 0n) {
    throw new Error("Insufficient SOL for fees. Fund the payer with a small amount of SOL.");
  }
}

export async function createPaidJob(options: CreatePaidJobOptions = {}) {
  try {
    const solanaKey = options.solanaKey?.trim() || process.env.SOLANA_KEY?.trim();
    if (!solanaKey) {
      throw new Error(
        "SOLANA_KEY environment variable is not set. Set it to a base58 key, a 64-byte JSON secret key, or a 32-byte JSON private key.",
      );
    }

    const solanaRpcUrl = options.solanaRpcUrl?.trim() || process.env.SOLANA_RPC_URL?.trim() || DEFAULT_SOLANA_RPC_URL;
    const usdcMint = options.usdcMint?.trim() || process.env.USDC_MINT?.trim() || DEFAULT_USDC_MINT;
    const plan = buildPaidJobPlan({
      baseUrl: options.apiBaseUrl?.trim() || process.env.WURK_API_BASE?.trim() || "https://wurkapi.fun",
      description: options.description?.trim() || process.env.PAID_JOB_DESCRIPTION?.trim() || DEFAULT_DESCRIPTION,
      perUserCents: options.perUserCents ?? DEFAULT_PER_USER_CENTS,
      totalCostCents: options.totalCostCents ?? DEFAULT_TOTAL_COST_CENTS,
    });

    const keypair = await createSolanaSignerFromKey(solanaKey);
    const signer = toClientSvmSigner(keypair);
    const client = new x402Client();
    registerExactSvmScheme(client, { signer });
    const paymentFetch = wrapFetchWithPayment(fetch, client);

    await validateFunding(keypair.address, plan.totalCost, { solanaRpcUrl, usdcMint });

    console.log(`Attempting to create a paid job with total cost: $${plan.totalCost.toFixed(2)} USDC`);
    console.log(`This will result in ${plan.winners} human responses at $${plan.perUser.toFixed(2)} each.`);

    const res = await paymentFetch(plan.requestUrl);
    const responseData = asWurkJobResponse(await parseJsonResponse(res, plan.requestUrl));
    const jobId = getResponseString(responseData, "jobId");
    const statusUrl = getResponseString(responseData, "statusUrl");
    const jobLink = getResponseString(responseData, "jobLink");
    const message = getResponseString(responseData, "message");

    if (res.ok) {
      console.log("Paid Job created successfully:", responseData);
      console.log("Job ID:", jobId);
      console.log("Status URL:", statusUrl);
      console.log("Job Link:", jobLink);
      return responseData;
    }

    console.error("Failed to create paid job:", responseData);
    throw new Error(`WURK API error: ${message || res.statusText}`);
  } catch (error) {
    console.error("An error occurred during paid job creation:", error);
    throw error;
  }
}

if (isDirectRun(import.meta.url)) {
  createPaidJob().catch(() => {
    process.exit(1);
  });
}
