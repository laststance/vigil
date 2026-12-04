/**
 * App entry point.
 *
 * Promoted from `_trials/app/main.tsx`: no more hash-based pattern router (there is only one
 * view now), so this is just the standard Vite/React bootstrap.
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from './App'

import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
