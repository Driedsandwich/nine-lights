import { QORECHAIN_TESTNET_CHAIN_ID } from "@qorechain/qorex-types";

import { isTile, MOVE_LIMIT, type Tile } from "./puzzle";

export const CHAIN_ID = QORECHAIN_TESTNET_CHAIN_ID;
const REST = "https://api-testnet.qore.host";
const TX_PATH = "/cosmos/tx/v1beta1/txs";
export const SEND_TYPE = "/cosmos.bank.v1beta1.MsgSend";
const ADDRESS = /^qor1[023456789acdefghjklmnpqrstuvwxyz]{38}$/;
const RUN_ID = /^[0-9a-f]{32}$/;
const HASH = /^[0-9a-fA-F]{64}$/;

export type Run = { address: string; id: string; from: number };
export type Replay = Run & { through: number };
export type Pending = { ordinal: number; hash?: string };
export type Attempt = { run: Run; pending?: Pending };
export type Move = { ordinal: number; tile: Tile; hash: string; height: number };

type Header = { chain_id: string; height: string };
type Extension = { "@type": string; algorithm_id?: string | number; pqc_signature?: string };
type Tx = {
  body?: {
    memo?: string;
    extension_options?: Extension[];
    non_critical_extension_options?: Extension[];
    messages?: { "@type": string; from_address?: string; to_address?: string; amount?: { amount: string; denom: string }[] }[];
  };
};
type Receipt = {
  code: number;
  height: string;
  txhash: string;
  events?: { type: string; attributes?: { key: string; value: string }[] }[];
};
type History = { txs: Tx[]; tx_responses: Receipt[]; total: string };

export function isNativeAddress(value: string): boolean {
  return ADDRESS.test(value);
}

export function nativeHash(value: unknown): string | undefined {
  return typeof value === "string" && HASH.test(value) ? value.toUpperCase() : undefined;
}

function height(value: unknown): number {
  if (typeof value !== "number" && typeof value !== "string") return 0;
  if (!/^[1-9][0-9]*$/.test(String(value))) return 0;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : 0;
}

export function readReplay(url: URL): Replay | null | undefined {
  if (!url.searchParams.has("replay")) return undefined;
  const address = url.searchParams.get("replay") ?? "";
  const id = url.searchParams.get("run") ?? "";
  const from = height(url.searchParams.get("from"));
  const through = height(url.searchParams.get("through"));
  return isNativeAddress(address) && RUN_ID.test(id) && from && through >= from
    ? { address, id, from, through }
    : null;
}

export function shareUrl(run: Run, through: number): string {
  const url = new URL(window.location.pathname, window.location.origin);
  url.search = new URLSearchParams({
    replay: run.address, run: run.id, from: String(run.from), through: String(through),
  }).toString();
  return url.href;
}

export function moveMemo(run: Run, ordinal: number, tile: Tile): string {
  return `Nine Lights v1 | ${run.id} | move ${ordinal} | tile ${tile}`;
}

async function readJson<T>(path: string, missingAllowed = false): Promise<T | null> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(REST + path, { signal: controller.signal, cache: "no-store" });
    if (missingAllowed && response.status === 404) return null;
    if (!response.ok) throw new Error(`Diana REST returned HTTP ${response.status}.`);
    return await response.json() as T;
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function latestHeight(): Promise<number> {
  const payload = await readJson<{ sdk_block?: { header?: Header }; block?: { header?: Header } }>(
    "/cosmos/base/tendermint/v1beta1/blocks/latest",
  );
  const header = payload?.sdk_block?.header ?? payload?.block?.header;
  const current = height(header?.height);
  if (header?.chain_id !== CHAIN_ID || !current) {
    throw new Error("The REST endpoint did not report a Diana block.");
  }
  return current;
}

export async function createRun(address: string): Promise<Run> {
  const from = await latestHeight();
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return { address, id, from };
}

function storageKey(address: string): string {
  return `nine-lights/v1/${address}`;
}

export function loadAttempt(address: string): Attempt | undefined {
  try {
    const entry = JSON.parse(localStorage.getItem(storageKey(address)) ?? "null") as Attempt | null;
    if (!entry || entry.run.address !== address || !RUN_ID.test(entry.run.id) || !height(entry.run.from)) {
      return undefined;
    }
    const pending = entry.pending;
    if (pending && (!Number.isInteger(pending.ordinal) || pending.ordinal < 1 || pending.ordinal > MOVE_LIMIT ||
      (pending.hash !== undefined && !nativeHash(pending.hash)))) return { run: entry.run };
    return entry;
  } catch {
    return undefined;
  }
}

