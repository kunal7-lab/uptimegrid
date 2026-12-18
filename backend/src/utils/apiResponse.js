export function sendSuccess(
  res,
  { statusCode = 200, message = 'Operation completed', data = null, meta = {} } = {}
) {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
    meta,
  });
}

export function sendError(
  res,
  { statusCode = 500, code = 'INTERNAL_ERROR', message = 'Internal server error', details = [] } = {}
) {
  return res.status(statusCode).json({
    success: false,
    error: {
      code,
      message,
      details,
    },
  });
}

export function buildPaginationMeta({ page = 1, limit = 20, total = 0 }) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.max(1, Number(limit) || 20);
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  return {
    page: safePage,
    limit: safeLimit,
    total,
    totalPages,
    hasNextPage: safePage < totalPages,
    hasPrevPage: safePage > 1,
  };
}
