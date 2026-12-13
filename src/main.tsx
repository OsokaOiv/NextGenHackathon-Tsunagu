import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import './styles.css'
import Landing from './pages/Landing'
import Report from './pages/Report'
import CasePage from './pages/CasePage'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Coop from './pages/Coop'
import QrPoster from './pages/QrPoster'
import { NotConnected } from './components/NotConnected'
import { isConfigured } from './lib/supabase'

// Before the VITE_ env vars are set the app renders a "not connected" state
// instead of crashing — expected between Guide B steps 3 and 4.
function App() {
  if (!isConfigured) return <NotConnected />
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/r/:companySlug" element={<Report />} />
      <Route path="/c/:caseId" element={<CasePage />} />
      <Route path="/login" element={<Login />} />
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/coop" element={<Coop />} />
      <Route path="/qr" element={<QrPoster />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
)