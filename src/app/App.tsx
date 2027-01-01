import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { fromAddress, readState, toAddress } from './address';
import { ATLAS, entry, type Entry } from './atlas';
import Inset from './Inset';
import { Panel } from './Panel';
import { Show, type Report } from './show';
import { keeper, type Store } from './store';
import type { Controls, StateOf, View } from './view';

const Gallery = lazy(() => import('./Gallery'));
const Still = lazy(() => import('./Still'));

export interface Open {
  card: Entry;
  view: View;
  store: Store<StateOf<Controls>>;
}

const NOTHING: Report = { facts: [], words: '', figure: null };
/** The address is written this long after the last change (ms): browsers limit how often. */
const QUIET = 250;
/** On a small screen the panel lies below the picture, and the small drawing in it, not to cover the picture. */
const NARROW = matchMedia('(max-width: 720px)');
/** Here a small drawing beside the picture would cover a part of it. */
const SMALL = matchMedia('(max-width: 1100px), (max-height: 760px)');
const onChange = (list: MediaQueryList) => (then: () => void) => {
  list.addEventListener('change', then);
  return () => list.removeEventListener('change', then);
};
const [onNarrow, onSmall] = [NARROW, SMALL].map(onChange);

export function App() {
  const host = useRef<HTMLElement>(null);
  const panel = useRef<HTMLElement>(null);
  const show = useRef<Show | null>(null);
  const [open, setOpen] = useState<Open | null>(null);
  const [report, setReport] = useState<Report>(NOTHING);
  const [folded, setFolded] = useState(false);
  const [bare, setBare] = useState(false);
  const [gallery, setGallery] = useState(false);
  /** While a still is drawn: what draws it. */
  const [saving, setSaving] = useState<Show | null>(null);
  const saved = useCallback(() => setSaving(null), []);
  const [playing, setPlaying] = useState(true);
  const [comparing, setComparing] = useState(false);
  const [trouble, setTrouble] = useState('');
  /** Counts the addresses followed: what arrives after a later one is not opened. */
  const followed = useRef(0);

  /** Opens the view and the state that the address names. */
  const follow = useCallback(async () => {
    const mine = ++followed.current;
    const { view: id, query } = fromAddress(window.location.hash);
    const card = entry(id) ?? ATLAS[0];
    try {
      const view = await card.load();
      if (mine !== followed.current) return;
      const read = readState(view.controls, entry(id) ? query : '') as StateOf<Controls>;
      const store = keeper(view, read);
      setReport(NOTHING);
      setTrouble('');
      setComparing(false);
      setOpen({ card, view, store });
      document.title = `${card.name} · Planckscape`;
      await show.current?.open(view, store);
    } catch (e) {
      if (mine === followed.current) setTrouble(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    try {
      show.current = new Show(host.current!, (r) => {
        setReport(r);
        show.current?.stage.canvas.setAttribute('aria-label', `${document.title}. ${r.words}`);
      });
    } catch {
      queueMicrotask(() => setTrouble('no-webgl'));
      return;
    }
    const { stage } = show.current;
    if (import.meta.env.DEV) Object.assign(window, { stage });
    setPlaying(stage.playing);
    stage.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      setTrouble('lost');
    });
    stage.canvas.addEventListener('webglcontextrestored', () => void follow());
    void follow();
    window.addEventListener('hashchange', follow);
    return () => {
      window.removeEventListener('hashchange', follow);
      show.current?.dispose();
      show.current = null;
    };
  }, [follow]);

  // The address follows the state.
  useEffect(() => {
    if (!open) return;
    let timer = 0;
    const write = () =>
      history.replaceState(null, '', toAddress(open.card.id, open.view.controls, open.store.get()));
    const stop = open.store.subscribe(() => {
      clearTimeout(timer);
      timer = window.setTimeout(write, QUIET);
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [open]);

  // Whoever takes pictures of the page waits until it shows what the picture last told.
  useEffect(() => {
    if (show.current) show.current.stage.canvas.dataset.told = '';
  }, [report]);

  // The picture keeps to what the panel leaves free.
  useEffect(() => {
    const place = () => {
      const box = panel.current?.getBoundingClientRect();
      const wide = !NARROW.matches;
      const covered = !box || folded || bare ? 0 : wide ? window.innerWidth - box.left : 0;
      const below = !box || bare || wide ? 0 : window.innerHeight - box.top;
      show.current?.stage.cover(covered, Math.min(below, window.innerHeight * 0.55));
    };
    place();
    // In the next frame: a layout that changes while it is being observed makes WebKit complain.
    const watch = new ResizeObserver(() => requestAnimationFrame(place));
    if (panel.current) watch.observe(panel.current);
    window.addEventListener('resize', place);
    return () => {
      watch.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [folded, bare, open]);

  const go = useCallback((id: string) => {
    setGallery(false);
    window.location.hash = `#/${id}`;
  }, []);
  const step = useCallback(
    (by: number) => {
      const i = ATLAS.findIndex((e) => e.id === open?.card.id);
      go(ATLAS[(i + by + ATLAS.length) % ATLAS.length].id);
    },
    [go, open],
  );
  const press = useCallback((on: boolean) => {
    show.current?.compare(on);
    setComparing(on);
  }, []);
  const play = useCallback(() => {
    const { stage } = show.current!;
    stage.playing = !stage.playing;
    setPlaying(stage.playing);
  }, []);

  useEffect(() => {
    const typing = (e: KeyboardEvent) =>
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      (e.target as HTMLElement).closest?.('input, dialog, [role=tab]');
    const down = (e: KeyboardEvent) => {
      if (typing(e)) return;
      const key = e.key.toLowerCase();
      if (key === 'h') setBare((b) => !b);
      else if (key === 'g') setGallery(true);
      else if (key === 'p') play();
      else if (key === 's') setSaving(show.current);
      else if (key === '[') step(-1);
      else if (key === ']') step(1);
      else if (key === 'c' && open?.view.compare) press(true);
      else return;
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'c') press(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [open, play, press, step]);

  const compare = open?.view.compare;
  const narrow = useSyncExternalStore(onNarrow, () => NARROW.matches);
  const small = useSyncExternalStore(onSmall, () => SMALL.matches);
  const drawing = report.figure && <Inset figure={report.figure} />;
  return (
    <div className="app" data-bare={bare} data-folded={folded}>
      <main ref={host} className="stage" />
      <nav className="bar" aria-label="Atlas">
        <button
          type="button"
          className="mark"
          title="All views (G)"
          onClick={() => setGallery(true)}
        >
          Planckscape
        </button>
        <button
          type="button"
          className="icon"
          aria-label="Previous view"
          title="Previous view ([)"
          onClick={() => step(-1)}
        >
          ‹
        </button>
        <button
          type="button"
          className="icon"
          aria-label="Next view"
          title="Next view (])"
          onClick={() => step(1)}
        >
          ›
        </button>
      </nav>
      {open && (
        <aside ref={panel} className="panel" aria-label={open.card.name}>
          <Panel
            key={open.card.id}
            card={open.card}
            view={open.view}
            store={open.store}
            facts={report.facts}
            drawing={small && drawing}
            onAct={(name) => show.current?.act(name)}
            onOpen={go}
          />
        </aside>
      )}
      <section className="tools" aria-label="Picture">
        <button
          type="button"
          className="icon"
          aria-label={playing ? 'Pause' : 'Play'}
          title="Pause or play (P)"
          onClick={play}
        >
          {playing ? '❙❙' : '▶'}
        </button>
        {compare && (
          <button
            type="button"
            className="icon wide"
            title={`${compare.name}, while held (C)`}
            onPointerDown={() => press(true)}
            onPointerUp={() => press(false)}
            onPointerLeave={() => press(false)}
          >
            {compare.name}
          </button>
        )}
        <button
          type="button"
          className="icon"
          aria-label="Save a picture"
          title="Save a picture with its address (S)"
          onClick={() => setSaving(show.current)}
        >
          ⤓
        </button>
        <button
          type="button"
          className="icon"
          aria-expanded={!folded}
          aria-label="Panel"
          title="Fold the panel"
          onClick={() => setFolded((f) => !f)}
        >
          ☰
        </button>
      </section>
      <Suspense>
        {!small && drawing}
        {gallery && (
          <Gallery current={open?.card.id ?? ''} onOpen={go} onClose={() => setGallery(false)} />
        )}
        {saving && open && <Still show={saving} {...open} upright={narrow} onClose={saved} />}
      </Suspense>
      {comparing && compare && <p className="comparing">{compare.name}</p>}
      {trouble && <Trouble what={trouble} card={open?.card} />}
    </div>
  );
}

function Trouble({ what, card }: { what: string; card?: Entry }) {
  const words: Record<string, string> = {
    'no-webgl':
      'This browser gives no WebGL 2, on which every picture here is drawn. Another browser, or this one after an update, will.',
    lost: 'The graphics card has let go of the picture. It should come back in a moment; if not, load the page again.',
  };
  return (
    <div className="trouble" role="alert">
      {card?.poster && <img src={card.poster} alt="" />}
      <p>{words[what] ?? 'This view could not be drawn. Loading the page again may help.'}</p>
      {!words[what] && <pre>{what}</pre>}
    </div>
  );
}
