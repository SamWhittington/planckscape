import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { fromAddress, readState, toAddress } from './address';
import { ATLAS, entry, type Entry } from './atlas';
import Inset from './Inset';
import { Panel } from './Panel';
import { useSheet } from './sheet';
import { Drawing, Show, type Report } from './show';
import { keeper, type Store } from './store';
import type { Stop } from './tour/stops';
import type { Controls, StateOf, View } from './view';

const Door = lazy(() => import('./tour/Door'));
const Gallery = lazy(() => import('./Gallery'));
const Still = lazy(() => import('./Still'));

export interface Open {
  card: Entry;
  view: View;
  store: Store<StateOf<Controls>>;
}

const NOTHING: Report = { facts: [], words: '' };
/** An address that names no view leads to the door. */
const atDoor = () => /^#?\/?$/.test(window.location.hash);
/** So long a picture fades before another one comes (ms), and so long that one is waited for at most. */
const FADE = 320;
const PATIENCE = 2500;
/** The address is written this long after the last change (ms): browsers limit how often. */
const QUIET = 250;
/** On a phone the panel is a sheet at the lower edge, or, if it lies on its side, at the right one. */
const NARROW = matchMedia('(max-width: 720px)');
const PHONE = matchMedia('(max-width: 720px), (max-height: 520px) and (pointer: coarse)');
/** Here a small drawing beside the picture would cover a part of it. */
const SMALL = matchMedia('(max-width: 1100px), (max-height: 760px)');
const CALM = matchMedia('(prefers-reduced-motion: reduce)');
const onChange = (list: MediaQueryList) => (then: () => void) => {
  list.addEventListener('change', then);
  return () => list.removeEventListener('change', then);
};
const [onNarrow, onPhone, onSmall] = [NARROW, PHONE, SMALL].map(onChange);

