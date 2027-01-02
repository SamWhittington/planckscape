import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { entry, type Entry } from './atlas';
import { Field } from './controls';
import type { Sheet } from './sheet';
import type { Store } from './store';
import {
  WINGS,
  type Chapter,
  type Controls,
  type Fact,
  type State,
  type StateOf,
  type View,
} from './view';

const Trust = lazy(() => import('./Trust'));
const PAGES = { play: 'Play', explain: 'Explain', trust: 'Trust' } as const;
type Page = keyof typeof PAGES;

/** Everything there is to say and to set about a view, on three pages. */
export function Panel({
  card,
  view,
  store,
  facts,
  drawing,
  sheet,
  onAct,
  onOpen,
}: {
  card: Entry;
  view: View;
  store: Store<StateOf<Controls>>;
  facts: Fact[];
  /** The small drawing, where there is no room for it beside the picture. */
  drawing: ReactNode;
  /** On a phone: what pulls the panel up. */
  sheet?: Sheet;
  onAct: (name: string) => void;
  onOpen: (id: string) => void;
}) {
  const [page, setPage] = useState<Page>('play');
  const chapter = useSyncExternalStore(store.subscribe, () => view.chapter?.(store.get()));
  // On a phone the scenes and buttons stand in the head, which is always seen, and so not on the page.
  const head = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tell = () =>
      head.current!.parentElement!.style.setProperty('--head', `${head.current!.offsetHeight}px`);
    const watch = new ResizeObserver(tell);
    watch.observe(head.current!);
    return () => watch.disconnect();
  }, []);
  const state = useSyncExternalStore(store.subscribe, store.get) as State;
  const scenes = (
    <Scenes view={view} state={state} row={!!sheet} onChoose={(scene) => store.set(scene)} />
  );
  const actions = <Actions view={view} state={state} onAct={onAct} />;
  return (
    <>
      <div ref={head} className="head">
        <header {...sheet?.grip}>
          <p className="wing">
            {WINGS[card.wing]} · {card.order}
          </p>
          <h1>{card.name}</h1>
        </header>
        {sheet && (
          <div className="quick">
            {actions}
            {scenes}
          </div>
        )}
      </div>
      <div className="body" inert={sheet && !sheet.up}>
        <div className="tabs" role="tablist" aria-label="Pages of the panel">
          {(Object.keys(PAGES) as Page[]).map((p) => (
            <button
              key={p}
              type="button"
              role="tab"
              id={`tab-${p}`}
              aria-selected={p === page}
              aria-controls="page"
              tabIndex={p === page ? 0 : -1}
              onClick={() => setPage(p)}
              onKeyDown={(e) => {
                const all = Object.keys(PAGES) as Page[];
                const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
                if (!step) return;
                const next = all[(all.indexOf(p) + step + all.length) % all.length];
                setPage(next);
                document.getElementById(`tab-${next}`)?.focus();
              }}
            >
              {PAGES[p]}
            </button>
          ))}
        </div>
        <div
          className="scroll"
          role="tabpanel"
          id="page"
          aria-labelledby={`tab-${page}`}
          tabIndex={0}
        >
          {page === 'play' && (
            <Play
              card={card}
              view={view}
              state={state}
              store={store}
              facts={facts}
              drawing={drawing}
              scenes={!sheet && scenes}
              actions={!sheet && actions}
              chapter={chapter}
            />
          )}
          {page === 'explain' && <Explain view={view} chapter={chapter} onOpen={onOpen} />}
          {page === 'trust' && (
            <Suspense>
              <Trust view={view} chapter={chapter} />
            </Suspense>
          )}
        </div>
      </div>
    </>
  );
}

