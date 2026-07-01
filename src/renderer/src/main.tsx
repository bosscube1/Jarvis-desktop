import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { initSettingsSync } from './state/settings'
import './styles/global.css'

initSettingsSync()

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
