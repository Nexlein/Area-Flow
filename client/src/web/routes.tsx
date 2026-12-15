// Route table of the web client: the one place a screen is registered. Public screens sit at the top, the rest under the guard.
import { Route } from '@solidjs/router';
import { ProtectedRoute } from './ProtectedRoute.tsx';
import { ComponentGallery } from './screens/ComponentGallery.tsx';
import { Confirm } from './screens/Confirm.tsx';
import { IconGallery } from './screens/IconGallery.tsx';
import { Login } from './screens/Login.tsx';
import { Me } from './screens/Me.tsx';
import { NotFound } from './screens/NotFound.tsx';
import { Register } from './screens/Register.tsx';
import { ServiceCallback } from './screens/ServiceCallback.tsx';
import { Services } from './screens/Services.tsx';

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
      <Route path="/services" component={Services} />
      {/* The provider's consent page sends the user back here (WEB_URL/services/{service}/callback?state=…) */}
      <Route path="/services/:service/callback" component={ServiceCallback} />
    </Route>
    <Route path="*" component={NotFound} />
  </>
);
