export const ADDRESS = "qor1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq";
export const CHAIN = "qorechain-diana";
export const MSG_SEND = "/cosmos.bank.v1beta1.MsgSend";

export function chainMove({
  memo, number, hash = number.toString(16).padStart(64, "0"), code = 0, verified = true,
  from = ADDRESS, to = ADDRESS, amount = "1", signer = ADDRESS, extension = verified,
}) {
  return {
    tx: { body: {
      memo,
      messages: [{ "@type": MSG_SEND, from_address: from, to_address: to, amount: [{ denom: "uqor", amount }] }],
      extension_options: extension ? [{
        "@type": "/qorechain.pqc.v1.PQCHybridSignature",
        algorithm_id: 1,
        pqc_signature: Buffer.alloc(4627).toString("base64"),
      }] : [],
    } },
    tx_response: {
      code, height: String(11061000 + number), txhash: hash,
      events: verified ? [{
        type: "pqc_hybrid_verify",
        attributes: [{ key: "address", value: signer }, { key: "status", value: "verified" }],
      }] : [],
    },
  };
}

export async function stubDiana(page, ledger, { waitForIndex, queries } = {}) {
  await page.route("https://api-testnet.qore.host/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    function answer(json, status = 200) {
      return route.fulfill({ json, status, headers: { "access-control-allow-origin": "*" } });
    }
    if (path.endsWith("/blocks/latest")) {
      return answer({ sdk_block: { header: { chain_id: CHAIN, height: "11061050" } } });
    }
    if (path.endsWith("/txs")) {
      const query = url.searchParams.get("query");
      queries?.push(query);
      const bounds = query.match(/tx\.height>=(\d+) AND tx\.height<=(\d+)/);
      if (!bounds || !query.includes(`message.sender='${ADDRESS}'`) ||
        !query.includes(`message.action='${MSG_SEND}'`) ||
        url.searchParams.get("order_by") !== "ORDER_BY_ASC") return answer({}, 400);
      const from = Number(bounds[1]);
      const through = Number(bounds[2]);
      const limit = Number(url.searchParams.get("limit"));
      const pageNumber = Number(url.searchParams.get("page"));
      const matched = ledger.filter(({ tx_response }) => {
        const height = Number(tx_response.height);
        return height >= from && height <= through && !waitForIndex?.has(tx_response.txhash);
      }).sort((a, b) => Number(a.tx_response.height) - Number(b.tx_response.height));
      const entries = matched.slice((pageNumber - 1) * limit, pageNumber * limit);
      return answer({
        txs: entries.map(({ tx }) => tx),
        tx_responses: entries.map(({ tx_response }) => tx_response),
        total: String(matched.length),
      });
    }
    const entry = ledger.find(({ tx_response }) => path.endsWith(`/${tx_response.txhash}`));
    return entry ? answer(entry) : answer({ code: 5, message: "transaction not found" }, 404);
  });
}

export async function stubWallet(page, send) {
  await page.exposeFunction("walletSend", send);
  await page.addInitScript(({ ADDRESS, CHAIN }) => {
    window.qorexCalls = [];
    window.qorex = { native: {
      capabilities: ["signAndBroadcast"],
      enable: async (chainId) => {
        window.qorexCalls.push(["enable", chainId]);
        if (chainId !== CHAIN) throw new Error("Unexpected network");
      },
      getKey: async (chainId) => {
        window.qorexCalls.push(["getKey", chainId]);
        if (chainId !== CHAIN) throw new Error("Unexpected network");
        return { bech32Address: window.fixtureAddress ?? ADDRESS };
      },
      signAndBroadcast: async (request) => {
        window.qorexCalls.push(["signAndBroadcast", request.chainId]);
        const result = await window.walletSend(request);
        if (result.reject) throw Object.assign(new Error("Declined"), { code: 4001 });
        if (result.interrupted) throw new Error("Wallet connection interrupted");
        return result;
      },
    } };
  }, { ADDRESS, CHAIN });
}
