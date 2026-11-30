import { useLayoutEffect } from 'react'
import { getTabState, saveTabState } from './tabSessions.js'

/*
 * Puts the page back where she left this tab. The position is saved as she
 * scrolls (not on leaving: by then the next screen may already have replaced
 * the page and the browser clamped the scroll). ready = false while the
 * content isn't on screen yet; restoring waits until it is.
 */
export function useTabScroll(tab, ready = true) {
  useLayoutEffect(() => {
    if (!ready) return
    window.scrollTo(0, getTabState(tab).scrollY)
    const onScroll = () => saveTabState(tab, { scrollY: window.scrollY })
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [tab, ready])
}
