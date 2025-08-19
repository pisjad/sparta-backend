const express = require('express');
const router = express.Router();
const customerController = require('../controllers/customer.controller');
const { authenticateJWT } = require('../middleware/auth.middleware');

// Customer Base endpoints
router.get('/customer-base-filters', authenticateJWT, customerController.getCustomerBaseFilters);
router.get('/customer-base', authenticateJWT, customerController.getCustomerBase);
router.get('/customer-base/:nipnas/detail', authenticateJWT, customerController.getCustomerDetail);

// Customer Detail endpoints
router.get('/customer/:rowId/services', authenticateJWT, customerController.getCustomerServices);
router.get('/customer-profile/:nipnas', authenticateJWT, customerController.getCustomerProfile);
router.get('/strategic-highlight/:nipnas', authenticateJWT, customerController.getStrategicHighlight);
router.get('/management-profile/:nipnas', authenticateJWT, customerController.getManagementProfile);
router.get('/industry-profile/:nipnas', authenticateJWT, customerController.getIndustryProfile);
router.get('/benchmark-best-practices-tows/:nipnas', authenticateJWT, customerController.getBenchmarkBestPracticesTows);
router.get('/customer-value-innovation/:nipnas', authenticateJWT, customerController.getCustomerValueInnovation);
router.get('/revenue-wallet-shared/:nipnas', authenticateJWT, customerController.getRevenueWalletShared);
router.get('/history-gangguan/:nipnas', authenticateJWT, customerController.getHistoryGangguan);
router.get('/customer-revenue-perproduct/:nipnas', authenticateJWT, customerController.getCustomerRevenuePerProduct);
router.get('/business-prospect/:nipnas', authenticateJWT, customerController.getBusinessProspect);
router.get('/product-recommendation/:row_id', authenticateJWT, customerController.getProductRecommendation);

// Market trend and AI endpoints
router.get('/market-trend', authenticateJWT, customerController.getMarketTrend);
router.post('/ivca-ai', authenticateJWT, customerController.analyzeIvcaAI);
router.post('/generate-product-recommendation', authenticateJWT, customerController.generateProductRecommendation);

module.exports = router; 