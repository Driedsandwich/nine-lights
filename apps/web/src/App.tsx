import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import {
  createRun, explorerUrl, loadAttempt, nativeHash, pendingFailure, readMoves, readReplay, saveAttempt, shareUrl,
  type Attempt, type Move, type Replay as ReplayRequest,
} from "./diana";
import { boardFrom, MOVE_LIMIT, TILES, type Tile } from "./puzzle";
import { connectQorex, errorText, prepareMove, walletCode } from "./qorex";
import "./styles.css";

const page = new URL(window.location.href);
const cleanUrl = page.pathname;
const qorexLink = page.protocol === "https:" && !page.port && page.hostname.includes(".")
  ? `https://link.qore.network/browse?url=${encodeURIComponent(new URL(cleanUrl, page.origin).href)}`
  : undefined;

function Board({ board, selected, onSelect, disabled = false }: {
  board: number; selected?: Tile; onSelect?: (tile: Tile) => void; disabled?: boolean;
}) {
  const lit = TILES.filter((_, index) => board & (1 << index)).length;
  return (
    <section className="console" aria-label="Nine Lights board">
      <div className="console-head">
        <span>Light grid</span>
        <span className="counter" aria-live="polite"><i className={lit ? "amber-dot" : "mint-dot"} /> {lit} / 9 lit</span>
      </div>
      <div className="grid-wrap">
        <div className="columns" aria-hidden="true"><span>1</span><span>2</span><span>3</span></div>
        <div className="rows" aria-hidden="true"><span>A</span><span>B</span><span>C</span></div>
        <div className="board" role="group" aria-label="Tiles">
          {TILES.map((tile, index) => {
            const on = !!(board & (1 << index));
            const label = `Tile ${tile}, ${on ? "lit" : "dark"}`;
            const className = `tile ${on ? "lit" : "dark"} ${selected === tile ? "selected" : ""}`;
            const face = <><span className="tile-label" aria-hidden="true">{tile}</span><span className="lamp" aria-hidden="true" /></>;
            return onSelect
              ? <button key={tile} className={className} type="button" aria-label={label} aria-pressed={selected === tile}
                  disabled={disabled} onClick={() => onSelect(tile)}>{face}</button>
              : <div key={tile} className={className} role="img" aria-label={label}>{face}</div>;
          })}
        </div>
      </div>
      <div className="console-foot"><span><i className="amber-dot" /> Lit</span><span><i className="off-dot" /> Dark</span></div>
    </section>
  );
}

