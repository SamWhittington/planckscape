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
  onAct,
  onOpen,
}: {
  card: Entry;
  view: View;
  store: Store<StateOf<Controls>>;
  facts: Fact[];
  /** The small drawing, where there is no room for it beside the picture. */
  drawing: ReactNode;
  onAct: (name: string) => void;
  onOpen: (id: string) => void;
}) {
  const [page, setPage] = useState<Page>('play');
  const chapter = useSyncExternalStore(store.subscribe, () => view.chapter?.(store.get()));
  return (
    <>
      <header>
        <p className="wing">
          {WINGS[card.wing]} · {card.order}
        </p>
        <h1>{card.name}</h1>
      </header>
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
            store={store}
            facts={facts}
            drawing={drawing}
            onAct={onAct}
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
    </>
  );
}

function Play({
  card,
  view,
  store,
  facts,
  drawing,
  onAct,
  chapter,
}: {
  card: Entry;
  view: View;
  store: Store<StateOf<Controls>>;
  facts: Fact[];
  drawing: ReactNode;
  onAct: (name: string) => void;
  chapter?: Chapter;
}) {
  const state = useSyncExternalStore(store.subscribe, store.get) as State;
  const shown = Object.entries(view.controls).filter(
    ([, c]) => c.kind !== 'numbers' && (c.when?.(state as never) ?? true),
  );
  const loose = view.loose ?? ['camera'];
  const actions = Object.entries(view.actions ?? {}).filter(
    ([, [, , when]]) => when?.(state as never) ?? true,
  );
  return (
    <div className="page">
      {!chapter && <p className="line">{card.line}</p>}
      <Scenes
        view={view}
        pressed={(scene) =>
          Object.entries(scene).every(
            ([k, v]) => loose.includes(k) || JSON.stringify(state[k]) === JSON.stringify(v),
          )
        }
        onChoose={(scene) => store.set(scene)}
      />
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
      {actions.length > 0 && (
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
      )}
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

/** The states worth seeing, by name, or by their small drawings. */
function Scenes({
  view: { scenes, minis },
  pressed,
  onChoose,
}: {
  view: View;
  pressed: (scene: Partial<State>) => boolean;
  onChoose: (scene: Partial<StateOf<Controls>>) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const shown = Object.entries(scenes).find(([, scene]) => pressed(scene))?.[0];
  // The one that is shown may lie far along a row that does not fit: it comes to the middle, its neighbours beside it.
  useEffect(() => {
    const [row, one] = [list.current!, list.current!.querySelector('[aria-pressed=true]')];
    if (one instanceof HTMLElement)
      row.scrollLeft = one.offsetLeft + (one.offsetWidth - row.clientWidth) / 2;
  }, [shown]);
  return (
    <div ref={list} className={minis ? 'scenes minis' : 'scenes'} role="group" aria-label="Scenes">
      {Object.entries(scenes).map(([name, scene]) => (
        <button
          key={name}
          type="button"
          aria-pressed={pressed(scene)}
          onClick={() => onChoose(scene)}
        >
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
  );
}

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
