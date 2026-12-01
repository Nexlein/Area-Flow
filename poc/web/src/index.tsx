// Mounts the web page, or the Android entry when built with `--mode mobile` (Vite drops the builder from that bundle).
import { render } from 'solid-js/web';
import App from './App.tsx';
import Mobile from './Mobile.tsx';
import './styles.css';

const Root = import.meta.env.MODE === 'mobile' ? Mobile : App;
render(() => <Root />, document.getElementById('root')!);
