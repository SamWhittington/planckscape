import { useState } from 'react';
import { MATHEMATICS, PHYSICS, type Chapter, type Oracle, type View } from './view';

type Result = { value: number; good: boolean } | 'runs' | undefined;

/** Digits that let the reader compare: one more than the tolerance settles. */
const shown = (x: number, o: Oracle) => {
  if (!Number.isFinite(x)) return String(x);
  const size = Math.max(Math.abs(o.expected), o.tolerance);
  const n = Math.min(13, Math.max(1, Math.ceil(Math.log10(size / o.tolerance)) + 1));
  return String(Number(x.toPrecision(n)));
};

/** Why believe this? The labels, the claims with their sources, and the tests, run here and now. */
export default function Trust({ view, chapter }: { view: View; chapter?: Chapter }) {
  const told = chapter ?? view;
  const [results, setResults] = useState<Result[]>([]);
  const run = async () => {
    const found: Result[] = view.oracles.map(() => 'runs');
    setResults([...found]);
    for (const [i, o] of view.oracles.entries()) {
      const value = await Promise.resolve()
        .then(o.run)
        .catch(() => NaN);
      found[i] = { value, good: Math.abs(value - o.expected) <= o.tolerance };
      setResults([...found]);
      // The page stays alive between two tests.
      await new Promise((next) => setTimeout(next));
    }
  };
  const done = results.filter((r) => typeof r === 'object');
  const good = done.filter((r) => r.good).length;
  return (
    <div className="page">
      <h2>How sure is this{chapter && `: ${chapter.name}`}?</h2>
      <dl className="labels">
        <dt>
          Mathematics: <strong>{told.mathematics}</strong>
        </dt>
        <dd>
          {MATHEMATICS[told.mathematics]}
          {told.error && `: ${told.error}`}
        </dd>
        <dt>
          Physics: <strong>{told.physics}</strong>
        </dt>
        <dd>
          {PHYSICS[told.physics]}. <span dangerouslySetInnerHTML={{ __html: told.standing }} />
        </dd>
      </dl>
      <h2>Tests, on your machine</h2>
      <p>
        Numbers from the literature or from independent programs, against the code of this picture.
      </p>
      <button type="button" className="button" onClick={() => void run()}>
        Run the {view.oracles.length} tests
      </button>
      <ul className="tests" aria-live="polite">
        {view.oracles.map((o, i) => {
          const r = results[i];
          const state = typeof r === 'object' ? (r.good ? 'good' : 'bad') : r;
          return (
            <li key={o.name} data-state={state}>
              <span>{o.name}</span>
              <span className="number">
                {typeof r === 'object' ? shown(r.value, o) : '…'}
                <small> here, {shown(o.expected, o)} expected</small>
              </span>
              <small dangerouslySetInnerHTML={{ __html: o.source }} />
            </li>
          );
        })}
      </ul>
      {done.length === view.oracles.length && done.length > 0 && (
        <p role="status">
          {good} of {done.length} agree.
        </p>
      )}
      <h2>What we claim, and where it is shown</h2>
      <ul className="claims">
        {[...(chapter?.claims ?? []), ...view.claims].map((c) => (
          <li key={c.text}>
            <span dangerouslySetInnerHTML={{ __html: c.text }} /> <em>{c.status}</em>{' '}
            <small dangerouslySetInnerHTML={{ __html: c.source }} />
          </li>
        ))}
      </ul>
    </div>
  );
}
