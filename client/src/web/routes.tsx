// Route table of the web client: the one place a screen is registered. Public screens sit at the top, the rest under the guard.
import { Route } from '@solidjs/router';
import { BlockPage } from './builder/BlockPage.tsx';
import { StackPage } from './builder/StackPage.tsx';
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
import { ServiceCallback } from './screens/ServiceCallback.tsx';
import { Services } from './screens/Services.tsx';
import { RunHistory } from './screens/RunHistory.tsx';
import { WorkflowList } from './screens/WorkflowList.tsx';
import {
  BUILDER_PATH,
  EDIT_ROUTE,
  WorkflowBuilder,
  WorkflowEditor,
} from './screens/WorkflowBuilder.tsx';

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
      <Route path="/icons" component={IconGallery} />
      <Route path="/services" component={Services} />
      {/* The provider's consent page sends the user back here (WEB_URL/services/{service}/callback?state=…) */}
      <Route path="/services/:service/callback" component={ServiceCallback} />
      {/* The builder: the stack of blocks, and under it the page of each block. One parent keeps the draft for both */}
      <Route path={BUILDER_PATH} component={WorkflowBuilder}>
        <Route path="/" component={StackPage} />
        <Route path="/:blockId" component={BlockPage} />
      </Route>
      {/* The same builder, filled with a stored workflow */}
      <Route path={EDIT_ROUTE} component={WorkflowEditor}>
        <Route path="/" component={StackPage} />
        <Route path="/:blockId" component={BlockPage} />
      </Route>
      <Route path="/layout" component={LayoutGallery} />
      {/* The gallery's previews: a real screen in each layout */}
      <Route path="/layout/centered" component={CenteredDemo} />
      <Route path="/layout/list" component={ListDemo} />
      <Route path="/layout/sidebar" component={SidebarDemo} />
    </Route>
    <Route path="*" component={NotFound} />
  </>
);
