const express = require('express');
const router = express.Router();

const dashboardController = require('../controllers/dashboard.controller');
const { authenticateJWT, optionalAuth } = require('../middleware/auth.middleware');
const { apiRateLimiter } = require('../middleware/rateLimiter.middleware');
const { sanitizeInput } = require('../middleware/validation.middleware');

// Apply middleware
router.use(sanitizeInput);
router.use(apiRateLimiter);

// Dashboard filter endpoints
router.get('/dashboard-filters', 
    optionalAuth,
    dashboardController.getDashboardFilters
);

// AI News and Insights endpoints
router.get('/ai-news', 
    optionalAuth,
    dashboardController.getAiNews
);

router.get('/ai-insights', 
    optionalAuth,
    dashboardController.getAiInsights
);

// Market trend endpoint
router.get('/market-trend', 
    optionalAuth,
    dashboardController.getMarketTrend
);

// Target and Realisasi endpoints
router.get('/target-operational', 
    optionalAuth,
    dashboardController.getTargetOperational
);

router.get('/realisasi-operational', 
    optionalAuth,
    dashboardController.getRealisasiOperational
);

module.exports = router; 