const crypto = require('crypto');

const generateRideNumber = () => {
  const num = crypto.randomBytes(4).readUInt32BE(0) % 9000 + 1000;
  return `RK-${num}`;
};

const generateTicketNumber = () => {
  const num = crypto.randomBytes(4).readUInt32BE(0) % 9000 + 1000;
  return `TK-${num}`;
};

const generateTransactionId = () => {
  return `TXN-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
};

const generateDriverCode = (index) => {
  return `DRV-${String(index).padStart(4, '0')}`;
};

const calculatePagination = (page, limit) => {
  const p = Math.max(1, parseInt(page) || 1);
  const l = Math.min(100, Math.max(1, parseInt(limit) || 20));
  const skip = (p - 1) * l;
  return { page: p, limit: l, skip };
};

const formatPaginationResponse = (total, page, limit) => {
  const totalPages = Math.ceil(total / limit);
  return {
    total,
    page,
    limit,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1,
  };
};

const buildSearchFilter = (search, fields) => {
  if (!search) return {};
  return {
    OR: fields.map((field) => ({
      [field]: { contains: search, mode: 'insensitive' },
    })),
  };
};

module.exports = {
  generateRideNumber,
  generateTicketNumber,
  generateTransactionId,
  generateDriverCode,
  calculatePagination,
  formatPaginationResponse,
  buildSearchFilter,
};
