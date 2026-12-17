import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

export default function RequireAuth({ children }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-hairline-strong bg-surface-card p-8 text-center">
        <p className="font-mono text-xs uppercase tracking-[0.05em] text-mute">Loading…</p>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname, authRequired: true }} />
  }

  return children
}
