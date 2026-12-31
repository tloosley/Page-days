import { HashRouter, Navigate, Route, Routes } from "react-router";
import { BookScreen } from "./screens/Book";
import { ChallengesScreen } from "./screens/Challenges";
import { CompareScreen } from "./screens/Compare";
import { LibraryScreen } from "./screens/Library";
import { PassagesScreen } from "./screens/Passages";
import { SettingsScreen } from "./screens/Settings";
import { StatsScreen } from "./screens/Stats";
import { TodayScreen } from "./screens/Today";
import { WordsScreen } from "./screens/Words";
import { YearScreen } from "./screens/Year";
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
                  <Route path="library" element={<LibraryScreen />} />
                  <Route path="books/:id" element={<BookScreen />} />
                  <Route path="passages" element={<PassagesScreen />} />
                  <Route path="words" element={<WordsScreen />} />
                  <Route path="challenges" element={<ChallengesScreen />} />
                  <Route path="compare" element={<CompareScreen />} />
                  <Route path="stats" element={<StatsScreen />} />
                  <Route path="year/:year" element={<YearScreen />} />
                  <Route path="settings" element={<SettingsScreen />} />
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
