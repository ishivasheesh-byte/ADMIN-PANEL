import { API_BASE_URL } from './api'

export function getProfileImageUrl(profile) {
  const value =
    profile?.avatarUrl ||
    profile?.profilePhotoUrl ||
    profile?.googlePhotoUrl ||
    profile?.googleProfilePicture ||
    profile?.picture ||
    profile?.photoUrl

  if (!value || typeof value !== 'string') return null
  if (/^(data:|blob:|https?:\/\/)/i.test(value)) return value

  const apiOrigin = API_BASE_URL.replace(/\/api\/?$/, '')
  return `${apiOrigin}${value.startsWith('/') ? value : `/${value}`}`
}
