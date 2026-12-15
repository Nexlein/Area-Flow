// Route table of the web client: the one place a screen is registered. Public screens sit at the top, the rest under the guard.
import { Route } from '@solidjs/router';
import { ProtectedRoute } from './ProtectedRoute.tsx';
import { ComponentGallery } from './screens/ComponentGallery.tsx';
import { Confirm } from './screens/Confirm.tsx';
import { IconGallery } from './screens/IconGallery.tsx';
import { CenteredDemo, ListDemo, SidebarDemo } from './screens/LayoutDemos.tsx';
import { LayoutGallery } from './screens/LayoutGallery.tsx';
import { Login } from './screens/Login.tsx';
import { Me } from './screens/Me.tsx';
import { NotFound } from './screens/NotFound.tsx';
import { Register } from './screens/Register.tsx';
import { WorkflowBuilder } from './screens/WorkflowBuilder.tsx';

export const routes = (
  <>
    <Route path="/login" component={Login} />
    <Route path="/register" component={Register} />
    {/* The emailed link opens it (WEB_URL/confirm?token=…), logged in or not */}
    <Route path="/confirm" component={Confirm} />
    {/* Every screen below needs a session: add yours here */}
    <Route path="/" component={ProtectedRoute}>
      <Route path="/" component={Me} />
      <Route path="/components" component={ComponentGallery} />
      <Route path="/icons" component={IconGallery} />
      <Route path="/workflows/new" component={WorkflowBuilder} />
      <Route path="/layout" component={LayoutGallery} />
      {/* The gallery's previews: a real screen in each layout */}
      <Route path="/layout/centered" component={CenteredDemo} />
      <Route path="/layout/list" component={ListDemo} />
      <Route path="/layout/sidebar" component={SidebarDemo} />
    </Route>
    <Route path="*" component={NotFound} />
  </>
);
