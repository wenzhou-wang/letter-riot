import { useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { isAdjacent } from '../core/board';
import type { Verdict } from '../core/rules';
import type { Board } from '../core/types';
import { animatePick, animateRelease, sparkle } from './tileFx';

export interface Flash {
  path: number[];
  verdict: Verdict;
}

interface Props {
  board: Board;
  path: number[];
  /** Quarter turns clockwise. Letters stay upright. */
  turns?: number;
  flash?: Flash | null;
  /** Tiles that glow to point at a word. */
  hint?: number[];
  concealed?: boolean;
  /** Omit both for a display-only board. */
  onPath?: (path: number[]) => void;
  onSubmit?: (path: number[]) => void;
}

/** order[screenPosition] = cell index */
export function displayOrder(size: number, turns: number): number[] {
  let order = Array.from({ length: size * size }, (_, i) => i);
  for (let t = 0; t < turns % 4; t++) {
    order = order.map((_, i) => order[(size - 1 - (i % size)) * size + Math.floor(i / size)]);
  }
  return order;
}

export function BoardView({ board, path, turns = 0, flash, hint, concealed, onPath, onSubmit }: Props) {
  const { size, cells } = board;
  const order = useMemo(() => displayOrder(size, turns), [size, turns]);
  const position = useMemo(() => {
    const result: { row: number; col: number }[] = [];
    order.forEach((cell, i) => (result[cell] = { row: Math.floor(i / size), col: i % size }));
    return result;
  }, [order, size]);

  const el = useRef<HTMLDivElement>(null);
  const tiles = useRef<(HTMLDivElement | null)[]>([]);

  // Release: the word's tiles show the verdict. Starting the next word cuts it short.
  useLayoutEffect(() => {
    if (!flash) return;
    if (flash.verdict === 'ok') sparkle(tiles.current[flash.path[flash.path.length - 1]]!);
    const running = flash.path.flatMap((cell) => animateRelease(tiles.current[cell]!, flash.verdict));
    return () => running.forEach((animation) => animation.cancel());
  }, [flash]);

  const previous = useRef<number[]>([]);
  useLayoutEffect(() => {
    const added = path.filter((cell) => !previous.current.includes(cell));
    previous.current = path;
    if (onPath) added.forEach((cell) => animatePick(tiles.current[cell]!));
  }, [path]);
  const live = useRef(path);
  live.current = path;
  const gesture = useRef<{ id: number; cell: number; dragged: boolean; submitOnUp: boolean } | null>(null);

  const update = (next: number[]) => {
    live.current = next;
    onPath?.(next);
  };

  const cellAt = (x: number, y: number, strict: boolean): number | null => {
    const rect = el.current!.getBoundingClientRect();
    const col = ((x - rect.left) / rect.width) * size;
    const row = ((y - rect.top) / rect.height) * size;
    if (col < 0 || row < 0 || col >= size || row >= size) return null;
    // While dragging, only the middle of a tile counts, so diagonals are easy.
    if (strict && Math.hypot((col % 1) - 0.5, (row % 1) - 0.5) > 0.4) return null;
    return order[Math.floor(row) * size + Math.floor(col)];
  };

  /** Ends the current gesture. A swipe submits, and so does tapping the last tile again. */
  const release = () => {
    const g = gesture.current;
    gesture.current = null;
    if (g?.dragged || g?.submitOnUp) {
      const word = live.current;
      update([]);
      onSubmit?.(word);
    }
  };

  const down = (e: PointerEvent) => {
    if (!onPath) return;
    const cell = cellAt(e.clientX, e.clientY, false);
    if (cell === null) return;
    if (gesture.current?.dragged) {
      // A second finger must not break a swipe. A new *first* finger means the old "up" got lost.
      if (!e.isPrimary) return;
      gesture.current = null;
      update([]);
    } else {
      // Fast two-thumb tapping lands the next finger before the last one lifts.
      release();
    }
    e.preventDefault();
    el.current!.setPointerCapture(e.pointerId);

    const current = live.current;
    const last = current[current.length - 1];
    gesture.current = { id: e.pointerId, cell, dragged: false, submitOnUp: cell === last };
    if (cell === last) return;
    const continues = current.length > 0 && isAdjacent(size, last, cell) && !current.includes(cell);
    update(continues ? [...current, cell] : [cell]);
  };

  const move = (e: PointerEvent) => {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const samples = e.getCoalescedEvents?.() ?? [];
    for (const sample of samples.length ? samples : [e]) {
      const cell = cellAt(sample.clientX, sample.clientY, true);
      const current = live.current;
      const last = current[current.length - 1];
      if (cell === null || cell === last) continue;
      if (cell === current[current.length - 2]) {
        g.dragged = true;
        update(current.slice(0, -1));
      } else if (isAdjacent(size, last, cell) && !current.includes(cell)) {
        g.dragged = true;
        update([...current, cell]);
      }
    }
  };

  const up = (e: PointerEvent) => {
    if (gesture.current?.id === e.pointerId) release();
  };

  const cancel = (e: PointerEvent) => {
    if (gesture.current?.id !== e.pointerId) return;
    gesture.current = null;
    update([]);
  };

  return (
    <div
      ref={el}
      class={`board ${concealed ? 'concealed' : ''}`}
      style={{ '--n': size }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={cancel}
      // The browser took the finger away without an "up" (e.g. a system gesture).
      onLostPointerCapture={(e) => e.target === el.current && cancel(e)}
      // Stops iOS treating quick taps as a double-tap zoom or magnifier gesture.
      onTouchStart={onPath ? (e) => e.preventDefault() : undefined}
    >
      {cells.map((face, cell) => {
        const { row, col } = position[cell];
        const state = path.includes(cell) ? 'selected' : '';
        return (
          <div key={cell} class={hint?.includes(cell) ? 'slot hint' : 'slot'} style={{ left: `${(col * 100) / size}%`, top: `${(row * 100) / size}%` }}>
            <div
              ref={(node) => {
                tiles.current[cell] = node;
              }}
              class={`tile ${state}`} style={{ animationDelay: `${(row + col) * 45}ms` }}>
              {concealed ? '' : face === 'QU' ? 'Qu' : face}
            </div>
          </div>
        );
      })}
    </div>
  );
}
