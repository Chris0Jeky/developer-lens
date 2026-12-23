import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './App.css'
import './rooms/rooms.css'
import { YourLog } from './rooms/YourLog'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <YourLog />
  </StrictMode>,
)
