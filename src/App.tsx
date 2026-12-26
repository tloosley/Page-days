import { HashRouter, Navigate, Route, Routes } from "react-router";
import { TodayScreen } from "./screens/Today";
import { AppDataProvider } from "./ui/AppData";
import { ErrorBoundary } from "./ui/ErrorBoundary";
import { Layout } from "./ui/Layout";
import { SheetsProvider } from "./ui/SheetsProvider";
import { ToastProvider } from "./ui/Toast";

export function App() {
  return (
    <ErrorBoundary>
      <HashRouter>
        <AppDataProvider>
          <ToastProvider>
            <SheetsProvider>
              <Routes>
                <Route element={<Layout />}>
                  <Route index element={<TodayScreen />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Routes>
            </SheetsProvider>
          </ToastProvider>
        </AppDataProvider>
      </HashRouter>
    </ErrorBoundary>
  );
}
