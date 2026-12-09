// Route table of the web client: the one place a screen is registered. Public screens sit at the top, the rest under the guard.
import { Route } from '@solidjs/router';
import { ProtectedRoute } from './ProtectedRoute.tsx';
import { ComponentGallery } from './screens/ComponentGallery.tsx';
import { Login } from './screens/Login.tsx';
import { Me } from './screens/Me.tsx';
import { NotFound } from './screens/NotFound.tsx';
import { WorkflowEdit } from './screens/WorkflowEdit.tsx';

export const routes = (
  <>
    <Route path="/login" component={Login} />
    {/* Every screen below needs a session: add yours here */}
    <Route path="/" component={ProtectedRoute}>
      <Route path="/" component={Me} />
      <Route path="/components" component={ComponentGallery} />
      <Route path="/workflows/new" component={WorkflowEdit} />
      <Route path="/workflows/:id" component={WorkflowEdit} />
    </Route>
    <Route path="*" component={NotFound} />
  </>
);
