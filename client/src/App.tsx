import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import ScrollToHash from "./components/ScrollToHash";
import { AuthProvider } from "./contexts/AuthContext";
import { ThemeProvider } from "./contexts/ThemeContext";
import Account from "./pages/Account";
import Agreement from "./pages/Agreement";
import Home from "./pages/Home";
import Join from "./pages/Join";
import StaffEmails from "./pages/StaffEmails";
import Streams from "./pages/Streams";
import Terms from "./pages/Terms";

function Router() {
  return (
    <Switch>
      <Route path={"/"} component={Home} />
      <Route path={"/streams"} component={Streams} />
      <Route path={"/account"} component={Account} />
      <Route path={"/terms"} component={Terms} />
      <Route path={"/join/:plan"} component={Join} />
      <Route path={"/staff/emails"} component={StaffEmails} />
      <Route path={"/agreements/:id"} component={Agreement} />
      <Route path={"/404"} component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark">
        <TooltipProvider>
          <Toaster />
          <AuthProvider>
            <ScrollToHash />
            <Router />
          </AuthProvider>
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
