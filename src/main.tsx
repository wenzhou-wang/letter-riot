import '@fontsource-variable/montserrat';
import { render } from 'preact';
import './theme.css';
import './ui/styles.css';
import { App } from './ui/App';

render(<App />, document.getElementById('app')!);
