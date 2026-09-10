class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

const errorHandler = (err, req, res, _next) => {
  const isDev = process.env.NODE_ENV === 'development';
  const statusCode = err.statusCode || 500;

  // Structured logging: request id, route and status are always logged; the full
  // stack trace is only logged in development. No secrets, queries or tokens.
  console.error(`[error] req=${req.id || '-'} ${req.method} ${req.originalUrl} -> ${statusCode} (${err.name}: ${err.message})`);
  if (isDev) console.error(err);

  // Already an AppError (operational)
  if (err instanceof AppError) {
    return res.status(statusCode).json({
      success: false,
      message: err.message,
    });
  }

  // Prisma known errors
  if (err.code === 'P2002') {
    const field = err.meta?.target?.[0] || 'field';
    return res.status(409).json({ success: false, message: `A record with this ${field} already exists.` });
  }
  if (err.code === 'P2025') {
    return res.status(404).json({ success: false, message: 'Record not found.' });
  }
  if (err.code === 'P2003') {
    return res.status(400).json({ success: false, message: 'Related record not found.' });
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({ success: false, message: 'Invalid token.' });
  }
  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({ success: false, message: 'Token expired.', expired: true });
  }

  // Validation errors
  if (err.name === 'ValidationError') {
    return res.status(400).json({ success: false, message: err.message });
  }

  const message = isDev ? err.message : 'Internal server error';

  res.status(statusCode).json({
    success: false,
    message,
    ...(isDev && { stack: err.stack }),
  });
};

module.exports = { AppError, errorHandler };
