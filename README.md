# Nine Lights

Nine Lights is a three-move puzzle for the Build Before Q-Day **Quantum Pass** category. Every accepted move is a separate QoreX-approved native transaction on `qorechain-diana`. The grid is rebuilt from Diana receipts, and a solved board can be replayed in any browser as long as the public Diana node still serves those blocks.

## Play

1. Open [the app](https://driedsandwich.github.io/nine-lights/) and connect QoreX with Diana selected. Fund a dedicated testnet account with the faucet using its native `qor1…` address. On a phone, switch to testnet and open the public HTTPS app URL in QoreX’s dApp browser. [QoreX testnet settings](https://docs.qorechain.io/qorex/testnet-features/#how-to-reach-the-testnet-in-qorex) · [Diana faucet](https://dashboard.qorechain.io/faucet) · [QoreX mobile browser](https://docs.qorechain.io/qorex/dapp-browser/)
2. Select a tile, then choose **Sign move**. Review the memo and the 1 uqor native self-send in QoreX. The wallet shows the fee before you approve. A fresh account may incur a separate, one-time post-quantum key registration transaction and fee. [QoreX native signing](https://docs.qorechain.io/qorex/dapp-integration/#send-a-qorechain-transaction-signandbroadcast)
3. Each move flips the selected tile and its orthogonal neighbors. When all nine lights are dark after move three, choose **Share solved board**. The recipient can step backward and forward through the verified history without a wallet.

If indexing takes longer than the automatic check, choose **Check chain**. Reconnecting from the same browser resumes its latest attempt for that account. For independent proof, open a move receipt in the explorer and select **Testnet**. [Explorer](https://docs.qorechain.io/dashboard/explorer/) · [How to check hybrid verification](https://docs.qorechain.io/build-before-qday/key-binding/#was-my-transaction-hybrid-signed)

## Scaffold and local commands

The recovered official full-stack web scaffold is in `apps/web`. The earlier scaffold build ran this exact command from its repository root. Nine Lights adapts the scaffold’s Vite, React, TypeScript and QoreX panel structure. [QoreChain kits](https://build.qorechain.io/kits) · [Builder FAQ](https://build.qorechain.io/faq#categories-scoring-and-rules)

```sh
npx --yes create-qorechain-dapp@0.14.0 apps/web --template fullstack-web --network testnet --package-manager npm --yes --no-install
```

Run from this repo’s root with Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Vite prints the local URL, normally `http://localhost:5173/`. Use these commands for the production build and wallet simulation.

```sh
npx playwright install chromium --only-shell
npm run build
npm run test:e2e
```

## Publish the Diana app

The fest Prizes page asks for a testnet deployment. The official fest overview describes Quantum Pass as a small app that sends a hybrid transaction and reads it back. The FAQ calls out the generated app, its QoreX connection and its testnet transaction. The native Hybrid Inspector walkthrough uses a self-send and the chain’s Bank module. Our interpretation is to publish the app at a public HTTPS URL and execute and verify the puzzle’s real moves on Diana. The category text does not explicitly define deployment for a native app. [Quantum Pass requirements](https://build.qorechain.io/prizes#quantum-pass) · [Fest overview](https://docs.qorechain.io/build-before-qday/overview/) · [Builder FAQ](https://build.qorechain.io/faq) · [Hybrid Inspector](https://docs.qorechain.io/build-before-qday/workshop-1/apps/hybrid-inspector/)

1. Push the contents of this directory to the public GitHub repository. In **Settings → Pages**, select **GitHub Actions** as the source. Run **Publish Nine Lights** from the Actions tab or push to `main`. The workflow uploads `apps/web/dist/`. The Vite base is `./`, and replay links use query parameters on the same page, so a repository subpath works. [GitHub Pages custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) · [Vite on GitHub Pages](https://vite.dev/guide/static-deploy.html#github-pages)
2. Open the new Pages URL in QoreX on Diana. If recording the submission, solve with **A1 → B2 → C2**, approving separately and waiting for each receipt. Then open the replay link in a fresh browser. On mobile, open the URL inside QoreX or use **Open in QoreX** from the hosted home page. [QoreX mobile browse links](https://docs.qorechain.io/qorex/dapp-integration/#open-a-page-in-the-app-browse)
3. Fill in the submission evidence below and enter your native signing address under **Testnet addresses** on the fest project page. Press **Check again**. Use [the 2:20 video script](docs/VIDEO_SCRIPT.md) and [media/cover.png](media/cover.png). Select the AI-native option and include [AI_USAGE.md](AI_USAGE.md). [Builder FAQ](https://build.qorechain.io/faq#project-page-declared-and-verified) · [Fest rules](https://build.qorechain.io/rules)

| Submission evidence | Value |
| --- | --- |
| Public GitHub repository | https://github.com/Driedsandwich/nine-lights |
| Public HTTPS app URL | https://driedsandwich.github.io/nine-lights/ |
| Diana signing address used for all three moves | Pending a real QoreX playthrough |
| Verified move hashes | Pending a real QoreX playthrough |
| Public solved-board replay | Pending a real QoreX playthrough |
| Demo video URL | Pending recording of the real playthrough |

The web app uses the chain’s native Bank module. It has no custom contract or credential-bearing CLI. Pages publishes static files and QoreX handles approval, key custody and broadcast. Only the player’s public address, attempt ID, block heights and receipt references appear in app storage or replay links.

## Credits and license

- QoreChain’s `create-qorechain-dapp@0.14.0` **fullstack-web** template and the recovered Quantum Pass Starter scaffold. The root manifest records the actual scaffolder and `apps/web/public/LICENSE.template` preserves its license. The base template used the QoreChain SDK. Nine Lights uses the documented REST endpoint and the injected wallet directly. [Template](https://github.com/qorechain/qorechain-sdk/tree/main/cli) · [QoreChain SDK](https://docs.qorechain.io/sdk/overview/)
- QoreX and `@qorechain/qorex-types` for provider detection, documented signing types and the Diana chain identifier. [QoreX Integrations](https://docs.qorechain.io/developer-tools/qorex-integrations/)
- `cosmjs-types` for the Cosmos Bank `MsgSend` protobuf codec. [CosmJS types](https://github.com/cosmos/cosmjs-types)
- React and React DOM for rendering, and `@types/react` and `@types/react-dom` for TypeScript declarations. [React](https://react.dev/) · [DefinitelyTyped](https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types)
- TypeScript, Vite and `@vitejs/plugin-react` for checking and building the app. [TypeScript](https://www.typescriptlang.org/) · [Vite](https://vite.dev/) · [Vite React plugin](https://github.com/vitejs/vite-plugin-react)
- Playwright Test for wallet and REST fixtures, responsive browser checks, screenshots and cover capture. [Playwright](https://playwright.dev/)
- GitHub Actions workflow uses `checkout`, `setup-node`, `upload-pages-artifact` and `deploy-pages`. [Checkout](https://github.com/actions/checkout) · [Setup Node](https://github.com/actions/setup-node) · [Upload Pages artifact](https://github.com/actions/upload-pages-artifact) · [Deploy Pages](https://github.com/actions/deploy-pages)

Nine Lights is released under the [MIT license](LICENSE). The lockfile records transitive dependencies. The production build includes project and template licenses and Vite’s bundled dependency notices.

[Build evidence and APIs](NOTES.md) · [Threat model](docs/THREAT_MODEL.md) · [Media and capture commands](media/README.md)
