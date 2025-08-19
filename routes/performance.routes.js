const express = require('express');
const router = express.Router();

const performanceController = require('../controllers/performance.controller');
const { authenticateJWT, optionalAuth } = require('../middleware/auth.middleware');
const { apiRateLimiter } = require('../middleware/rateLimiter.middleware');
const { sanitizeInput } = require('../middleware/validation.middleware');
const { AppError } = require('../middleware/errorHandler.middleware');

// Apply middleware
router.use(sanitizeInput);



/**
 * @route GET /api/performance/sales-trend
 * @desc Get sales trend data by year (monthly breakdown)
 * @access Private
 */
router.get('/sales-trend',
    authenticateJWT,
    performanceController.getSalesTrend
);

/**
 * @route GET /api/performance/sales-trend-daily
 * @desc Get daily sales trend data
 * @access Private
 */
router.get('/sales-trend-daily',
    authenticateJWT,
    performanceController.getSalesTrendDaily
);

/**
 * @route GET /api/performance/sales-trend/detail
 * @desc Download detailed sales trend data (placeholder)
 * @access Private
 */
router.get('/sales-trend/detail',
    authenticateJWT,
    async (req, res, next) => {
        try {
            const { year, witel, bulan } = req.query;
            res.status(501).json({ 
                status: 'error',
                message: 'Sales trend detail download not implemented yet',
                timestamp: new Date().toISOString()
            });
        } catch (error) {
            next(new AppError('Failed to download sales trend detail', 500, error.message));
        }
    }
);

/**
 * @route GET /api/performance/sales-trend-daily/detail
 * @desc Download detailed daily sales trend data (placeholder)
 * @access Private
 */
router.get('/sales-trend-daily/detail',
    authenticateJWT,
    async (req, res, next) => {
        try {
            const { year, bulan, witel, tanggal } = req.query;
            res.status(501).json({ 
                status: 'error',
                message: 'Daily sales trend detail download not implemented yet',
                timestamp: new Date().toISOString()
            });
        } catch (error) {
            next(new AppError('Failed to download daily sales trend detail', 500, error.message));
        }
    }
);

/**
 * @route GET /api/performance/download
 * @desc Download performance data as Excel
 * @access Private
 */
router.get('/download',
    authenticateJWT,
    performanceController.download
);

/**
 * @route GET /api/performance/revenue-resume-mariadb
 * @desc Get revenue resume from MariaDB (mart_revenue_resume)
 * @access Private
 */
router.get('/revenue-resume-mariadb',
    authenticateJWT,
    performanceController.getRevenueResumeMariaDB
);

module.exports = router; 