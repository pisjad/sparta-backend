const express = require('express');
const router = express.Router();
const amProductivityController = require('../controllers/amProductivity.controller');
const { authenticateJWT } = require('../middleware/auth.middleware');
const { validateQuery } = require('../middleware/validation.middleware');

// Apply authentication to all routes
router.use(authenticateJWT);

/**
 * @route GET /api/am-productivity/summary
 * @desc Get AM Productivity summary data
 * @access Private
 */
router.get('/summary', 
    validateQuery(['year']), 
    amProductivityController.getSummary
);

/**
 * @route GET /api/am-productivity/monthly
 * @desc Get AM Productivity monthly data
 * @access Private
 */
router.get('/monthly', 
    validateQuery(['year']), 
    amProductivityController.getMonthlyData
);

/**
 * @route GET /api/am-productivity/scaling-breakdown
 * @desc Get scaling breakdown for specific AM and period
 * @access Private
 */
router.get('/scaling-breakdown', 
    validateQuery(['year', 'nama_am']), 
    amProductivityController.getScalingBreakdown
);

/**
 * @route GET /api/am-productivity/revenue-type-breakdown
 * @desc Get revenue type breakdown for specific AM, period, and scaling flag
 * @access Private
 */
router.get('/revenue-type-breakdown', 
    validateQuery(['year', 'nama_am', 'flag_scaling_sustain_revenue', 'periode_revenue']), 
    amProductivityController.getRevenueTypeBreakdown
);

/**
 * @route GET /api/am-productivity/filter-options
 * @desc Get available filter options
 * @access Private
 */
router.get('/filter-options', 
    amProductivityController.getFilterOptions
);

/**
 * @route GET /api/am-productivity/witel-options
 * @desc Get witel options based on selected regional
 * @access Private
 */
router.get('/witel-options', 
    validateQuery(['regional_bill']), 
    amProductivityController.getWitelOptions
);

/**
 * @route GET /api/am-productivity/am-options
 * @desc Get AM options based on selected regional and witel
 * @access Private
 */
router.get('/am-options', 
    amProductivityController.getAMOptions
);

/**
 * @route GET /api/am-productivity/top-performers
 * @desc Get top performing AMs
 * @access Private
 */
router.get('/top-performers', 
    validateQuery(['year']), 
    amProductivityController.getTopPerformers
);

module.exports = router; 