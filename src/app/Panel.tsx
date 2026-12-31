import { lazy, Suspense, useState, useSyncExternalStore, type ReactNode } from 'react';
import { entry, type Entry } from './atlas';
import { Field } from './controls';
import type { Store } from './store';
import { WINGS, type Controls, type Fact, type State, type StateOf, type View } from './view';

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
          />
        )}
        {page === 'explain' && <Explain view={view} onOpen={onOpen} />}
        {page === 'trust' && (
          <Suspense>
            <Trust view={view} />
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
}: {
  card: Entry;
  view: View;
  store: Store<StateOf<Controls>>;
  facts: Fact[];
  drawing: ReactNode;
  onAct: (name: string) => void;
}) {
  const state = useSyncExternalStore(store.subscribe, store.get) as State;
  const shown = Object.entries(view.controls).filter(
    ([, c]) => c.kind !== 'numbers' && (c.when?.(state as never) ?? true),
  );
  return (
    <div className="page">
      <p className="line">{card.line}</p>
      <div className="scenes" role="group" aria-label="Scenes">
        {Object.entries(view.scenes).map(([name, scene]) => (
          <button
            key={name}
            type="button"
            aria-pressed={Object.entries(scene).every(
              ([k, v]) => k === 'camera' || JSON.stringify(state[k]) === JSON.stringify(v),
            )}
            onClick={() => store.set(scene)}
          >
            {name}
          </button>
        ))}
      </div>
      {shown.map(([name, c]) => (
        <Field
          key={name}
          name={name}
          control={c}
          value={state[name]}
          onChange={(v) => store.set({ [name]: v } as never)}
        />
      ))}
      {view.actions && (
        <div className="actions">
          {Object.entries(view.actions).map(([name, [label, hint]]) => (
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
      <Cheats view={view} />
    </div>
  );
}

const Cheats = ({ view }: { view: View }) => (
  <section className="cheats">
    <h2>Where this picture cheats</h2>
    <p dangerouslySetInnerHTML={{ __html: view.cheats }} />
  </section>
);

function Explain({ view, onOpen }: { view: View; onOpen: (id: string) => void }) {
  const threads = view.threads.flatMap(([id, words]) => {
    const to = entry(id);
    return to ? [{ to, words }] : [];
  });
  return (
    <div className="page prose">
      <div dangerouslySetInnerHTML={{ __html: view.about }} />
      <Cheats view={view} />
      {threads.length > 0 && (
        <section>
          <h2>The same thing elsewhere</h2>
          <ul className="threads">
            {threads.map(({ to, words }) => (
              <li key={to.id}>
                <button type="button" onClick={() => onOpen(to.id)}>
                  {to.name}
                </button>{' '}
                {words}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
