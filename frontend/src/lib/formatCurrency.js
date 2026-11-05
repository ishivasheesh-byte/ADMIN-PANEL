export function formatCurrency(amount, { maximumFractionDigits = 0 } = {}) {
  return `₹${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits,
  })}`
}
