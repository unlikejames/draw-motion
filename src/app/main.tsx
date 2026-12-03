import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../ui/ui.css'
import '../editor/editor.css'
import '../editor/motion.css'
import './dev/dev.css'
import { DevPage } from './dev/DevPage'
import { App } from './EditorApp'
import { routeFor } from './routes'

// "/" is the start screen, then the editor (Spec 4 task 13). "/dev" is the temporary test page.
const root = document.getElementById('root')
if (root) {
  createRoot(root).render(<StrictMode>{routeFor(window.location.pathname) === 'dev' ? <DevPage /> : <App />}</StrictMode>)
}
