// Route table of the web client: the one place a screen is registered. Public screens sit at the top, the rest under the guard.
import { Route } from '@solidjs/router';
import { ProtectedRoute } from './ProtectedRoute.tsx';
import { ComponentGallery } from './screens/ComponentGallery.tsx';
import { Confirm } from './screens/Confirm.tsx';
import { Login } from './screens/Login.tsx';
import { Me } from './screens/Me.tsx';
import { NotFound } from './screens/NotFound.tsx';
import { Register } from './screens/Register.tsx';
import { RunHistory } from './screens/RunHistory.tsx';
import { WorkflowList } from './screens/WorkflowList.tsx';

export const routes = (
  <>
    <Route path="/login" component={Login} />
    <Route path="/register" component={Register} />
    {/* The emailed link opens it (WEB_URL/confirm?token=…), logged in or not */}
    <Route path="/confirm" component={Confirm} />
    {/* Every screen below needs a session: add yours here */}
    <Route path="/" component={ProtectedRoute}>
      <Route path="/" component={Me} />
      <Route path="/workflows" component={WorkflowList} />
      <Route path="/workflows/:id/runs" component={RunHistory} />
      <Route path="/components" component={ComponentGallery} />
    </Route>
    <Route path="*" component={NotFound} />
  </>
);
