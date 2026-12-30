const COLORS = ['#2457ff', '#7fa6ff', '#101014', '#ffc83d', '#2fc77e', '#ff7468'];

export function confetti(count = 70): void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < count; i++) {
    const piece = document.createElement('i');
    piece.className = 'confetti';
    piece.style.left = `${Math.random() * 100}vw`;
    piece.style.background = COLORS[i % COLORS.length];
    document.body.append(piece);
    piece.animate(
      [
        { transform: 'translate3d(0, -10vh, 0) rotate(0deg)' },
        { transform: `translate3d(${(Math.random() - 0.5) * 30}vw, 110vh, 0) rotate(${Math.random() * 900}deg)` },
      ],
      { duration: 1800 + Math.random() * 1600, delay: Math.random() * 500, easing: 'cubic-bezier(.3,.4,.7,1)', fill: 'both' },
    ).onfinish = () => piece.remove();
  }
}

/** An emoji with its sender's name, floating up the screen. Dialogs stay on top of it. False when it is left out. */
export function floatReaction(emoji: string, name: string, color: string): boolean {
  // Animations wait while the page is hidden, and would all play at once on return.
  // A dozen people tapping at once shouldn't bury the screen either.
  if (document.hidden || document.querySelectorAll('.floater').length >= 40) return false;
  const float = document.createElement('div');
  float.className = 'floater';
  float.setAttribute('aria-hidden', 'true');
  float.style.left = `${15 + Math.random() * 70}%`;
  const tag = document.createElement('span');
  tag.textContent = name;
  tag.style.background = color;
  float.append(emoji, tag);
  document.body.append(float);
  const sway = (Math.random() - 0.5) * 60;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  float.animate(
    still
      ? [{ opacity: 0, translate: '-50% -30vh' }, { opacity: 1, translate: '-50% -30vh', offset: 0.1 }, { opacity: 1, translate: '-50% -30vh', offset: 0.8 }, { opacity: 0, translate: '-50% -30vh' }]
      : [
          { opacity: 0, translate: '-50% 0', scale: 0.4 },
          { opacity: 1, translate: `calc(-50% + ${sway / 3}px) -12vh`, scale: 1.25, offset: 0.12 },
          { opacity: 1, translate: `calc(-50% + ${sway}px) -45vh`, scale: 1, offset: 0.7 },
          { opacity: 0, translate: '-50% -65vh', scale: 1 },
        ],
    { duration: 2600, easing: 'ease-out' },
  ).onfinish = () => float.remove();
  return true;
}
