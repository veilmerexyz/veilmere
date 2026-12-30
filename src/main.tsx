import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/bricolage-grotesque/wdth.css'
import '@fontsource-variable/geist/index.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import './styles.css'
import { App } from './App.tsx'

// A reload starts at the top of the page, so each section's entrance plays again as it scrolls in.
// Links to a #section still land on that section.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
if (!location.hash) window.scrollTo(0, 0)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// The glare on glass boxes follows the pointer: the box under it gets its own coordinates.
if (matchMedia('(hover: hover) and (pointer: fine)').matches)
  addEventListener('pointermove', (e) => {
    const box = (e.target as Element).closest?.<HTMLElement>('.pg-card, .hm-code, .win, .try-box, .live, .pcols > div, .rv-next, .hm-rd > section, .rel li, .doc-start a, .hm-rd a')
    if (!box) return
    const r = box.getBoundingClientRect()
    box.style.setProperty('--mx', `${e.clientX - r.left}px`)
    box.style.setProperty('--my', `${e.clientY - r.top}px`)
  }, { passive: true })