function Play({
  card,
  view,
  state,
  store,
  facts,
  drawing,
  scenes,
  actions,
  chapter,
}: {
  card: Entry;
  view: View;
  state: State;
  store: Store<StateOf<Controls>>;
  facts: Fact[];
  drawing: ReactNode;
  scenes: ReactNode;
  actions: ReactNode;
  chapter?: Chapter;
}) {
  const shown = Object.entries(view.controls).filter(
    ([, c]) => c.kind !== 'numbers' && (c.when?.(state as never) ?? true),
  );
  return (
    <div className="page">
      {!chapter && <p className="line">{card.line}</p>}
      {scenes}
      {chapter && <Title chapter={chapter} />}
      {shown.map(([name, c]) => (
        <Field
          key={name}
          name={name}
          control={c}
          value={state[name]}
          onChange={(v) => store.set({ [name]: v } as never)}
        />
      ))}
      {actions}
      {drawing}
      {facts.length > 0 && (
        <dl className="facts" aria-label="Readings">
          {facts.map((f) => (
            <div key={f.name} title={f.hint}>
              <dt>{f.name}</dt>
              <dd>{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <Cheats view={view} chapter={chapter} />
    </div>
  );
}

/** The buttons of a view, if there are any now. */
function Actions({
  view,
  state,
  onAct,
}: {
  view: View;
  state: State;
  onAct: (name: string) => void;
}) {
  const actions = Object.entries(view.actions ?? {}).filter(
    ([, [, , when]]) => when?.(state as never) ?? true,
  );
  return (
    actions.length > 0 && (
      <div className="actions">
        {actions.map(([name, [label, hint]]) => (
          <button
            key={name}
            type="button"
            className="button"
            title={hint}
            onClick={() => onAct(name)}
          >
            {label}
          </button>
        ))}
      </div>
    )
  );
}

/** The states worth seeing, by name, or by their small drawings, family by family. On a phone they are a row. */
function Scenes({
  view: { scenes, minis, families, loose = ['camera'] },
  state,
  row,
  onChoose,
}: {
  view: View;
  state: State;
  row: boolean;
  onChoose: (scene: Partial<StateOf<Controls>>) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const strict = (name: string) => Object.entries(scenes[name]).filter(([k]) => !loose.includes(k));
  const holds = ([k, v]: [string, unknown]) => JSON.stringify(state[k]) === JSON.stringify(v);
  const names = Object.keys(scenes);
  const shown = names.find((name) => strict(name).every(holds));
  const kinds = Object.keys((!row && families) || {});
  // With a dial moved it is no scene any more, but still of the kind that the first thing says which a scene sets.
  const like = shown ?? names.find((name) => strict(name).slice(0, 1).every(holds));
  const of = (name?: string) => kinds.find((k) => name && families![k].includes(name));
  // The family of what came last, until another is asked for.
  const [{ last, kind }, setKind] = useState({ last: like, kind: of(like) ?? kinds[0] });
  if (like && like !== last) setKind({ last: like, kind: of(like) ?? kind });
  // On a phone the one that is shown may lie outside of what one sees of the row.
  useEffect(() => {
    const line = list.current!.closest('.quick');
    const one = list.current!.querySelector('[aria-pressed=true]');
    if (!line || !(one instanceof HTMLElement)) return;
    const [from, to] = [one.offsetLeft, one.offsetLeft + one.offsetWidth];
    if (from < line.scrollLeft || to > line.scrollLeft + line.clientWidth)
      line.scrollLeft = (from + to - line.clientWidth) / 2;
  }, [shown]);
  return (
    <>
      {kinds.length > 0 && (
        <div className="choice kinds" role="group" aria-label="Families">
          {kinds.map((k) => (
            <button key={k} type="button" aria-pressed={k === kind} onClick={() => setKind({ last: like, kind: k })}>
              {k}
            </button>
          ))}
        </div>
      )}
      <div ref={list} className={minis ? 'scenes minis' : 'scenes'} role="group" aria-label="Scenes">
        {(kinds.length ? families![kind] : names).map((name) => (
          <button key={name} type="button" aria-pressed={name === shown} onClick={() => onChoose(scenes[name])}>
            {minis && (
              <svg viewBox="0 0 84 62" aria-hidden="true">
                {minis[name].map(([kind, d], i) => (
                  <path key={i} className={kind} d={d} />
                ))}
              </svg>
            )}
            {name}
          </button>
        ))}
      </div>
    </>
  );
} // prettier-ignore

const Title = ({ chapter: { name, by, line } }: { chapter: Chapter }) => (
  <section className="chapter">
    <h2>{name}</h2>
    <p>{by}</p>
    <p className="line">{line}</p>
  </section>
);

const Cheats = ({ view, chapter }: { view: View; chapter?: Chapter }) => (
  <section className="cheats">
    <h2>Where this picture cheats</h2>
    {chapter && <p dangerouslySetInnerHTML={{ __html: chapter.cheats }} />}
    <p dangerouslySetInnerHTML={{ __html: view.cheats }} />
  </section>
);

function Explain({
  view,
  chapter,
  onOpen,
}: {
  view: View;
  chapter?: Chapter;
  onOpen: (id: string) => void;
}) {
  return (
    <div className="page prose">
      {chapter && <Title chapter={chapter} />}
      {chapter && <div dangerouslySetInnerHTML={{ __html: chapter.about }} />}
      <div dangerouslySetInnerHTML={{ __html: view.about }} />
      <Cheats view={view} chapter={chapter} />
      <section>
        <h2>The same thing elsewhere</h2>
        <ul className="threads">
          {view.threads.map(([id, words]) => (
            <li key={id}>
              <button type="button" onClick={() => onOpen(id)}>
                {entry(id)!.name}
              </button>{' '}
              {words}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
