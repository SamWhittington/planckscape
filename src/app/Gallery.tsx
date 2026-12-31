import { useEffect, useRef } from 'react';
import { ATLAS, entry } from './atlas';
import { WINGS } from './view';
import { WALKS } from './walks';

/** All views, wing by wing. */
export default function Gallery({
  current,
  onOpen,
  onClose,
}: {
  current: string;
  onOpen: (id: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current?.showModal(), []);
  return (
    <dialog
      ref={dialog}
      className="gallery"
      aria-label="All views"
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && dialog.current?.close()}
    >
      <header>
        <h1>Planckscape</h1>
        <p>An atlas of quantum spacetimes: exact pictures, to be touched.</p>
        <button type="button" className="icon" aria-label="Close" onClick={onClose}>
          ×
        </button>
      </header>
      {Object.entries(WINGS).map(([wing, title]) => {
        const cards = ATLAS.filter((c) => c.wing === wing);
        return (
          cards.length > 0 && (
            <section key={wing} aria-label={title}>
              <h2>{title}</h2>
              <ul>
                {cards.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      aria-current={c.id === current ? 'page' : undefined}
                      onClick={() => onOpen(c.id)}
                    >
                      {c.poster && (
                        <img src={c.poster} alt="" width={320} height={200} loading="lazy" />
                      )}
                      <strong>
                        <small>{c.order}</small> {c.name}
                      </strong>
                      <span>{c.line}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )
        );
      })}
      <section aria-label="Walks">
        <h2>Walks: one thing through several theories</h2>
        <dl className="walks">
          {WALKS.map(({ name, stops }) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>
                {stops
                  .filter(([id]) => entry(id))
                  .map(([id, as]) => (
                    <button
                      key={id}
                      type="button"
                      title={entry(id)!.name}
                      onClick={() => onOpen(id)}
                    >
                      {as}
                    </button>
                  ))}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <footer>
        By Sam Whittington. Free software (AGPL-3.0):{' '}
        <a href="https://github.com/SamWhittington/planckscape">source</a>. Sister of the{' '}
        <a href="https://samwhittington.github.io/Extended-Kac-Moody-Atlas/">Kac-Moody Atlas</a>.
        The sky: Milky Way by{' '}
        <a href="https://www.eso.org/public/images/eso0932a/">ESO/S. Brunier</a> (CC BY 4.0), stars
        of the Yale Bright Star Catalogue.
      </footer>
    </dialog>
  );
}
