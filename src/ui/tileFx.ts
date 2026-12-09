import type { Verdict } from '../core/rules';

// Timings and sizes were measured frame by frame from gameplay footage.

/** [from, held color, letter color, ms to reach it, ms it starts fading, ms back to normal] */
const FLASH: Record<Verdict, [string, string, string, number, number, number]> = {
  ok: ['var(--release-flash)', 'var(--selected)', 'var(--ink)', 130, 540, 610],
  duplicate: ['var(--picked)', 'var(--flash-duplicate)', 'var(--ink)', 60, 370, 410],
  invalid: ['var(--picked)', 'var(--flash-bad)', 'var(--tile-text)', 60, 330, 410],
  short: ['var(--picked)', 'var(--flash-bad)', 'var(--tile-text)', 60, 330, 410],
};

/** Bulge wide, squash below size, rebound, settle. */
const JELLY: Keyframe[] = [
  { offset: 0, transform: 'scale(1.12, 1.09)' },
  { offset: 0.3, transform: 'scale(1.22, 1.05)' },
  { offset: 0.36, transform: 'scale(1.2, 1.16)' },
  { offset: 0.6, transform: 'scale(0.91, 0.93)' },
  { offset: 0.8, transform: 'scale(1.07, 1.06)' },
  { offset: 1, transform: 'scale(1, 1)' },
];
const JELLY_MS = 333;

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A tile joining the word dips for a moment. */
export function animatePick(tile: HTMLElement): void {
  if (still()) return;
  tile.animate([{ transform: 'scale(0.92)' }, { transform: 'scale(0.92)', offset: 0.9 }, { transform: 'scale(1)' }], 115);
}

/** Verdict color on release, plus the jelly bounce when the word counts. */
export function animateRelease(tile: HTMLElement, verdict: Verdict): Animation[] {
  const [from, held, ink, ramp, fade, end] = FLASH[verdict];
  const color = tile.animate(
    [
      { offset: 0, backgroundColor: from, color: 'var(--tile-text)' },
      { offset: ramp / end, backgroundColor: held, color: ink },
      { offset: fade / end, backgroundColor: held, color: ink },
      { offset: 1, backgroundColor: 'var(--tile)', color: 'var(--tile-text)' },
    ],
    end,
  );
  if (verdict !== 'ok' || still()) return [color];
  return [
    color,
    tile.animate(JELLY, JELLY_MS),
    // Lift above the neighbours while bulging.
    tile.parentElement!.animate([{ zIndex: 2 }, { zIndex: 2 }], JELLY_MS),
  ];
}

/** Small burst of specks from the last letter of an accepted word. */
export function sparkle(tile: HTMLElement): void {
  if (still()) return;
  const box = tile.getBoundingClientRect();
  for (let i = 0; i < 10; i++) {
    const speck = document.createElement('i');
    speck.className = 'speck';
    speck.style.left = `${box.x + box.width / 2}px`;
    speck.style.top = `${box.y + box.height / 2}px`;
    document.body.append(speck);
    const angle = (i / 10) * Math.PI * 2 + Math.random();
    const reach = box.width * (0.6 + Math.random() * 0.3);
    speck.animate(
      [
        { transform: 'translate(0, 0) scale(1)', opacity: 1 },
        { transform: `translate(${Math.cos(angle) * reach}px, ${Math.sin(angle) * reach}px) scale(0.3)`, opacity: 0 },
      ],
      { duration: 320, easing: 'ease-out', fill: 'forwards' },
    ).onfinish = () => speck.remove();
  }
}