export function saveAttempt(attempt: Attempt): void {
  try {
    localStorage.setItem(storageKey(attempt.run.address), JSON.stringify(attempt));
  } catch {
    // Play can continue in memory if the browser blocks local storage.
  }
}

function verified(receipt: Receipt, address: string): boolean {
  return !!receipt.events?.some((event) => event.type === "pqc_hybrid_verify" &&
    event.attributes?.some(({ key, value }) => key === "status" && value === "verified") &&
    event.attributes.some(({ key, value }) => key === "address" && value === address));
}

function hasMlDsa87(tx: Tx): boolean {
  const extensions = [...(tx.body?.extension_options ?? []), ...(tx.body?.non_critical_extension_options ?? [])];
  const signature = extensions.find((extension) =>
    extension["@type"] === "/qorechain.pqc.v1.PQCHybridSignature" && String(extension.algorithm_id) === "1",
  )?.pqc_signature;
  if (!signature || signature.length !== 6172) return false;
  try {
    return atob(signature).length === 4627;
  } catch {
    return false;
  }
}

function parseMove(tx: Tx, receipt: Receipt, run: Run, through: number): Move | undefined {
  const block = height(receipt.height);
  const hash = nativeHash(receipt.txhash);
  if (receipt.code !== 0 || block < run.from || block > through || !hash) return;
  const fields = tx.body?.memo?.match(/^Nine Lights v1 \| ([0-9a-f]{32}) \| move ([1-3]) \| tile ([ABC][123])$/);
  if (!fields || fields[1] !== run.id || !isTile(fields[3])) return;
  const message = tx.body?.messages?.[0];
  if (tx.body?.messages?.length !== 1 ||
      message?.["@type"] !== SEND_TYPE ||
      message.from_address !== run.address || message.to_address !== run.address ||
      message.amount?.length !== 1 ||
      message.amount[0].denom !== "uqor" || message.amount[0].amount !== "1" ||
      !verified(receipt, run.address) || !hasMlDsa87(tx)) return;
  return { ordinal: Number(fields[2]), tile: fields[3], hash, height: block };
}

export async function readMoves(run: Run, through?: number): Promise<Move[]> {
  const end = through ?? await latestHeight();
  if (end < run.from) throw new Error("Diana has not reached this puzzle’s starting block.");
  const moves: Move[] = [];
  const limit = 30;
  const query = `message.sender='${run.address}' AND message.action='${SEND_TYPE}' AND tx.height>=${run.from} AND tx.height<=${end}`;

  for (let page = 1; page <= 20; page++) {
    const params = new URLSearchParams({ query, order_by: "ORDER_BY_ASC", page: String(page), limit: String(limit) });
    const result = await readJson<History>(`${TX_PATH}?${params}`);
    if (!result || !Array.isArray(result.txs) || !Array.isArray(result.tx_responses) ||
      result.txs.length !== result.tx_responses.length) {
      throw new Error("Diana returned an incomplete transaction history.");
    }
    for (let index = 0; index < result.txs.length; index++) {
      const move = parseMove(result.txs[index], result.tx_responses[index], run, end);
      if (move?.ordinal !== moves.length + 1 || moves.some(({ hash }) => hash === move.hash)) continue;
      moves.push(move);
      if (moves.length === MOVE_LIMIT) return moves;
    }
    if (result.txs.length < limit || (Number(result.total) > 0 && page * limit >= Number(result.total))) return moves;
  }
  throw new Error("This address has too many transactions in the selected block range.");
}

export async function pendingFailure(run: Run, pending: Pending): Promise<string | undefined> {
  if (!pending.hash) return;
  const result = await readJson<{ tx?: Tx; tx_response?: Receipt }>(`${TX_PATH}/${pending.hash}`, true);
  const receipt = result?.tx_response;
  if (!receipt || nativeHash(receipt.txhash) !== pending.hash || !height(receipt.height)) return;
  if (receipt.code !== 0) return `Diana rejected the move (code ${receipt.code}).`;
  if (!parseMove(result?.tx ?? {}, receipt, run, height(receipt.height))) {
    return "This transaction did not contain a verified Nine Lights move.";
  }
}

export function explorerUrl(hash: string): string {
  return `https://explore.qore.network/tx/${hash}`;
}
