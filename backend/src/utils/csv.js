function escapeCsvField(value) {
  return `"${String(value || '').replace(/"/g, '""')}"`
}

module.exports = { escapeCsvField }
