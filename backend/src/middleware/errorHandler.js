function notFoundHandler(req, res) {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

function errorHandler(err, req, res, _next) {
  const status = err.statusCode || err.status || 500;
  const payload = {
    error: err.message || "Internal server error",
  };
  if (process.env.NODE_ENV === "development" && status >= 500) {
    payload.stack = err.stack;
  }
  res.status(status).json(payload);
}

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = { notFoundHandler, errorHandler, asyncHandler };
