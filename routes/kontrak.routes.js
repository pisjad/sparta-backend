const express = require('express');
const router = express.Router();
const { authenticateJWT } = require('../middleware/auth.middleware');
const {
  updateContractStatus,
  getAllContracts,
  getAllContractsWithAM,
  getWitels,
  getContractsByWitel,
  getContractsWithAMByWitel,
  getContractByNumber,
  getEndingContracts
} = require('../controllers/kontrak.controller');

// Update contract status (requires authentication)
router.put('/:agreenum/status', authenticateJWT, updateContractStatus);

// Get all contracts (requires authentication)
router.get('/all', authenticateJWT, getAllContracts);

// Get all contracts with AM (alias for backward compatibility) (requires authentication)
router.get('/all-kontrak', authenticateJWT, getAllContractsWithAM);

// Get all contracts with AM (requires authentication)
router.get('/all-with-am', authenticateJWT, getAllContractsWithAM);

// Get available WITELs (requires authentication)
router.get('/witels', authenticateJWT, getWitels);

// Get contracts by WITEL (requires authentication)
router.get('/by-witel/:witel', authenticateJWT, getContractsByWitel);

// Get contracts with AM by WITEL (requires authentication)
router.get('/by-witel-with-am/:witel', authenticateJWT, getContractsWithAMByWitel);

// Get contract by contract number (agreenum) (requires authentication)
router.get('/by-contract/:agreenum', authenticateJWT, getContractByNumber);

// Get ending contracts (requires authentication)
router.get('/ending-contracts', authenticateJWT, getEndingContracts);

module.exports = router; 