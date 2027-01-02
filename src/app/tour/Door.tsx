import { useCallback, useEffect, useRef, useState } from 'react';
import { ATLAS, entry } from '../atlas';
import { drifted, lasts, TOUR, type Stop } from './stops';
import type { State } from '../view';
import './door.css';

/** What the door can do with the picture behind it. */
export interface Scene {
  /** Shows the picture of a stop once the one before has faded. Resolves when it is seen. */
  look: (stop: Stop) => Promise<void>;
  get: () => State | undefined;
  set: (patch: Partial<State>) => void;
  press: (name: string) => void;
  /** Whether no graphics card draws here, and every new picture takes long. */
  slow: () => boolean;
}
/** Each picture behind the door stays so long (s), if nobody takes the tour. */
const STAYS = 9;
/** What the strip shows, the first ones in the order in which they move behind it. */
const STRIP = ['black-hole', 'penrose', 'fuzzball', 'foam', 'films', 'gem', 'liquid', 'branes', 'carpentry', 'flow', 'k3', 'bubbles', 'merger', 'knot']; // prettier-ignore

/** The way in: pictures that move, a tour of some of them, and all the rest. */
export default function Door({
  scene,
  touring,
  calm,
  onTour,
  onOpen,
  onGallery,
  onStay,
}: {
  scene: Scene;
  touring: boolean;
  /** Somebody who wants no motion that they did not ask for. */
  calm: boolean;
  onTour: () => void;
  onOpen: (id: string) => void;
  onGallery: () => void;
  /** Leaves the door with the picture of a stop as it is now. */
  onStay: (stop: Stop) => void;
}) {
  const [{ at, turn }, setStop] = useState({ at: 0, turn: 0 });
  const [paused, setPaused] = useState(false);
  const bar = useRef<HTMLElement>(null);
  const stop = TOUR[at];
  const last = at === TOUR.length - 1;
  const move = useCallback((to: number) => setStop(({ turn }) => ({ at: to, turn: turn + 1 })), []);

  // The tour begins at its beginning.
  const [was, setWas] = useState(touring);
  if (was !== touring) {
    setWas(touring);
    setPaused(false);
    setStop({ at: 0, turn: turn + 1 });
  }

  /** Whether one waits, for the clock that runs while a stop lasts. */
  const waits = useRef(paused);
  useEffect(() => {
    waits.current = paused;
  }, [paused]);

  useEffect(() => {
    let over = false;
    let frame = 0;
    const stop = TOUR[at];
    const all = touring ? lasts(stop) : STAYS;
    // The next picture is fetched while this one is seen.
    void entry(TOUR[(at + 1) % TOUR.length].at.split('?')[0])?.load().then((view) => view.picture()).catch(() => {}); // prettier-ignore
    const run = async () => {
      await scene.look(stop);
      if (over) return;
      const from = scene.get();
      let [time, last, pressed] = [0, performance.now(), false];
      const tick = (t: number) => {
        const paused = waits.current;
        if (!paused) time += Math.min(0.1, (t - last) / 1000);
        last = t;
        if (stop.press && !pressed && time > stop.press[1] && !calm) {
          pressed = true;
          scene.press(stop.press[0]);
        }
        if (stop.drift && from && !paused && !calm) scene.set(drifted(stop, from, time / all));
        bar.current?.style.setProperty('--share', String(Math.min(1, time / all)));
        if (time < all) frame = requestAnimationFrame(tick);
        else if (touring && at === TOUR.length - 1) onStay(stop);
        // Behind the door the last stop is the first one again.
        else if (touring || !(calm || scene.slow()))
          setStop({ at: (at + 1) % (touring ? TOUR.length : TOUR.length - 1), turn: 0 });
      };
      frame = requestAnimationFrame(tick);
    };
    void run();
    return () => {
      over = true;
      cancelAnimationFrame(frame);
    };
    // `turn` begins a stop anew, also if it is the same.
  }, [at, turn, touring, calm, scene, onStay]);

  useEffect(() => {
    if (!touring) return;
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowRight' && !last) move(at + 1);
      else if (e.key === 'ArrowLeft' && at) move(at - 1);
      else if (e.key === 'Escape') onStay(TOUR[at]);
      else if (e.key === ' ' && !(e.target as HTMLElement).closest('button')) setPaused((p) => !p);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [touring, at, last, move, onStay]);

  const shown = stop.at.split('?')[0];
  return (
    <div className="door" data-touring={touring || undefined}>
      {touring ? (
        <section className="guide" aria-label="Tour">
          <p className="where">
            <span>
              {at + 1} / {TOUR.length}
            </span>
            {entry(shown)!.name}
          </p>
          <p key={at} className="words" aria-live="polite">
            {stop.words}
          </p>
          <ol ref={bar as never} className="steps">
            {TOUR.map((_, i) => (
              <li key={i} data-state={i < at ? 'past' : i === at ? 'now' : undefined} />
            ))}
          </ol>
          <div className="keys">
            <button type="button" className="icon" aria-label="Back" title="Back (←)" disabled={!at} onClick={() => move(at - 1)}>
              ‹
            </button>
            <button type="button" className="icon" aria-label={paused ? 'Go on' : 'Wait'} title="Wait or go on (space)" onClick={() => setPaused((p) => !p)}>
              {paused ? '▶' : '❙❙'}
            </button>
            <button type="button" className="icon" aria-label="Next" title="Next (→)" disabled={last} onClick={() => move(at + 1)}>
              ›
            </button>
            <button type="button" className="icon wide" title="Leave the tour and stay with this picture (Esc)" onClick={() => onStay(stop)}>
              Stay here
            </button>
          </div>
        </section>
      ) : (
        <>
          <header>
            <h1>Planckscape</h1>
            <p>
              Fall into a black hole. Draw a string. Pull at the fabric of space. Every picture is computed here, from
              published physics, while you touch it.
            </p>
            <div className="ways">
              <button type="button" className="first" onClick={onTour}>
                <span>▶ Take the tour</span>
                <small>seven stops, one minute</small>
              </button>
              <button type="button" onClick={() => onStay(stop)}>
                Touch this one
                <small>{entry(shown)!.name}</small>
              </button>
              <button type="button" onClick={onGallery}>
                All {ATLAS.length} pictures
                <small>and walks through them</small>
              </button>
            </div>
          </header>
          <nav className="strip" aria-label="Some of the pictures">
            {STRIP.map((id) => {
              const card = entry(id)!;
              return (
                <button key={id} type="button" aria-current={id === shown || undefined} ref={id === shown ? (bar as never) : undefined} title={card.line} onClick={() => onOpen(id)}>
                  <img src={card.poster} alt="" width={320} height={200} loading="lazy" />
                  <span>{card.name}</span>
                </button>
              );
            })}
          </nav>
        </>
      )}
    </div>
  );
} // prettier-ignore
