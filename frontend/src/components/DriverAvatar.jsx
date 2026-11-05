import { useEffect, useState } from 'react'

function getInitials(name) {
  return name ? name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase() : 'DR'
}

function getDefaultAvatar(name = 'Driver') {
  const initials = getInitials(name)
  return `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="%233B82F6"/><stop offset="100%" stop-color="%231D4ED8"/></linearGradient></defs><circle cx="50" cy="50" r="50" fill="url(%23g)"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="%23ffffff" font-family="-apple-system,BlinkMacSystemFont,sans-serif" font-size="36" font-weight="700">${initials}</text></svg>`
}

function getDefaultPhotoSource(driver) {
  return driver?.avatarUrl || driver?.profilePhotoUrl
}

export default function DriverAvatar({
  driver,
  size = 36,
  className = '',
  getImageUrl = getDefaultPhotoSource,
}) {
  const avatarSrc = getImageUrl(driver) || getDefaultAvatar(driver?.name)
  const [currentSrc, setCurrentSrc] = useState(avatarSrc)

  useEffect(() => {
    setCurrentSrc(avatarSrc)
  }, [
    avatarSrc,
    driver?.avatarUrl,
    driver?.profilePhotoUrl,
    driver?.googlePhotoUrl,
    driver?.googleProfilePicture,
    driver?.picture,
    driver?.photoUrl,
    driver?.name,
  ])

  return (
    <div
      className={`rounded-full overflow-hidden shrink-0 bg-surface-container flex items-center justify-center border border-outline-variant/50 shadow-sm ${className}`}
      style={{ width: size, height: size }}
    >
      <img
        src={currentSrc}
        alt={driver?.name || 'Driver Avatar'}
        className="w-full h-full object-cover"
        onError={() => setCurrentSrc(getDefaultAvatar(driver?.name))}
      />
    </div>
  )
}
