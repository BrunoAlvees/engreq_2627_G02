import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import LanguageProvider from './i18n/LanguageProvider.tsx'
import StyleGuide from './ui/StyleGuide.tsx'

// /ui shows the base components (src/ui); every other path is the app.
const page = window.location.pathname.startsWith('/ui') ? <StyleGuide /> : <App />

// LanguageProvider: Portuguese or English interface (TP1 NFR-13).
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider>{page}</LanguageProvider>
  </StrictMode>,
)
