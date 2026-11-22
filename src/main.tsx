import { StrictMode } from 'react'
import './i18n'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Restaurar preferencia de filtro de luz azul
try {
  if (localStorage.getItem('quickly_blue_light') === '1') {
    document.documentElement.classList.add('blue-light-filter');
  }
} catch { /* ignore */ }

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
