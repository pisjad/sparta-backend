const express = require('express');
const router = express.Router();

const dashboardController = require('../controllers/dashboard.controller');
const { authenticateJWT, optionalAuth } = require('../middleware/auth.middleware');
const { apiRateLimiter } = require('../middleware/rateLimiter.middleware');
const { sanitizeInput } = require('../middleware/validation.middleware');
const aiAnalysisController = require('../controllers/aiAnalysis.controller');

// Apply middleware
router.use(sanitizeInput);
router.use(apiRateLimiter);

// AI Analysis endpoints - using dashboard controller methods
router.get('/revenue-trend', 
    optionalAuth,
    dashboardController.getRevenueTrend
);

router.get('/sales-resume', 
    optionalAuth,
    dashboardController.getSalesResume
);

router.get('/summary', 
    optionalAuth,
    dashboardController.getSummary
);

router.post('/chat', 
    optionalAuth,
    dashboardController.chat
);

// AI Analysis endpoints
router.get('/ai-analysis/revenue-trend', authenticateJWT, aiAnalysisController.getRevenueTrend);
router.get('/ai-analysis/sales-resume', authenticateJWT, aiAnalysisController.getSalesResume);
router.get('/ai-analysis/summary', authenticateJWT, aiAnalysisController.getSummary);

module.exports = router; 