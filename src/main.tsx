import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { LazyMotion, MotionConfig } from 'motion/react'
import { BrowserRouter } from 'react-router'
import App from './App'
import './styles/index.css'

const motionFeatures = () => import('./lib/motionFeatures').then(r => r.default)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LazyMotion features={motionFeatures} strict>
      {/* "user": animations stop when the phone asks for reduced motion. */}
      <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </MotionConfig>
    </LazyMotion>
  </StrictMode>,
)
