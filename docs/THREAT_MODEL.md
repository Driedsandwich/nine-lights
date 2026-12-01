# Nine Lights threat model

## What the app protects

A solved-board link attributes three ordered moves to a public Diana account. An attacker should not be able to claim that account played simply by changing the URL, sending funds to the address, copying a memo from another run, forging local browser state, or providing a successful wallet callback with no matching hybrid receipt.

Only the public address, attempt ID and block range travel in a replay link. The replay page queries Diana directly and recomputes the grid. The site requests approvals through QoreX. It never receives signing credentials.

## Controls

| Scenario | Control |
| --- | --- |
| A URL claims a solved board | The URL is a lookup. The app validates its shape, loads the sender’s Diana history, and derives the board by applying moves 1, 2 and 3 in chain order. A board is solved only when the final grid is dark. |
| Someone copies the memo or sends to the player | A move must be a successful transaction containing precisely one native Bank `MsgSend` with the identified player as both sender and recipient and precisely 1 uqor. The version, attempt ID, ordinal and tile also have to match. |
| A wallet claims success or returns a classical send | The chain receipt must have code 0, a `pqc_hybrid_verify` event with `status=verified` for the player, and a correctly sized ML-DSA-87 hybrid extension. A wallet callback can provide a candidate hash. It cannot change the board on its own. |
| Old history, duplicates or index lag | Attempts use independent random public IDs and begin at a recorded block. Move ordinals and hashes prevent duplicate board changes. A shared link fixes the upper bound to the final move’s block. The UI waits for indexed, verified history. An uncertain send blocks another move for that attempt until a receipt can resolve it. |
| Wrong network or account | Every wallet request uses `qorechain-diana` and the REST origin is fixed to Diana. The UI reads the active `qor1` address again before signing and clears the connection on the documented extension account-change event. |
| Unintended send | Tile selection only highlights a tile. The separate sign button requests one self-send. QoreX displays the decoded message, memo, amount and fee before approval. The player pays network fees. First use on a fresh account can incur a separate key-registration fee. |

[QoreX approval and signing API](https://docs.qorechain.io/qorex/dapp-integration/#send-a-qorechain-transaction-signandbroadcast) · [QoreChain key binding and proof](https://docs.qorechain.io/build-before-qday/key-binding/)

## Why the post-quantum signature matters

A sufficiently capable quantum computer could use Shor’s algorithm against the elliptic-curve discrete logarithm problem underlying secp256k1. A recorded classical public key could then help an attacker derive a classical signing key and impersonate the account. Diana’s native hybrid path requires authorization from the registered post-quantum key as well. ML-DSA-87 uses a different hardness assumption. Breaking secp256k1 alone would therefore be insufficient to forge a move for a properly registered account under hybrid enforcement. At bootstrap, key registration can be a separate classical-only action. It is excluded from puzzle moves. [QoreChain post-quantum security](https://docs.qorechain.io/architecture/post-quantum-security/#hybrid-signatures) · [NIST FIPS 204](https://csrc.nist.gov/pubs/fips/204/final)

## Trust and limits

The browser trusts the HTTPS host to deliver the intended app and Diana REST to report the indexed validator result accurately. It checks the record format and validator event. Full consensus verification would require a separately trusted node or light client. Pruning, fair-use limits and temporary downtime can make receipts unavailable. Fresh attempts use a recent start height to avoid searching very old history, and a query stops after at most 600 matching bank transactions. [Builder FAQ on endpoint history and browser access](https://build.qorechain.io/faq#testnet-faucet-and-addresses)

The wallet, its OS and the human approval screen are in the trust boundary. A compromised wallet or site, an approved wrong transaction, or a copied puzzle solution remains possible. Multiple tabs may pay to submit competing transactions at the same ordinal. The first valid entry in chain order is used. A replay proves the recorded moves and result, and it makes the address, moves and transaction timing public. It gives no evidence of the player’s identity or how they found the solution.
