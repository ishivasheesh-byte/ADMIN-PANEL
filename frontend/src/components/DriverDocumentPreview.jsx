import { useEffect, useState } from 'react'
import { createDriverDocumentPreviewUrl } from '../lib/driverDocumentDownload'

export default function DriverDocumentPreview({ documentId, side = 'front', className = '' }) {
  const [preview, setPreview] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!documentId) {
      setPreview(null)
      setError('This scan has no document record to preview.')
      setLoading(false)
      return undefined
    }

    let cancelled = false
    let objectUrl = null
    setPreview(null)
    setError('')
    setLoading(true)

    createDriverDocumentPreviewUrl(documentId, side)
      .then((result) => {
        objectUrl = result.url
        if (!cancelled) setPreview(result)
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.response?.data?.message || err.message || 'Could not load this document preview.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [documentId, side])

  if (loading) {
    return (
      <div className={`flex min-h-48 items-center justify-center rounded-xl border border-outline-variant bg-surface-container ${className}`}>
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" aria-label="Loading document preview" />
      </div>
    )
  }

  if (error || !preview) {
    return (
      <div role="alert" className={`rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-xs text-secondary ${className}`}>
        {error || 'Document preview is unavailable.'}
      </div>
    )
  }

  if (preview.contentType.startsWith('application/pdf')) {
    return (
      <div className={`space-y-2 ${className}`}>
        <iframe src={preview.url} title="Driver document preview" className="h-72 w-full rounded-xl border border-outline-variant bg-surface-container" />
        <div className="flex justify-end">
          <a href={preview.url} target="_blank" rel="noreferrer" className="text-xs font-semibold text-primary hover:underline">
            Open PDF in New Tab
          </a>
        </div>
      </div>
    )
  }

  return (
    <div className={`relative flex max-h-[30rem] items-center justify-center overflow-hidden rounded-xl border border-outline-variant bg-black/5 ${className}`}>
      <img src={preview.url} alt="Driver document scan" className="max-h-[30rem] w-auto object-contain" />
      <a href={preview.url} target="_blank" rel="noreferrer" className="absolute bottom-2 right-2 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-black">
        Open Full Size
      </a>
    </div>
  )
}
