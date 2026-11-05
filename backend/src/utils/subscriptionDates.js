function addDays(date, days) {
  const result = new Date(date)
  result.setDate(result.getDate() + days)
  return result
}

function getSubscriptionExpiryDate(planType, startDate) {
  switch (planType) {
    case 'daily': return addDays(startDate, 1)
    case 'weekly': return addDays(startDate, 7)
    case 'monthly': return addDays(startDate, 30)
    default: return addDays(startDate, 1)
  }
}

module.exports = { getSubscriptionExpiryDate }
