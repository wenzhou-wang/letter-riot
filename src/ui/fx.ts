const COLORS = ['#36fe85', '#15feca', '#ffd84d', '#ffffff', '#25a7fc', '#ed49a3'];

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
