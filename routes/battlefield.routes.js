const express = require('express');
const { authenticateJWT } = require('../middleware/auth.middleware');
const { apiRateLimiter } = require('../middleware/rateLimiter.middleware');
const battlefieldController = require('../controllers/battlefield.controller');

const router = express.Router();

// Apply authentication to all battlefield routes
router.use(authenticateJWT);

// Apply rate limiting to all battlefield routes
router.use(apiRateLimiter);

/**
 * @route GET /api/battlefield/filters
 * @desc Get hierarchical filter data for battlefield (TREG > WITEL > TELDA > STO)
 * @access Private
 */
router.get('/filters', battlefieldController.getBattlefieldFilters);

/**
 * @route GET /api/battlefield/sto-polygon/:stoCode
 * @desc Get STO polygon data from external API
 * @access Private
 * @param {string} stoCode - STO code to fetch polygon for
 */
router.get('/sto-polygon/:stoCode', battlefieldController.getStoPolygon);

/**
 * @route GET /api/battlefield/odp-resume
 * @desc Get ODP resume data based on filters
 * @access Private
 * @query {string} treg - Required: TREG filter
 * @query {string} witel - Optional: WITEL filter  
 * @query {string} telda - Optional: TELDA filter
 */
router.get('/odp-resume', battlefieldController.getOdpResume);

/**
 * @route GET /api/battlefield/revenue-resume
 * @desc Get revenue resume data based on filters
 * @access Private
 * @query {string} treg - Required: TREG filter
 * @query {string} witel - Optional: WITEL filter
 * @query {string} telda - Optional: TELDA filter
 */
router.get('/revenue-resume', battlefieldController.getRevenueResume);

/**
 * @route GET /api/battlefield/sto-telda-options
 * @desc Get dropdown options for STO/TELDA filters
 * @access Private
 */
router.get('/sto-telda-options', battlefieldController.getStoTeldaOptions);

/**
 * @route GET /api/battlefield/top-customers
 * @desc Get top customers data with caching and pagination
 * @access Private
 * @query {string} regional - Optional: Regional filter
 * @query {string} witel - Optional: WITEL filter
 * @query {string} telkom_daerah - Optional: Telkom Daerah filter
 * @query {number} page - Optional: Page number (default: 1)
 * @query {number} limit - Optional: Items per page (default: 10, max: 100)
 */
router.get('/top-customers', battlefieldController.getTopCustomers);

/**
 * @route GET /api/battlefield/odp-points
 * @desc Get ODP points data based on geographic filters
 * @access Private
 * @query {string} treg - Required: TREG filter
 * @query {string} witel - Optional: WITEL filter
 * @query {string} telda - Optional: TELDA filter
 */
router.get('/odp-points', battlefieldController.getOdpPoints);

module.exports = router; 