import api from './api'

export async function fetchDriverDocumentBlob(documentId, side = 'front') {
  if (!documentId) throw new Error('Document record is missing its ID.')

  const response = await api.get(
    `/verification/document/${encodeURIComponent(documentId)}/download`,
    { params: { side }, responseType: 'blob' },
  )
  const contentType = response.headers['content-type'] || 'application/octet-stream'
  return { blob: new Blob([response.data], { type: contentType }), contentType }
}

export async function createDriverDocumentPreviewUrl(documentId, side = 'front') {
  const { blob, contentType } = await fetchDriverDocumentBlob(documentId, side)
  return { url: URL.createObjectURL(blob), contentType }
}

export async function downloadDriverDocument(documentId, side = 'front') {
  const response = await api.get(
    `/verification/document/${encodeURIComponent(documentId)}/download`,
    { params: { side }, responseType: 'blob' },
  )
  const disposition = response.headers['content-disposition'] || ''
  const filenameMatch = disposition.match(/filename="?([^";]+)"?/i)
  const contentType = response.headers['content-type'] || 'application/octet-stream'
  const extension = ({
    'application/pdf': '.pdf',
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
  })[contentType.split(';')[0].toLowerCase()] || ''
  const filename = filenameMatch?.[1] || `driver-document-${documentId}-${side}${extension}`
  const objectUrl = URL.createObjectURL(new Blob([response.data], { type: contentType }))
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
}
