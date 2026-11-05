const { REQUIRED_DRIVER_DOCUMENTS, requiredDocumentCountSql } = require('./driverKyc');

const FULLY_VERIFIED_DRIVER_SQL = `(${requiredDocumentCountSql()} = ${REQUIRED_DRIVER_DOCUMENTS.length})`;

function getDateRange(period) {
  const now = new Date();
  const days = period === '90d' ? 90 : period === '30d' ? 30 : 7;
  return { start: new Date(now.getTime() - days * 24 * 60 * 60 * 1000), end: now };
}

function regionFilterSql(region, parameter = '$2', tableAlias = 'r') {
  if (!region) return '';
  const prefix = tableAlias ? `${tableAlias}.` : '';
  return `AND (${prefix}pickup_address ILIKE '%' || ${parameter} || '%' OR ${prefix}drop_address ILIKE '%' || ${parameter} || '%')`;
}

function dayIndex(d) {
  const day = new Date(d).getDay();
  return day === 0 ? 6 : day - 1;
}

function weeklyArrays(rows) {
  const bookings = new Array(7).fill(0);
  const completed = new Array(7).fill(0);
  const cancelled = new Array(7).fill(0);
  rows.forEach((r) => {
    const i = dayIndex(r.createdAt);
    bookings[i]++;
    if (r.status === 'completed') completed[i]++;
    else if (r.status === 'cancelled') cancelled[i]++;
  });
  return { bookings, completed, cancelled };
}

module.exports = { FULLY_VERIFIED_DRIVER_SQL, getDateRange, regionFilterSql, dayIndex, weeklyArrays };
