const { body, validationResult } = require('express-validator');
const { AppError } = require('./errorHandler.middleware');

// Validation error handler
const handleValidationErrors = (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        const errorMessages = errors.array().map(error => ({
            field: error.path,
            message: error.msg,
            value: error.value
        }));
        
        return res.status(400).json({
            status: 'fail',
            message: 'Validation failed',
            errors: errorMessages
        });
    }
    next();
};

// Auth validation rules
const loginValidation = [
    body('nik')
        .notEmpty()
        .withMessage('NIK is required')
        .isLength({ min: 6, max: 20 })
        .withMessage('NIK must be between 6-20 characters'),
    body('password')
        .notEmpty()
        .withMessage('Password is required')
        .isLength({ min: 6 })
        .withMessage('Password must be at least 6 characters long'),
    handleValidationErrors
];

const registerValidation = [
    body('name')
        .notEmpty()
        .withMessage('Name is required')
        .isLength({ min: 2, max: 100 })
        .withMessage('Name must be between 2-100 characters'),
    body('nik')
        .notEmpty()
        .withMessage('NIK is required')
        .isLength({ min: 6, max: 20 })
        .withMessage('NIK must be between 6-20 characters'),
    body('email')
        .optional()
        .isEmail()
        .withMessage('Please provide a valid email'),
    body('password')
        .isLength({ min: 6 })
        .withMessage('Password must be at least 6 characters long')
        .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
        .withMessage('Password must contain at least one lowercase, one uppercase, and one number'),
    body('category')
        .optional()
        .isIn(['Sales', 'Management', 'Technical', 'Admin'])
        .withMessage('Invalid category'),
    handleValidationErrors
];

const forgotPasswordValidation = [
    body('email')
        .isEmail()
        .withMessage('Please provide a valid email'),
    handleValidationErrors
];

const resetPasswordValidation = [
    body('password')
        .isLength({ min: 6 })
        .withMessage('Password must be at least 6 characters long')
        .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
        .withMessage('Password must contain at least one lowercase, one uppercase, and one number'),
    body('confirmPassword')
        .custom((value, { req }) => {
            if (value !== req.body.password) {
                throw new Error('Password confirmation does not match password');
            }
            return true;
        }),
    handleValidationErrors
];

// Customer validation rules
const customerSearchValidation = [
    body('page')
        .optional()
        .isInt({ min: 1 })
        .withMessage('Page must be a positive integer'),
    body('limit')
        .optional()
        .isInt({ min: 1, max: 100 })
        .withMessage('Limit must be between 1-100'),
    body('search')
        .optional()
        .isLength({ max: 200 })
        .withMessage('Search term too long'),
    handleValidationErrors
];

// File upload validation
const fileUploadValidation = (allowedTypes = [], maxSize = 5 * 1024 * 1024) => {
    return (req, res, next) => {
        if (!req.file) {
            return next(new AppError('No file uploaded', 400));
        }
        
        // Check file type
        if (allowedTypes.length > 0 && !allowedTypes.includes(req.file.mimetype)) {
            return next(new AppError(`Invalid file type. Allowed types: ${allowedTypes.join(', ')}`, 400));
        }
        
        // Check file size
        if (req.file.size > maxSize) {
            return next(new AppError(`File too large. Maximum size: ${maxSize / 1024 / 1024}MB`, 400));
        }
        
        next();
    };
};

// Utility function to sanitize string
const sanitizeString = (str) => {
    if (typeof str !== 'string') return str;
    return str.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
              .replace(/javascript:/gi, '')
              .replace(/on\w+\s*=/gi, '');
};

// Sanitize input middleware
const sanitizeInput = (req, res, next) => {
    // Sanitize req.body
    if (req.body) {
        for (const key in req.body) {
            if (req.body.hasOwnProperty(key)) {
                req.body[key] = sanitizeString(req.body[key]);
            }
        }
    }
    
    // Sanitize req.query
    if (req.query) {
        for (const key in req.query) {
            if (req.query.hasOwnProperty(key)) {
                req.query[key] = sanitizeString(req.query[key]);
            }
        }
    }
    
    next();
};

// Validate and sanitize pagination parameters
const validatePaginationParams = (page = 1, limit = 10) => {
    const validPage = Math.max(1, parseInt(page) || 1);
    const validLimit = Math.min(100, Math.max(1, parseInt(limit) || 10));
    
    return {
        page: validPage,
        limit: validLimit,
        offset: (validPage - 1) * validLimit
    };
};

// API token validation
const apiTokenValidation = [
    body('token')
        .notEmpty()
        .withMessage('Token is required')
        .isLength({ min: 10 })
        .withMessage('Token must be at least 10 characters long'),
    body('description')
        .optional()
        .isLength({ max: 255 })
        .withMessage('Description too long'),
    handleValidationErrors
];

// Query parameter validation middleware
const validateQuery = (requiredParams = []) => {
    return (req, res, next) => {
        const missingParams = requiredParams.filter(param => !req.query[param]);
        
        if (missingParams.length > 0) {
            return res.status(400).json({
                status: 'fail',
                message: 'Missing required query parameters',
                errors: missingParams.map(param => ({
                    field: param,
                    message: `${param} is required`
                }))
            });
        }
        
        next();
    };
};

module.exports = {
    handleValidationErrors,
    loginValidation,
    registerValidation,
    forgotPasswordValidation,
    resetPasswordValidation,
    customerSearchValidation,
    fileUploadValidation,
    sanitizeInput,
    sanitizeString,
    validatePaginationParams,
    apiTokenValidation,
    validateQuery
}; 