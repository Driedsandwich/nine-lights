import { hasCapability, type QorexNativeProvider } from "@qorechain/qorex-types";
import { MsgSend } from "cosmjs-types/cosmos/bank/v1beta1/tx";

import { CHAIN_ID, isNativeAddress, moveMemo, SEND_TYPE, type Run } from "./diana";
import type { Tile } from "./puzzle";

function nativeProvider(): QorexNativeProvider {
  const native = window.qorex?.native;
  if (!native) {
    throw new Error("Open this page in the QoreX mobile dApp browser or install the QoreX extension.");
  }
  if (typeof native.signAndBroadcast !== "function" ||
      (native.capabilities?.length && !hasCapability(native, "signAndBroadcast"))) {
    throw new Error("Update QoreX to use native transaction signing.");
  }
  return native;
}

export async function connectQorex(): Promise<string> {
  const native = nativeProvider();
  await native.enable(CHAIN_ID);
  const { bech32Address } = await native.getKey(CHAIN_ID);
  if (!isNativeAddress(bech32Address)) throw new Error("QoreX did not return a native qor1 address.");
  return bech32Address;
}

export async function prepareMove(run: Run, ordinal: number, tile: Tile) {
  const native = nativeProvider();
  const { bech32Address } = await native.getKey(CHAIN_ID);
  if (bech32Address !== run.address) throw new Error("The active QoreX account changed. Reconnect before signing.");
  const message = MsgSend.encode({
    fromAddress: run.address,
    toAddress: run.address,
    amount: [{ denom: "uqor", amount: "1" }],
  }).finish();
  return () => native.signAndBroadcast({
    chainId: CHAIN_ID,
    messages: [{ typeUrl: SEND_TYPE, value: Array.from(message) }],
    memo: moveMemo(run, ordinal, tile),
  });
}

export function walletCode(error: unknown): number | undefined {
  const details = error as { code?: number } | undefined;
  return details?.code;
}

export function errorText(error: unknown): string {
  const details = error as { code?: number; reason?: string; data?: { reason?: string }; message?: string } | null;
  const message = details?.message ?? (typeof error === "string" ? error : "The request failed.");
  if (details?.code === 4001) return "The QoreX request was declined.";
  if (details?.reason === "pqc-key-missing" || details?.data?.reason === "pqc-key-missing" || /pqc-key-missing/i.test(message)) {
    return "Fund your Diana account and make a native send inside QoreX to register its ML-DSA key, then try again.";
  }
  return message;
}
