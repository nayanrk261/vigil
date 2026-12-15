function errorHandler(error, _request, response, _next) {
  const statusCode =
    error.statusCode || error.status || (error.name === 'ValidationError' ? 400 : 500);
  const message = statusCode >= 500 ? 'Internal server error' : error.message;

  response.status(statusCode).json({
    success: false,
    message,
    ...(error.details ? { details: error.details } : {}),
  });
}

module.exports = errorHandler;