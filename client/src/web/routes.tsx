// Route table of the web client: the one place a screen is registered. Public screens sit at the top, the rest under the guard.
// The front is being redone on the design system: each screen comes back here as it is rebuilt, the guarded ones inside a ProtectedRoute.
import { Navigate, Route } from '@solidjs/router';
import {
  Buttons,
  Cards,
  Forms,
  Navigation,
  Services,
  Surfaces,
} from './screens/designSystem/Components.tsx';
import { DesignSystemLayout } from './screens/designSystem/DesignSystemLayout.tsx';
import {
  Colours,
  Elevation,
  Shape,
  Spacing,
  Typography,
} from './screens/designSystem/Foundations.tsx';
import { Overview } from './screens/designSystem/Overview.tsx';
import { DS_PATH } from './screens/designSystem/parts.ts';
import { Home } from './screens/Home.tsx';
import { Login } from './screens/Login.tsx';
import { Register } from './screens/Register.tsx';
import { Workflows } from './screens/Workflows.tsx';
import { ProtectedRoute } from './ProtectedRoute.tsx';

export const routes = (
  <>
    <Route path="/" component={Home} />
    <Route path="/login" component={Login} />
    <Route path="/register" component={Register} />
    {/* Only for a logged-in user: anyone else is sent to login */}
    <Route component={ProtectedRoute}>
      <Route path="/workflows" component={Workflows} />
    </Route>
    {/* The design system: public, since it shows no data, so it can be reviewed without an account.
        One child per slug of parts.ts, which the sidebar lists */}
    <Route path={DS_PATH} component={DesignSystemLayout}>
      <Route path="/" component={Overview} />
      <Route path="/colours" component={Colours} />
      <Route path="/typography" component={Typography} />
      <Route path="/shape" component={Shape} />
      <Route path="/elevation" component={Elevation} />
      <Route path="/spacing" component={Spacing} />
      <Route path="/buttons" component={Buttons} />
      <Route path="/surfaces" component={Surfaces} />
      <Route path="/cards" component={Cards} />
      <Route path="/forms" component={Forms} />
      <Route path="/navigation" component={Navigation} />
      <Route path="/services" component={Services} />
    </Route>
    {/* Until the screens are rebuilt (/confirm and the builder included), every other address shows the design system */}
    <Route path="*" component={() => <Navigate href={DS_PATH} />} />
  </>
);
