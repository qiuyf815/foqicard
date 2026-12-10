import { lazy, Suspense } from "react";
import { Route, Router, Switch, useLocation } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import PortalShell from "./features/portal/PortalShell";
import {
  ApplicationPage,
  ApplicationSuccessPage,
  CardDetailPage,
  HomePage,
} from "./features/portal/PortalPages";
import MyCardsPage from "./features/portal/MyCardsPage";
import NotFound from "./pages/NotFound";

const AdminDashboardPage = lazy(() =>
  import("./features/admin/AdminPages").then(module => ({
    default: module.AdminDashboardPage,
  }))
);
const AdminLoginPage = lazy(() =>
  import("./features/admin/AdminPages").then(module => ({
    default: module.AdminLoginPage,
  }))
);

function AdminPageLoading() {
  return (
    <main className="admin-state-page">
      <div className="admin-loading">正在載入管理後台…</div>
    </main>
  );
}

function PortalRoutes() {
  const [path] = useLocation();
  if (path === "/admin/login")
    return (
      <Suspense fallback={<AdminPageLoading />}>
        <AdminLoginPage />
      </Suspense>
    );
  if (path === "/admin")
    return (
      <Suspense fallback={<AdminPageLoading />}>
        <AdminDashboardPage />
      </Suspense>
    );
  const isPortalRoute =
    path === "/" ||
    path === "/portal" ||
    path === "/portal/my-cards" ||
    path === "/404" ||
    path.startsWith("/portal/card/") ||
    path.startsWith("/portal/apply/") ||
    path.startsWith("/portal/success/");

  if (!isPortalRoute) return <NotFound />;

  return (
    <PortalShell>
      <Switch>
        <Route path="/" component={HomePage} />
        <Route path="/portal/my-cards">{() => <MyCardsPage />}</Route>
        <Route path="/portal" component={HomePage} />
        <Route path="/portal/card/:id">
          {params => <CardDetailPage id={params.id} />}
        </Route>
        <Route path="/portal/apply/:id">
          {params => <ApplicationPage id={params.id} />}
        </Route>
        <Route path="/portal/success/:applicationNo">
          {params => (
            <ApplicationSuccessPage applicationNo={params.applicationNo} />
          )}
        </Route>
        <Route path="/404" component={NotFound} />
        <Route component={NotFound} />
      </Switch>
    </PortalShell>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <Router base="/foqicard">
          <PortalRoutes />
        </Router>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
