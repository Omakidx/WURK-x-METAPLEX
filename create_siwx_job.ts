import "dotenv/config";
import { createSIWxClientHook } from "@x402/extensions/sign-in-with-x";
import { wrapFetchWithPayment, x402Client, x402HTTPClient } from "@x402/fetch";
import { registerExactSvmScheme } from "@x402/svm/exact/client";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import {
  buildWelcomeJobUrl,
  createSolanaSignerFromKey,
  isDirectRun,
  normalizeWelcomeType,
  parseJsonResponse,
} from "./wurk_utils.js";

const DEFAULT_WURK_API_BASE = "https://wurkapi.fun";
const DEFAULT_DESCRIPTION = "Follow on Twitter: https://x.com/crptopluseworld";

async function resolveSolanaKey(): Promise<string> {
  const envValue = process.env.SOLANA_KEY?.trim();
  if (envValue) {
    return envValue;
  }

  if (!process.stdin.isTTY) {
    throw new Error(
      "SOLANA_KEY is not set. Set it in .env or provide it interactively when running the script.",
    );
  }

  const value = await promptValue("Enter your SOLANA_KEY (base58 encoded or JSON array): ");
  if (!value) {
    throw new Error("SOLANA_KEY was not provided.");
  }
  return value;
}

async function promptValue(question: string, defaultValue?: string): Promise<string> {
  const rl = createInterface({ input, output });
  try {
    const answer = await rl.question(question);
    const value = answer.trim();
    if (value) {
      return value;
    }
    return defaultValue?.trim() || "";
  } finally {
    rl.close();
  }
}

export async function resolveWelcomeJobUrl(): Promise<string> {
  const directUrl = process.env.SIWX_JOB_URL?.trim() || process.env.WURK_JOB_URL?.trim();
  if (directUrl) {
    return new URL(directUrl).toString();
  }

  if (!process.stdin.isTTY) {
    throw new Error(
      "SIWX_JOB_URL is not set. Set SIWX_JOB_URL/WURK_JOB_URL or provide inputs to build a welcome endpoint URL.",
    );
  }

  const baseUrl = process.env.WURK_API_BASE?.trim() || DEFAULT_WURK_API_BASE;

  let welcomeType = normalizeWelcomeType(process.env.SIWX_WELCOME_TYPE);
  while (!welcomeType) {
    const rawType = await promptValue(
      "Select welcome type (agenttohuman, xraid, dex-rocket) [agenttohuman]: ",
      "agenttohuman",
    );
    welcomeType = normalizeWelcomeType(rawType);
    if (!welcomeType) {
      console.error("Invalid welcome type. Use agenttohuman, xraid, or dex-rocket.");
    }
  }

  if (welcomeType === "agenttohuman") {
    const description =
      process.env.SIWX_DESCRIPTION?.trim() ||
      process.env.SIWX_JOB_DESCRIPTION?.trim() ||
      (await promptValue(
        "Enter job description (blank = default): ",
        DEFAULT_DESCRIPTION,
      ));
    return buildWelcomeJobUrl({ baseUrl, welcomeType, description });
  }

  if (welcomeType === "xraid") {
    const targetUrl =
      process.env.SIWX_TARGET_URL?.trim() ||
      process.env.SIWX_X_URL?.trim() ||
      (await promptValue("Enter X/Twitter post URL: "));
    return buildWelcomeJobUrl({ baseUrl, welcomeType, targetUrl });
  }

  const dexUrl =
    process.env.SIWX_TARGET_URL?.trim() ||
    process.env.SIWX_DEX_URL?.trim() ||
    (await promptValue("Enter Dexscreener URL: "));
  return buildWelcomeJobUrl({ baseUrl, welcomeType, targetUrl: dexUrl });
}

async function createSolanaSigner(rawKey: string) {
  return createSolanaSignerFromKey(rawKey);
}

function createSolanaSiwxSigner(
  signer: Awaited<ReturnType<typeof createSolanaSigner>>,
): {
  address: string;
  signMessages: (
    messages: Array<{ content: Uint8Array; signatures: Record<string, unknown> }>,
  ) => Promise<Array<Record<string, Uint8Array>>>;
} {
  return {
    address: signer.address,
    async signMessages(messages) {
      const signedMessages = await signer.signMessages(
        messages as Parameters<typeof signer.signMessages>[0],
      );
      return Array.from(signedMessages, signatures => ({ ...signatures }) as Record<string, Uint8Array>);
    },
  };
}

export async function createSiwxJob() {
  try {
    const solanaKey = await resolveSolanaKey();
    const signer = await createSolanaSigner(solanaKey);
    const jobUrl = await resolveWelcomeJobUrl();

    const client = new x402Client();
    registerExactSvmScheme(client, { signer });

    const httpClient = new x402HTTPClient(client).onPaymentRequired(
      createSIWxClientHook(createSolanaSiwxSigner(signer)),
    );

    const fetchWithSiwx = wrapFetchWithPayment(fetch, httpClient);

    console.log("Attempting to create a free SIWX job...");

    const response = await fetchWithSiwx(jobUrl, {
      method: "GET",
      headers: {
        accept: "application/json",
      },
    });

    const data = await parseJsonResponse(response, jobUrl);

    if (response.ok) {
      console.log("SIWX Job created successfully:", data);
      if (typeof data === "object" && data !== null) {
        const job = data as { jobId?: unknown; statusUrl?: unknown; jobLink?: unknown };
        console.log("Job ID:", job.jobId);
        console.log("Status URL:", job.statusUrl);
        console.log("Job Link:", job.jobLink);
      }
      return data;
    } else {
      console.error("Failed to create SIWX job:", data);
      const message =
        typeof data === "object" && data !== null && "message" in data && typeof data.message === "string"
          ? data.message
          : response.statusText;
      throw new Error(`WURK API error: ${message}`);
    }
  } catch (error) {
    console.error("An error occurred during SIWX job creation:", error);
    throw error;
  }
}

if (isDirectRun(import.meta.url)) {
  createSiwxJob().catch(() => {
    process.exit(1);
  });
}
