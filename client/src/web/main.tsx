// Starts the web client: loads the design tokens and base styles, and mounts its root component into the page.
import { render } from 'solid-js/web';
import { mount } from '../shared/mount.ts';
import '../shared/design/tokens.css';
import '../shared/design/base.css';
import { App } from './App.tsx';

render(() => <App />, mount());
