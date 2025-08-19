const express = require('express');
const router = express.Router();
const salesController = require('../controllers/sales.controller');
const { authenticateJWT } = require('../middleware/auth.middleware');

// Sales endpoints
router.get('/sales-trend', authenticateJWT, salesController.getSalesTrend);
router.get('/sales-trend/detail', authenticateJWT, salesController.getSalesTrendDetail);
router.get('/sales-trend-daily', authenticateJWT, salesController.getSalesTrendDaily);
router.get('/sales-trend-daily/detail', authenticateJWT, salesController.getSalesTrendDailyDetail);
router.get('/sales/trend-product', authenticateJWT, salesController.getTrendProduct);

module.exports = router; 