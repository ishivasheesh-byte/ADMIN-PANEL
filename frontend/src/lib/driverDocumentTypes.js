const DRIVER_DOCUMENT_TYPE_ALIASES = {
  license: ['license', 'driving_licence', 'driving_license'],
  aadhaar: ['aadhaar', 'aadhar'],
  rc: ['rc', 'rc_book'],
  rc_book: ['rc', 'rc_book'],
  pan: ['pan', 'pan_card'],
  pan_card: ['pan', 'pan_card'],
  insurance: ['insurance', 'vehicle_insurance', 'insurance_certificate'],
  vehicle_insurance: ['insurance', 'vehicle_insurance', 'insurance_certificate'],
  vehicle_photos: ['vehicle_photo', 'vehicle_photos', 'vehicle_image', 'vehicle_images'],
}

export function matchesDriverDocumentType(doc, key, fallbackType = key) {
  const type = String(doc?.documentType || doc?.docType || '').toLowerCase().replace(/[-\s]/g, '_')
  return DRIVER_DOCUMENT_TYPE_ALIASES[key]?.includes(type) || type === fallbackType
}
