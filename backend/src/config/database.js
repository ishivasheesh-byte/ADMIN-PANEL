const { PrismaClient } = require('@prisma/client');

if (process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('sslmode=')) {
  const sep = process.env.DATABASE_URL.includes('?') ? '&' : '?';
  process.env.DATABASE_URL += `${sep}sslmode=require`;
}

const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
});

module.exports = prisma;
