import { Navigate } from 'react-router-dom'
import ProgressPanel from '../components/ProgressPanel.jsx'
import { useAuth } from '../context/AuthContext.jsx'

export default function ProgressPage() {
  const { user, loading } = useAuth()

  // Signed-in users view Progress inside their unified Profile page (/account).
  if (!loading && user) {
    return <Navigate to="/account" replace />
  }

  return <ProgressPanel showHeader />
}
