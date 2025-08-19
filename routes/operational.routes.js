const express = require('express');
const router = express.Router();
const operationalController = require('../controllers/operational.controller');
const { authenticateJWT } = require('../middleware/auth.middleware');

// Operational endpoints
router.get('/target-operational', authenticateJWT, operationalController.getTargetOperational);
router.get('/realisasi-operational', authenticateJWT, operationalController.getRealisasiOperational);

module.exports = router; 