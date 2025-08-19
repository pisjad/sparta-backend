const express = require('express');
const router = express.Router();
const salesFunnelController = require('../controllers/salesFunnel.controller');
const { authenticateJWT } = require('../middleware/auth.middleware');

// Sales funnel endpoints
router.get('/sales-funnel/by-nipnas/:nipnas', authenticateJWT, salesFunnelController.getSalesFunnelByNipnas);

module.exports = router; 