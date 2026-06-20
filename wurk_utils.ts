import { createKeyPairSignerFromBytes, createKeyPairSignerFromPrivateKeyBytes } from "@solana/kit";
import { base58 } from "@scure/base";
import { pathToFileURL } from "node:url";

export type WurkJobResponse = {
  jobId?: string;
  statusUrl?: string;
  jobLink?: string;
  message?: string;
  [key: string]: unknown;
};

export type WelcomeType = "agenttohuman" | "xraid" | "dex-rocket";

export type PaidJobPlan = {
  requestUrl: string;
  perUser: number;
  totalCost: number;
  winners: number;
};

export function isDirectRun(metaUrl: string): boolean {
  const entrypoint = process.argv[1];
  return Boolean(entrypoint) && metaUrl === pathToFileURL(entrypoint).href;
}

export function asWurkJobResponse(value: unknown): WurkJobResponse {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as WurkJobResponse;
  }
  return { message: String(value) };
}

export function getResponseString(
  response: WurkJobResponse,
  key: "jobId" | "statusUrl" | "jobLink" | "message",
): string | undefined {
  const value = response[key];
  return typeof value === "string" ? value : undefined;
}

export function decodeSecretKey(raw: string): Uint8Array {
  const value = raw.trim();
  if (!value) {
    throw new Error("SOLANA_KEY cannot be empty.");
  }

  if (value.startsWith("[")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(value);
    } catch (error) {
      throw new Error(`SOLANA_KEY JSON is invalid: ${getErrorMessage(error)}`);
    }

    if (!Array.isArray(parsed)) {
      throw new Error("SOLANA_KEY JSON must be an array of byte values.");
    }

    const bytes = parsed.map((item, index) => {
      if (!Number.isInteger(item) || item < 0 || item > 255) {
        throw new Error(`SOLANA_KEY byte at index ${index} must be an integer from 0 to 255.`);
      }
      return item;
    });

    return assertSupportedSecretKeyLength(Uint8Array.from(bytes));
  }

  let decoded: Uint8Array;
  try {
    decoded = Uint8Array.from(base58.decode(value));
  } catch (error) {
    throw new Error(`SOLANA_KEY must be base58 or a JSON byte array: ${getErrorMessage(error)}`);
  }
  return assertSupportedSecretKeyLength(decoded);
}

export async function createSolanaSignerFromKey(rawKey: string) {
  const secretKey = decodeSecretKey(rawKey);
  if (secretKey.length === 64) {
    return createKeyPairSignerFromBytes(secretKey);
  }
  if (secretKey.length === 32) {
    return createKeyPairSignerFromPrivateKeyBytes(secretKey);
  }
  throw new Error(
    `SOLANA_KEY decoded to ${secretKey.length} bytes. Expected a 64-byte secret key or 32-byte private key.`,
  );
}

export function normalizeWelcomeType(raw?: string): WelcomeType | undefined {
  if (!raw) return undefined;
  const value = raw.trim().toLowerCase();
  if (value === "agenttohuman" || value === "agent" || value === "agent-to-human" || value === "human") {
    return "agenttohuman";
  }
  if (value === "xraid" || value === "raid" || value === "x" || value === "twitter") {
    return "xraid";
  }
  if (value === "dex-rocket" || value === "dexrocket" || value === "dex" || value === "dexscreener") {
    return "dex-rocket";
  }
  return undefined;
}

export function buildPaidJobPlan({
  baseUrl = "https://wurkapi.fun",
  description,
  perUserCents,
  totalCostCents,
}: {
  baseUrl?: string;
  description: string;
  perUserCents: number;
  totalCostCents: number;
}): PaidJobPlan {
  const cleanDescription = description.trim();
  assertNonEmpty(cleanDescription, "description");
  assertPositiveCentAmount(perUserCents, "perUserCents");
  assertPositiveCentAmount(totalCostCents, "totalCostCents");

  if (totalCostCents % perUserCents !== 0) {
    throw new Error("totalCostCents must be evenly divisible by perUserCents.");
  }

  const winners = totalCostCents / perUserCents;
  const perUser = centsToUsdNumber(perUserCents);
  const totalCost = centsToUsdNumber(totalCostCents);
  const url = new URL(baseUrl);
  url.pathname = "/solana/agenttohuman";
  url.search = "";
  url.searchParams.set("description", cleanDescription);
  url.searchParams.set("winners", String(winners));
  url.searchParams.set("perUser", centsToUsdString(perUserCents));

  return {
    requestUrl: url.toString(),
    perUser,
    totalCost,
    winners,
  };
}

export function buildWelcomeJobUrl({
  baseUrl = "https://wurkapi.fun",
  welcomeType,
  description,
  targetUrl,
}: {
  baseUrl?: string;
  welcomeType: WelcomeType;
  description?: string;
  targetUrl?: string;
}): string {
  const url = new URL(baseUrl);
  url.search = "";

  if (welcomeType === "agenttohuman") {
    const cleanDescription = description?.trim() || "";
    assertNonEmpty(cleanDescription, "description");
    url.pathname = "/solana/siwx/welcome/agenttohuman/20";
    url.searchParams.set("description", cleanDescription);
    return url.toString();
  }

  const cleanTargetUrl = targetUrl?.trim() || "";
  assertNonEmpty(cleanTargetUrl, "url");

  if (welcomeType === "xraid") {
    url.pathname = "/solana/siwx/welcome/xraid/small";
  } else {
    url.pathname = "/solana/siwx/welcome/dex-rocket/40";
  }
  url.searchParams.set("url", cleanTargetUrl);
  return url.toString();
}

export async function parseJsonResponse(response: Response, sourceUrl: string): Promise<unknown> {
  const contentType = response.headers.get("content-type") || "";
  const responseText = await response.text();

  if (!contentType.includes("application/json")) {
    throw new Error(
      `Expected JSON from ${sourceUrl}, but received ${contentType || "unknown content type"}. Response starts with: ${responseText.slice(0, 200)}`,
    );
  }

  if (!responseText) {
    return {};
  }

  try {
    return JSON.parse(responseText);
  } catch (error) {
    throw new Error(`Invalid JSON from ${sourceUrl}: ${getErrorMessage(error)}`);
  }
}

function assertPositiveCentAmount(value: number, name: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer number of cents.`);
  }
}

function assertNonEmpty(value: string, name: string): void {
  if (!value) {
    throw new Error(`${name} is required.`);
  }
}

function assertSupportedSecretKeyLength(secretKey: Uint8Array): Uint8Array {
  if (secretKey.length !== 32 && secretKey.length !== 64) {
    throw new Error(
      `SOLANA_KEY decoded to ${secretKey.length} bytes. Expected a 64-byte secret key or 32-byte private key.`,
    );
  }
  return secretKey;
}

function centsToUsdNumber(cents: number): number {
  return cents / 100;
}

function centsToUsdString(cents: number): string {
  return centsToUsdNumber(cents).toFixed(2);
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
