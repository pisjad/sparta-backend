import express from 'express';
import { handleQuery, testConnection } from '../controllers/agent.controller.js';

const router = express.Router();

router.post('/query', handleQuery);
router.get('/test', testConnection);

export default router; 