export function App() {
  const host = useRef<HTMLElement>(null);
  const panel = useRef<HTMLElement>(null);
  const show = useRef<Show | null>(null);
  const [open, setOpen] = useState<Open | null>(null);
  /** The same, for what is done only once in a while. */
  const opened = useRef<Open | null>(null);
  const [report, setReport] = useState<Report>(NOTHING);
  const [drawing] = useState(() => new Drawing());
  const [folded, setFolded] = useState(false);
  const phone = useSyncExternalStore(onPhone, () => PHONE.matches);
  const sheet = useSheet();
  const [bare, setBare] = useState(false);
  const [gallery, setGallery] = useState(false);
  /** Whoever comes without an address stands at the door, and may take the tour. */
  const [door, setDoor] = useState<'door' | 'tour' | null>(() => (atDoor() ? 'door' : null));
  const [faded, setFaded] = useState(false);
  /** While a still is drawn: what draws it. */
  const [saving, setSaving] = useState<Show | null>(null);
  const saved = useCallback(() => setSaving(null), []);
  const [playing, setPlaying] = useState(true);
  const [comparing, setComparing] = useState(false);
  const [trouble, setTrouble] = useState('');
  /** Counts the addresses followed: what arrives after a later one is not opened. */
  const followed = useRef(0);
  /** The same for the pictures behind the door. */
  const turns = useRef(0);

  /** Opens the view and the state that an address names. */
  const look = useCallback(async (address: string) => {
    // Where nothing can be drawn that has been said.
    if (!show.current) return;
    const mine = ++followed.current;
    const { view: id, query } = fromAddress(address);
    const card = entry(id) ?? ATLAS[0];
    try {
      const view = await card.load();
      if (mine !== followed.current) return;
      const read = readState(view.controls, entry(id) ? query : '') as StateOf<Controls>;
      const store = keeper(view, read);
      setReport(NOTHING);
      setTrouble('');
      setComparing(false);
      opened.current = { card, view, store };
      setOpen(opened.current);
      document.title = `${card.name} · Planckscape`;
      await show.current?.open(view, store);
    } catch (e) {
      if (mine === followed.current) setTrouble(e instanceof Error ? e.message : String(e));
    }
  }, []);
  const follow = useCallback(async () => {
    turns.current++;
    setFaded(false);
    // At the door it is the door that says what is seen.
    if (atDoor()) {
      // After the graphics card had let go of the picture it shows it anew.
      setTrouble('');
      return setDoor((d) => d ?? 'door');
    }
    setDoor(null);
    await look(window.location.hash);
  }, [look]);

  useEffect(() => {
    try {
      show.current = new Show(
        host.current!,
        (r) => {
          setReport(r);
          show.current?.stage.canvas.setAttribute('aria-label', `${document.title}. ${r.words}`);
        },
        drawing,
      );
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
  }, [follow, drawing]);

  // The address follows the state, but not that of the pictures behind the door.
  useEffect(() => {
    if (!open || door) return;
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
  }, [open, door]);

  // Whoever takes pictures of the page waits until it shows what the picture last told.
  useEffect(() => {
    if (show.current) show.current.stage.canvas.dataset.told = '';
  }, [report]);

  // The picture keeps to what the panel leaves free.
  useEffect(() => {
    const place = () => {
      const box = panel.current?.getBoundingClientRect();
      const wide = !NARROW.matches;
      // Of a sheet at the right edge only the head lies over the picture until it is pulled up.
      const away = !box || bare || door || (phone ? wide && !sheet.up : folded);
      const covered = away || !wide ? 0 : window.innerWidth - box!.left;
      const below = away || wide ? 0 : window.innerHeight - box!.top;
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
  }, [folded, bare, door, open, phone, sheet.up]);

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

  /** The stop that is seen behind the door. */
  const seen = useRef<Stop | null>(null);
  /** What the door does with the pictures behind it. */
  const scene = useMemo(() => {
    const store = () => show.current?.shown;
    const pause = (ms: number) => new Promise((next) => setTimeout(next, ms));
    return {
      look: async (stop: Stop) => {
        const mine = ++turns.current;
        setFaded(true);
        await pause(FADE);
        if (mine !== turns.current) return;
        await look(`#/${stop.at}`);
        if (mine !== turns.current) return;
        seen.current = stop;
        document.title = 'Planckscape';
        store()?.set({ ...stop.during } as object);
        const { stage } = show.current ?? {};
        for (let t = 0; t < PATIENCE && stage && !stage.seen; t += 40) await pause(40);
        setFaded(false);
      },
      get: () => store()?.get(),
      set: (patch: object) => store()?.set(patch),
      press: (name: string) => show.current?.act(name),
      slow: () => show.current?.stage.software ?? false,
    };
  }, [look]);
  /** Goes in, with the picture as it is now, or if it is still on its way to where it will be. */
  const stay = useCallback(
    (stop: Stop) => {
      const to = `#/${stop.at}`;
      turns.current++;
      if (!opened.current || seen.current !== stop) {
        // An address that is there already tells nobody that it was asked for.
        if (window.location.hash === to) void follow();
        else window.location.hash = to;
        return;
      }
      const { card, view, store } = opened.current;
      document.title = `${card.name} · Planckscape`;
      // What was otherwise only for the words goes back to what the address says.
      const plain = readState(view.controls, fromAddress(to).query);
      store.set(
        Object.fromEntries(Object.keys(stop.during ?? {}).map((k) => [k, plain[k]])) as object,
      );
      // A new address, so that the way back leads to the door.
      history.pushState(null, '', toAddress(card.id, view.controls, store.get()));
      setDoor(null);
      setFaded(false);
    },
    [follow],
  );

  useEffect(() => {
    if (door) return;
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
  }, [door, open, play, press, step]);

  const compare = open?.view.compare;
  const narrow = useSyncExternalStore(onNarrow, () => NARROW.matches);
  const small = useSyncExternalStore(onSmall, () => SMALL.matches);
  return (
    <div
      className="app"
      data-bare={bare || door !== null}
      data-faded={faded || undefined}
      data-folded={folded && !phone}
      data-phone={phone || undefined}
      data-up={sheet.up || undefined}
    >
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
        <aside
          ref={panel}
          className="panel"
          aria-label={open.card.name}
          style={phone ? sheet.style : undefined}
        >
          <Panel
            key={open.card.id}
            card={open.card}
            view={open.view}
            store={open.store}
            facts={report.facts}
            drawing={(small || phone) && <Inset drawing={drawing} here={(live) => !live} />}
            sheet={phone ? sheet : undefined}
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
          aria-expanded={phone ? sheet.up : !folded}
          aria-label="Panel"
          title="Fold the panel"
          onClick={() => (phone ? sheet.toggle() : setFolded((f) => !f))}
        >
          ☰
        </button>
      </section>
      <Suspense>
        <Inset drawing={drawing} here={(live) => live || !(small || phone)} />
        {door && !trouble && (
          <Door
            scene={scene}
            touring={door === 'tour'}
            calm={CALM.matches}
            onTour={() => setDoor('tour')}
            onOpen={go}
            onGallery={() => setGallery(true)}
            onStay={stay}
          />
        )}
        {gallery && (
          <Gallery
            current={open?.card.id ?? ''}
            onOpen={go}
            onTour={() => {
              setGallery(false);
              setDoor('tour');
            }}
            onClose={() => setGallery(false)}
          />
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
