# Submission media

- [cover.png](cover.png) is the 1600×900 featured image rendered from [cover.html](cover.html).
- [01-puzzle.png](01-puzzle.png), [02-verified-move.png](02-verified-move.png), [03-solved.png](03-solved.png), [04-public-replay.png](04-public-replay.png) and [05-mobile.png](05-mobile.png) are 1440×810 Playwright captures. The mobile image frames a phone-sized browser screenshot inside a 16:9 canvas. The receipt, replay and mobile frames use a labeled simulation of QoreX and the chain. Their addresses and hashes are fixture data.

From the repository root, after installing dependencies and Chromium, run the following.

```sh
CAPTURE_MEDIA=1 npm run test:e2e
npm run media:cover
```
