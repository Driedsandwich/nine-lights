# Nine Lights web app

This directory is the adapted `fullstack-web` output of `create-qorechain-dapp@0.14.0`. Its Vite entry point, React mount and TypeScript configuration follow that scaffold. The root [README](../../README.md) records the exact generation command, credits, local commands and deployment instructions.

- `src/App.tsx` renders play, receipt and public replay views.
- `src/puzzle.ts` defines the grid and flip rule.
- `src/qorex.ts` encodes the native self-send and requests QoreX approval.
- `src/diana.ts` loads Diana blocks and transaction history and recognizes verified moves.
- `tests/` runs the production build against simulated QoreX and Diana REST responses.
