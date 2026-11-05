const REQUIRED_DRIVER_DOCUMENTS = [
  { key: 'license', types: ['DRIVING_LICENCE', 'DRIVING_LICENSE', 'LICENSE'] },
  { key: 'aadhaar', types: ['AADHAAR', 'AADHAR'] },
  { key: 'rc', types: ['RC_BOOK', 'RC'] },
  { key: 'pan', types: ['PAN', 'PAN_CARD'] },
  { key: 'insurance', types: ['INSURANCE', 'VEHICLE_INSURANCE', 'INSURANCE_CERTIFICATE'] },
  { key: 'vehicle_photos', types: ['VEHICLE_PHOTO', 'VEHICLE_PHOTOS', 'VEHICLE_IMAGE', 'VEHICLE_IMAGES'] },
]

function normalizeDocumentType(type) {
  return String(type || '').trim().toUpperCase().replace(/[\s-]+/g, '_')
}

function getRequiredDocumentKey(doc) {
  const type = normalizeDocumentType(doc?.docType || doc?.documentType)
  return REQUIRED_DRIVER_DOCUMENTS.find((requirement) => requirement.types.includes(type))?.key || null
}

function countApprovedRequiredDocuments(docs = []) {
  const approved = new Set(
    docs
      .filter((doc) => normalizeDocumentType(doc?.verificationStatus || doc?.status) === 'APPROVED')
      .map(getRequiredDocumentKey)
      .filter(Boolean)
  )
  return approved.size
}

function hasApprovedRequiredDocument(docs = [], key) {
  return docs.some(
    (doc) =>
      getRequiredDocumentKey(doc) === key &&
      String(doc.verificationStatus).toUpperCase() === 'APPROVED'
  )
}

function requiredDocumentCountSql(alias = 'dd') {
  const cases = REQUIRED_DRIVER_DOCUMENTS.map(({ key, types }) =>
    `WHEN UPPER(${alias}.doc_type) IN (${types.map((type) => `'${type}'`).join(', ')}) THEN '${key}'`
  ).join('\n      ')

  return `(
    SELECT COUNT(DISTINCT CASE
      ${cases}
      ELSE NULL
    END)
    FROM driver_documents ${alias}
    WHERE ${alias}.driver_id = d.id
      AND UPPER(${alias}.verification_status) = 'APPROVED'
  )`
}

module.exports = {
  REQUIRED_DRIVER_DOCUMENTS,
  countApprovedRequiredDocuments,
  hasApprovedRequiredDocument,
  getRequiredDocumentKey,
  requiredDocumentCountSql,
}
