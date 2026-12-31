import { useEffect, useRef, useState } from 'react';
import { still } from '../gpu/still';
import { toAddress } from './address';
import type { Open } from './App';
import type { Show } from './show';

/** Pixels of a still, and of an upright one on a phone, whose browser cannot hold more. */
const SIZE = [7680, 4320] as const;
const UPRIGHT = [2160, 3840] as const;
const SAMPLES = 48;

/** Draws the picture large, writes on it whence it is, and gives it to the browser to be saved. */
export default function Still({
  show,
  card,
  view,
  store,
  upright,
  onClose,
}: Open & { show: Show; upright: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [share, setShare] = useState(0);
  const [trouble, setTrouble] = useState(false);
  const [width, height] = upright ? UPRIGHT : SIZE;

  useEffect(() => {
    const stop = new AbortController();
    const { stage } = show;
    const { playing } = stage;
    dialog.current?.showModal();
    show
      .rest()
      .then(async () => {
        const address = toAddress(card.id, view.controls, store.get());
        const samples = stage.software ? 1 : SAMPLES;
        const canvas = await still(stage, [width, height], samples, stop.signal, setShare);
        sign(canvas, [
          `Sam Whittington, Planckscape (${new Date().getFullYear()}): ${card.name}`,
          new URL(address, window.location.href).href,
        ]);
        const file = await new Promise<Blob | null>((done) =>
          canvas.toBlob(done, 'image/jpeg', 0.95),
        );
        if (!file) throw new Error('too large');
        const link = document.createElement('a');
        link.href = URL.createObjectURL(file);
        link.download = `planckscape-${card.id}.jpg`;
        link.click();
        // The browser reads the file after the click.
        setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
        onClose();
      })
      .catch(() => stop.signal.aborted || setTrouble(true));
    return () => {
      stop.abort();
      stage.playing = playing;
    };
  }, [show, card, view, store, width, height, onClose]);

  return (
    <dialog ref={dialog} className="still" aria-label="A picture to keep" onClose={onClose}>
      <p role="status">
        {trouble
          ? 'This browser cannot hold a picture of that size.'
          : `Drawing ${width} × ${height} pixels …`}
      </p>
      {!trouble && <progress value={share} aria-label="Share that is drawn" />}
      <button type="button" className="button" onClick={onClose}>
        {trouble ? 'Close' : 'Stop'}
      </button>
    </dialog>
  );
}

/** Writes a line to cite, and below it the address that brings the picture back, into the lower left corner. */
function sign(canvas: HTMLCanvasElement, [line, address]: [string, string]): void {
  const pen = canvas.getContext('2d')!;
  const size = Math.min(canvas.width, canvas.height) / 100;
  const room = canvas.width - 4 * size;
  pen.font = `400 ${size}px 'Inter Variable', sans-serif`;
  pen.fillStyle = 'rgb(255 255 255 / 72%)';
  pen.shadowColor = '#000';
  pen.shadowBlur = size / 2;
  const lines = [line, ''];
  for (const c of address)
    if (pen.measureText(lines.at(-1) + c).width > room) lines.push(c);
    else lines[lines.length - 1] += c;
  lines.reverse().forEach((text, i) => {
    pen.fillText(text, 2 * size, canvas.height - (2 + 1.5 * i) * size);
  });
}
