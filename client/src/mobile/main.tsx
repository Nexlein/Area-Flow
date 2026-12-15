// Starts the Android client: mounts its root component into the page the WebView loads.
import { render } from 'solid-js/web';
import { mount } from '../shared/mount.ts';
import { App } from './App.tsx';

render(() => <App />, mount());
