import { createRoot } from 'react-dom/client'
import '../../src/app/theme.css'
import { Game } from '../../src/games/fishing/Game.tsx'

createRoot(document.getElementById('hud-demo')!).render(<Game gameId="fishing" />)
// Switching between review links should use the chosen spawn and fixtures.
window.addEventListener('hashchange', () => location.reload())
