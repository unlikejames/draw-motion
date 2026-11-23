import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../ui/ui.css'
import '../editor/editor.css'
import './dev/dev.css'
import { DevPage } from './dev/DevPage'
import { EditorApp } from './EditorApp'
import { routeFor } from './routes'

// "/" is the editor. "/dev" is the temporary test page (it stays until Spec 4).
const root = document.getElementById('root')
if (root) {
  createRoot(root).render(<StrictMode>{routeFor(window.location.pathname) === 'dev' ? <DevPage /> : <EditorApp />}</StrictMode>)
}
