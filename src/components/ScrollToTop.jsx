import { useLayoutEffect } from 'react'
import { useLocation } from 'react-router-dom'

// Every new screen opens at the top. The two browse tabs restore their own
// position (useTabScroll), so they're skipped here.
const SELF_RESTORING = ['/', '/recipes']

export default function ScrollToTop() {
  const { pathname } = useLocation()
  useLayoutEffect(() => {
    if (!SELF_RESTORING.includes(pathname)) window.scrollTo(0, 0)
  }, [pathname])
  return null
}
