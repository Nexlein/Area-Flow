// Route guard: shows its screens only to a logged-in user and sends anyone else to login.
// It spares the user a screen that would only fail; the real protection is the server, which answers 401 to a caller without a valid session.
import { Navigate, type RouteSectionProps } from '@solidjs/router';
import { Show } from 'solid-js';
import { session } from '../shared/session/session.ts';

export function ProtectedRoute(props: RouteSectionProps) {
  return (
    // Reactive: a 401 that ends the session mid-visit sends the user to login at once
    <Show when={session.isLoggedIn()} fallback={<Navigate href="/login" />}>
      {props.children}
    </Show>
  );
}
