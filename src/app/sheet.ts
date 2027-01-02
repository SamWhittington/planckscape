import {
  useCallback,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
} from 'react';

/** How high a sheet opens, by the height of the window; and how much above it stays free at least (CSS pixels). */
const HALF = 0.5;
const ABOVE = 56;
/** Less than this (CSS pixels) is a touch and not a pull; and so little above its head it closes again. */
const STILL = 6;
const LITTLE = 70;

export interface Sheet {
  /** Whether more than its head is seen. */
  up: boolean;
  toggle(): void;
  style: CSSProperties;
  /** For the head, by which it is pulled, and which opens and closes it when it is touched. */
  grip: Record<
    'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel',
    (e: PointerEvent<HTMLElement>) => void
  > & { onClick: (e: MouseEvent) => void };
}

const most = () => window.innerHeight - ABOVE;

/** The panel on a phone: a sheet of which only the head is seen, so that the picture has the screen, until one pulls it up. */
export function useSheet(): Sheet {
  /** How high it stands (CSS pixels); nothing: only its head. */
  const [height, setHeight] = useState(0);
  const pull = useRef<{ y: number; from: number; head: number; moved: boolean } | null>(null);
  const [pulled, setPulled] = useState(false);
  const toggle = useCallback(() => {
    // Beside the picture it takes nothing from it.
    const open = window.innerWidth > window.innerHeight ? most() : HALF * window.innerHeight;
    setHeight((h) => (h ? 0 : Math.round(open)));
  }, []);
  const end = () => {
    const { current: p } = pull;
    if (!pulled || !p) return;
    // The click that may follow at once belongs to this pull; a later one, as of a screen reader, does not.
    setTimeout(() => {
      if (pull.current === p) pull.current = null;
    });
    setPulled(false);
    setHeight((h) => (h < p.head + LITTLE ? 0 : h));
  };
  return {
    up: height > 0,
    toggle,
    style: { '--up': `${height}px`, transition: pulled ? 'none' : undefined } as CSSProperties,
    grip: {
      onPointerDown(e) {
        e.currentTarget.setPointerCapture(e.pointerId);
        const sheet = e.currentTarget.closest('.panel')!.getBoundingClientRect().height;
        const head = e.currentTarget.closest('.head')!.getBoundingClientRect().height;
        pull.current = { y: e.clientY, from: sheet, head, moved: false };
      },
      onPointerMove(e) {
        const { current: p } = pull;
        if (!p || !e.buttons || (!p.moved && Math.abs(e.clientY - p.y) < STILL)) return;
        p.moved = true;
        setPulled(true);
        const to = p.from + p.y - e.clientY;
        setHeight(Math.round(Math.min(most(), Math.max(p.head, to))));
      },
      onPointerUp: end,
      onPointerCancel: end,
      // Not when the finger leaves it: what then slides under that would be touched too.
      onClick: () => void (pull.current?.moved || toggle()),
    },
  };
}
