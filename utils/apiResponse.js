/**
 * Standard API Response format utility
 * Provides consistent response structure across all endpoints
 */

const success = (data = null, message = 'Success', timestamp = new Date().toISOString()) => {
  return {
    success: true,
    status: 'success',
    message,
    data,
    timestamp
  };
};

const error = (message = 'Internal Server Error', status = 500, details = null, timestamp = new Date().toISOString()) => {
  return {
    success: false,
    status: 'error',
    message,
    error: {
      status,
      details
    },
    timestamp
  };
};

const validation = (errors = [], message = 'Validation failed', timestamp = new Date().toISOString()) => {
  return {
    success: false,
    status: 'validation_error',
    message,
    errors,
    timestamp
  };
};

const notFound = (message = 'Resource not found', timestamp = new Date().toISOString()) => {
  return {
    success: false,
    status: 'not_found',
    message,
    timestamp
  };
};

const unauthorized = (message = 'Unauthorized access', timestamp = new Date().toISOString()) => {
  return {
    success: false,
    status: 'unauthorized',
    message,
    timestamp
  };
};

const forbidden = (message = 'Access forbidden', timestamp = new Date().toISOString()) => {
  return {
    success: false,
    status: 'forbidden',
    message,
    timestamp
  };
};

module.exports = {
  success,
  error,
  validation,
  notFound,
  unauthorized,
  forbidden
}; 