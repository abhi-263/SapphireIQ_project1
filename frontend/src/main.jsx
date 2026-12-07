
import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Navigate, Routes, Route } from 'react-router-dom'
import App from './App.jsx'
import ListingDetails from './ListingDetails.jsx'
import Bookings from './Bookings.jsx'
import HostDashboard from './HostDashboard.jsx'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/listings/:id" element={<ListingDetails />} />
        <Route path="/bookings" element={<Bookings />} />
        <Route path="/host" element={<HostDashboard />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
)
