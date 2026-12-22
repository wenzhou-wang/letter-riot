import '@fontsource-variable/montserrat';
import { render } from 'preact';
import './theme.css';
import './ui/styles.css';
import { App } from './ui/App';

render(<App />, document.getElementById('app')!);

// Keeps a copy of the game for playing with no signal. Not in development, where it would serve stale files.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', () => void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}
