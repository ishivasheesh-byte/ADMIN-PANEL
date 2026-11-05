const LIST_ONLY_NOTIFICATION_PATHS = [
  '/ride-requests',
  '/live-rides',
  '/ride-history',
  '/driver-verification',
  '/drivers',
  '/support',
  '/payments',
  '/subscriptions',
  '/wallet',
  '/coupons',
]

// Older notifications may still contain `/list-route/:id` URLs. Collapse only
// those known unsupported detail paths to their valid list route.
export function resolveNotificationTargetUrl(targetUrl) {
  if (!targetUrl || typeof window === 'undefined') return targetUrl

  try {
    const target = new URL(targetUrl, window.location.origin)
    if (target.origin !== window.location.origin) return targetUrl

    const listPath = LIST_ONLY_NOTIFICATION_PATHS.find((path) =>
      new RegExp(`^${path}/[^/]+/?$`).test(target.pathname),
    )
    if (!listPath) return `${target.pathname}${target.search}${target.hash}`

    return `${listPath}${target.search}${target.hash}`
  } catch {
    return targetUrl
  }
}
