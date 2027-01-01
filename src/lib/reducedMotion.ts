import { MotionGlobalConfig } from 'motion/react'

// The global flag instead of <MotionConfig>: reducedMotion="user" keeps opacity and colour
// animations, and an element reads its config only when it mounts.
export function followReducedMotion(): () => void {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
  const apply = () => {
    MotionGlobalConfig.skipAnimations = preference.matches
  }

  apply()
  preference.addEventListener('change', apply)
  return () => {
    preference.removeEventListener('change', apply)
  }
}
