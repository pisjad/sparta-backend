const express = require('express');
const router = express.Router();

const authController = require('../controllers/auth.controller');
const { authenticateJWT } = require('../middleware/auth.middleware');
const { authRateLimiter } = require('../middleware/rateLimiter.middleware');
const { 
    loginValidation, 
    registerValidation, 
    sanitizeInput 
} = require('../middleware/validation.middleware');

// Public routes
router.post('/login', 
    authRateLimiter, 
    sanitizeInput, 
    loginValidation, 
    authController.login
);

router.post('/register', 
    authRateLimiter, 
    sanitizeInput, 
    registerValidation, 
    authController.register
);

router.post('/refresh-token', 
    authController.refreshToken
);

router.post('/logout', 
    authController.logout
);

// Protected routes
router.get('/me', 
    authenticateJWT, 
    authController.getCurrentUser
);

router.patch('/profile', 
    authenticateJWT, 
    sanitizeInput, 
    authController.updateProfile
);

module.exports = router; 