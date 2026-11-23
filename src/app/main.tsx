import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../ui/ui.css'
import './dev/dev.css'
import { DevPage } from './dev/DevPage'

// TEMPORARY: the dev test page is the whole app for now. The real start screen and editor replace it later.
const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <StrictMode>
      <DevPage />
    </StrictMode>,
  )
}
