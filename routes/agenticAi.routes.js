const express = require('express');
const router = express.Router();
const axios = require('axios');

const { authenticateJWT, optionalAuth } = require('../middleware/auth.middleware');
const { apiRateLimiter } = require('../middleware/rateLimiter.middleware');
const { sanitizeInput } = require('../middleware/validation.middleware');

// Apply middleware
router.use(sanitizeInput);
router.use(apiRateLimiter);

// Configuration for agentic AI service
const AGENTIC_AI_BASE_URL = process.env.AGENTIC_AI_BASE_URL || 'http://localhost:4000';

// Proxy endpoint for streaming agentic AI queries
router.get('/stream-query', optionalAuth, async (req, res) => {
  try {
    const prompt = req.query.prompt;
    if (!prompt) {
      return res.status(400).json({ error: 'Missing prompt parameter' });
    }

    // Set up SSE headers
    res.set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Cache-Control'
    });
    res.flushHeaders();

    // Forward the request to agentic AI service
    const response = await axios({
      method: 'get',
      url: `${AGENTIC_AI_BASE_URL}/api/agent/stream-query`,
      params: { prompt },
      responseType: 'stream'
    });

    // Pipe the response from agentic AI to client
    response.data.pipe(res);

    // Handle connection close
    req.on('close', () => {
      response.data.destroy();
    });

  } catch (error) {
    console.error('Agentic AI proxy error:', error);
    if (!res.headersSent) {
      res.status(500).json({ 
        error: 'Failed to connect to agentic AI service',
        detail: error.message 
      });
    }
  }
});

// Proxy endpoint for regular agentic AI queries (non-streaming)
router.post('/query', optionalAuth, async (req, res) => {
  try {
    const { prompt } = req.body;
    if (!prompt) {
      return res.status(400).json({ error: 'Missing prompt in request body' });
    }

    // Forward the request to agentic AI service
    const response = await axios.post(`${AGENTIC_AI_BASE_URL}/api/agent/query`, {
      prompt
    });

    res.json(response.data);

  } catch (error) {
    console.error('Agentic AI proxy error:', error);
    res.status(500).json({ 
      error: 'Failed to connect to agentic AI service',
      detail: error.message 
    });
  }
});

// Health check endpoint for agentic AI service
router.get('/health', async (req, res) => {
  try {
    const response = await axios.get(`${AGENTIC_AI_BASE_URL}/health`, {
      timeout: 5000
    });
    
    res.json({
      status: 'success',
      message: 'Agentic AI service is healthy',
      agenticAiStatus: response.data
    });

  } catch (error) {
    console.error('Agentic AI health check error:', error);
    res.status(503).json({
      status: 'error',
      message: 'Agentic AI service is not available',
      error: error.message
    });
  }
});

module.exports = router; 