function Receipts({ moves, visible = moves.length }: { moves: Move[]; visible?: number }) {
  return (
    <section className="receipts" aria-labelledby="receipts-heading">
      <div className="receipt-heading">
        <h2 id="receipts-heading">Move receipts</h2>
        <span>{moves.length} / {MOVE_LIMIT} verified</span>
      </div>
      <ol>
        {Array.from({ length: MOVE_LIMIT }, (_, index) => {
          const move = moves[index];
          return (
            <li key={index} className={index < visible ? "revealed" : ""}>
              <span className="step-number">{String(index + 1).padStart(2, "0")}</span>
              {move ? (
                <><span>Tile <strong>{move.tile}</strong></span>
                  <a href={explorerUrl(move.hash)} target="_blank" rel="noreferrer"
                    aria-label={`Move ${index + 1} transaction in explorer (select Testnet)`}>
                    {move.hash.slice(0, 8)}… <span aria-hidden="true">↗</span>
                  </a></>
              ) : <span>Awaiting move</span>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Layout({ heading, description, board, moves, panel, tag, visible }: {
  heading: string; description: string; board: ReactNode; moves: Move[]; panel: ReactNode; tag: string; visible?: number;
}) {
  return (
    <main className="workspace" id="main">
      <div className="left">
        <div className="intro">
          <div className="kicker"><span /> {tag}</div>
          <h1>{heading}</h1>
          <p>{description}</p>
        </div>
        <div className="controls">{panel}</div>
      </div>
      {board}
      <Receipts moves={moves} visible={visible} />
    </main>
  );
}

function Play() {
  const [wallet, setWallet] = useState("");
  const [attempt, setAttempt] = useState<Attempt>();
  const [moves, setMoves] = useState<Move[]>([]);
  const [selected, setSelected] = useState<Tile>();
  const [working, setWorking] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [showLink, setShowLink] = useState(false);
  const [copied, setCopied] = useState(false);
  const busy = useRef(false);
  const connection = useRef(0);

  useEffect(() => {
    function disconnect() {
      connection.current += 1;
      setWallet("");
      setAttempt(undefined);
      setMoves([]);
      setSelected(undefined);
      setShowLink(false);
      setCopied(false);
      setNotice("QoreX changed accounts or networks. Reconnect to continue.");
    }
    window.addEventListener("qorex_keystorechange", disconnect);
    return () => window.removeEventListener("qorex_keystorechange", disconnect);
  }, []);

  function update(next: Attempt) {
    saveAttempt(next);
    setAttempt(next);
  }

  function savePendingReply(next: Attempt) {
    const saved = loadAttempt(next.run.address);
    if (!saved || saved.run.id === next.run.id) saveAttempt(next);
  }

  async function perform(text: string, action: (current: () => boolean) => Promise<void>) {
    if (busy.current) return;
    const version = connection.current;
    const current = () => version === connection.current;
    busy.current = true;
    setWorking(text);
    setError("");
    setNotice("");
    try {
      await action(current);
    } catch (cause) {
      if (current()) setError(errorText(cause));
    } finally {
      setWorking("");
      busy.current = false;
    }
  }

  async function sync(next: Attempt, current: () => boolean): Promise<{ history: Move[]; waiting: boolean }> {
    const history = await readMoves(next.run);
    if (current()) setMoves(history);
    let waiting = false;
    if (next.pending) {
      if (history.length >= next.pending.ordinal) {
        savePendingReply({ run: next.run });
        if (current()) {
          setAttempt({ run: next.run });
          setSelected(undefined);
        }
      } else {
        const failure = await pendingFailure(next.run, next.pending);
        waiting = !failure;
        if (failure) {
          savePendingReply({ run: next.run });
          if (current()) {
            setAttempt({ run: next.run });
            setError(failure);
          }
        }
      }
    }
    return { history, waiting };
  }

  function connect() {
    void perform("Connecting to QoreX…", async (current) => {
      const address = await connectQorex();
      if (!current()) return;
      setWallet(address);
      const next = loadAttempt(address) ?? { run: await createRun(address) };
      if (!current()) return;
      update(next);
      setWorking("Reading Diana history…");
      await sync(next, current);
    });
  }

  function startAgain() {
    void perform("Opening a new attempt…", async (current) => {
      const run = await createRun(wallet);
      if (!current()) return;
      update({ run });
      setMoves([]);
      setSelected(undefined);
      setShowLink(false);
      setCopied(false);
    });
  }

  function refresh() {
    void perform("Reading Diana history…", async (current) => {
      if (attempt) await sync(attempt, current);
    });
  }

  function sign() {
    if (!attempt || !selected || attempt.pending) return;
    void perform("Checking Diana history…", async (current) => {
      const { run } = attempt;
      const { history } = await sync(attempt, current);
      if (!current()) return;
      if (history.length !== moves.length || history.some((move, index) => move.hash !== moves[index]?.hash)) {
        setSelected(undefined);
        setNotice("New history arrived. Review the board and select a tile again.");
        return;
      }
      if (history.length >= MOVE_LIMIT) return;
      const ordinal = history.length + 1;
      const send = await prepareMove(run, ordinal, selected);
      if (!current()) return;
      setWorking("Approve the move in QoreX…");
      let next: Attempt = { run, pending: { ordinal } };
      update(next);
      try {
        const result = await send();
        if (result.code !== 0) {
          savePendingReply({ run });
          if (current()) {
            setAttempt({ run });
            setError(`QoreX returned chain code ${result.code}.`);
          }
          return;
        }
        next = { run, pending: { ordinal, hash: nativeHash(result.txHash) } };
        savePendingReply(next);
        if (current()) setAttempt(next);
      } catch (cause) {
        if ([4001, 4100, 4200, 4902, -32602].includes(walletCode(cause) ?? 0)) {
          savePendingReply({ run });
          if (current()) setAttempt({ run });
        }
        throw cause;
      }

      if (!current()) return;
      setWorking("Waiting for Diana to index the move…");
      for (const delay of [0, 1000, 2000, 3500]) {
        if (delay) await new Promise((resolve) => window.setTimeout(resolve, delay));
        if (!current()) return;
        const { waiting } = await sync(next, current);
        if (!waiting) return;
      }
    });
  }

  async function share() {
    if (!link) return;
    setShowLink(true);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const board = boardFrom(moves.map((move) => move.tile));
  const complete = moves.length === MOVE_LIMIT;
  const solved = complete && board === 0;
  const pending = attempt?.pending;
  const last = moves[moves.length - 1];
  const link = solved && attempt && last ? shareUrl(attempt.run, last.height) : undefined;
  const canSelect = !!wallet && !!attempt && !pending && !complete && !working;

  return <Layout
    tag="Quantum Pass puzzle"
    heading="Turn every light out."
    description="A move flips one tile and its edge neighbors. Find the three moves that leave the whole grid dark."
    moves={moves}
    board={<Board board={board} selected={selected} disabled={!canSelect}
      onSelect={(tile) => setSelected((previous) => previous === tile ? undefined : tile)} />}
    panel={<>
      {!wallet && <>
        <h2>Play on Diana</h2>
        <p>Each move asks QoreX to sign a 1 uqor transfer to your own testnet address. Network fees apply.</p>
        <div className="actions">
          <button className="primary" onClick={connect} disabled={!!working}>Connect QoreX <span aria-hidden="true">↗</span></button>
          {qorexLink && !window.qorex?.native && <a className="secondary" href={qorexLink}>Open in QoreX</a>}
        </div>
      </>}
      {!!wallet && !attempt && <>
        <h2>Wallet connected</h2>
        <p>Start a puzzle when Diana is reachable.</p>
        <button className="primary" onClick={startAgain} disabled={!!working}>Start puzzle</button>
      </>}
      {!!wallet && attempt && !complete && <>
        <h2>{pending ? "Move awaiting verification" : selected ? `Move ${moves.length + 1} · Tile ${selected}` : `Choose tile ${moves.length + 1} of 3`}</h2>
        <p>{pending
          ? "The board updates after Diana reports a verified move. Check for the receipt before signing again."
          : "QoreX will show your 1 uqor self-send and its fee for approval."}</p>
        <div className="actions">
          {pending
            ? <button className="primary" onClick={refresh} disabled={!!working}>Check chain</button>
            : <button className="primary" onClick={sign} disabled={!selected || !!working}>Sign move <span aria-hidden="true">↗</span></button>}
          {!pending && <button className="secondary" onClick={refresh} disabled={!!working}>Refresh history</button>}
        </div>
        {pending?.hash && <a className="address" href={explorerUrl(pending.hash)} target="_blank" rel="noreferrer">Pending hash {pending.hash.slice(0, 12)}… ↗</a>}
        {pending && !working && <button className="secondary restart" onClick={startAgain} disabled={!!working}>Start a new attempt</button>}
      </>}
      {!!wallet && complete && <>
        <h2 className={solved ? "success" : undefined}>{solved ? "All lights out." : "Three moves used."}</h2>
        <p>{solved ? "Three hybrid moves verified by Diana. Share this board so anyone can replay it." : "Some lights are still on. You can try the same board with a fresh set of moves."}</p>
        <div className="actions">
          {link && <button className="primary" onClick={() => void share()} disabled={!!working}>Share solved board <span aria-hidden="true">↗</span></button>}
          <button className={link ? "secondary" : "primary"} onClick={startAgain} disabled={!!working}>Start again</button>
        </div>
        {showLink && link && <label className="share-label">
          {copied ? "Replay link copied" : "Copy this replay link"} <input value={link} readOnly onFocus={(event) => event.target.select()} />
        </label>}
      </>}
      {wallet && <div className="address" title={wallet}><i className="mint-dot" /> {wallet}</div>}
      <div className="feedback" role="status">{working || notice}</div>
      {error && <p className="error" role="alert">{error}</p>}
    </>}
  />;
}

function ReplayView({ request }: { request: ReplayRequest }) {
  const [moves, setMoves] = useState<Move[]>([]);
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState("Reading Diana history…");
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setStatus("Reading Diana history…");
    void readMoves(request, request.through)
      .then((history) => {
        if (!active) return;
        setMoves(history);
        setStep(history.length);
        const solved = history.length === MOVE_LIMIT && boardFrom(history.map((move) => move.tile)) === 0;
        setStatus(solved ? "" : "This link does not point to a solved board within its block range.");
      })
      .catch((cause) => {
        if (active) setStatus(errorText(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [request, retry]);

  const visibleBoard = boardFrom(moves.slice(0, step).map((move) => move.tile));
  const solved = moves.length === MOVE_LIMIT && boardFrom(moves.map((move) => move.tile)) === 0;
  return <Layout
    tag="Public chain replay"
    heading={solved ? "Replay solved board." : "Replay a board."}
    description="Step through the tiles in the order their hybrid-signed moves were recorded on Diana."
    moves={moves}
    visible={step}
    board={<Board board={visibleBoard} />}
    panel={<>
      <h2>{step ? `Move ${step} of ${moves.length} · Tile ${moves[step - 1].tile}` : "Starting grid"}</h2>
      <p className="address" title={request.address}><i className="mint-dot" /> {request.address}</p>
      <div className="actions">
        <button className="secondary" onClick={() => setStep(step - 1)} disabled={step === 0}>Previous</button>
        <button className="primary" onClick={() => setStep(step + 1)} disabled={step >= moves.length}>Next move <span aria-hidden="true">→</span></button>
      </div>
      <div className="actions replay-actions">
        {status && !loading && <button className="secondary" onClick={() => setRetry(retry + 1)}>Check chain</button>}
        <a className="secondary" href={cleanUrl}>Play Nine Lights</a>
      </div>
      {status && <p role="status">{status}</p>}
    </>}
  />;
}

const replay = readReplay(page);

export function App() {
  return (
    <div className="frame">
      <a className="skip" href="#main">Skip to puzzle</a>
      <header className="site-head">
        <a className="wordmark" href={cleanUrl} aria-label="Nine Lights home">
          <span className="brand-icon" aria-hidden="true">{TILES.map((tile) => <i key={tile} />)}</span>
          Nine Lights
        </a>
        <span className="network"><i className="mint-dot" /> Diana testnet</span>
      </header>
      {replay === null
        ? <main className="invalid" id="main"><h1>Invalid replay link</h1>
          <p>Open a complete link copied from a solved board.</p><a className="primary" href={cleanUrl}>Play Nine Lights</a></main>
        : replay ? <ReplayView request={replay} /> : <Play />}
      <footer><span>Nine Lights <b> / </b> Build Before Q-Day</span><span>Native QoreChain <b> / </b> ML-DSA-87</span></footer>
    </div>
  );
}
