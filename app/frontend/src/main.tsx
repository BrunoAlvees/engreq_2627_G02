import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import StyleGuide from './ui/StyleGuide.tsx'

// /ui shows the base components (src/ui); every other path is the app.
const page = window.location.pathname.startsWith('/ui') ? <StyleGuide /> : <App />

createRoot(document.getElementById('root')!).render(
  <StrictMode>{page}</StrictMode>,
)
