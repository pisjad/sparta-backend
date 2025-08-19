const express = require('express');
const router = express.Router();

const collectionController = require('../controllers/collection.controller');
const { authenticateJWT } = require('../middleware/auth.middleware');
const { sanitizeInput } = require('../middleware/validation.middleware');

// Get collection data YTD
router.get('/collection', 
    authenticateJWT, 
    sanitizeInput, 
    collectionController.getCollection
);

// Get collection current month data
router.get('/collection/current-month', 
    authenticateJWT, 
    sanitizeInput, 
    collectionController.getCollectionCurrentMonth
);

module.exports = router; 