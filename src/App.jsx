import { Route, Routes } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import RequireAuth from './components/RequireAuth.jsx'
import AccountPage from './pages/AccountPage.jsx'
import AiCallPage from './pages/AiCallPage.jsx'
import AuthCallbackPage from './pages/AuthCallbackPage.jsx'
import HomePage from './pages/HomePage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'
import PrivacyPage from './pages/PrivacyPage.jsx'
import ProgressPage from './pages/ProgressPage.jsx'
import ScamCheckerPage from './pages/ScamCheckerPage.jsx'
import SimulationPage from './pages/SimulationPage.jsx'
import SimulationsPage from './pages/SimulationsPage.jsx'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="simulations" element={<SimulationsPage />} />
        <Route path="simulations/:id" element={<SimulationPage />} />
        <Route
          path="ai-call"
          element={
            <RequireAuth>
              <AiCallPage />
            </RequireAuth>
          }
        />
        <Route
          path="check"
          element={
            <RequireAuth>
              <ScamCheckerPage />
            </RequireAuth>
          }
        />
        <Route path="progress" element={<ProgressPage />} />
        <Route path="privacy" element={<PrivacyPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="auth/callback" element={<AuthCallbackPage />} />
        <Route
          path="account"
          element={
            <RequireAuth>
              <AccountPage />
            </RequireAuth>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
