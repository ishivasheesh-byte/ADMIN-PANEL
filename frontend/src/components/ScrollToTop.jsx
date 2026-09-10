import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

export default function ScrollToTop({ scrollRef }) {
  const { pathname } = useLocation()

  useEffect(() => {
    const el = scrollRef?.current
    if (el) el.scrollTo(0, 0)
    else window.scrollTo(0, 0)
  }, [pathname, scrollRef])

  return null
}
