// Starts the web client: loads the theme and mounts its root component into the page.
import { render } from 'solid-js/web';
import { mount } from '../shared/mount.ts';
import '../shared/ui/theme.css';
import { App } from './App.tsx';

render(() => <App />, mount());
