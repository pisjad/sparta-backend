import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import cors from 'cors';
import { agenticQuery } from './services/langchain.service.js';

// ES module equivalent of __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables from both current directory and parent directory
dotenv.config();
dotenv.config({ path: path.join(__dirname, '../.env') });

import agentRoutes from './routes/agent.routes.js';

const app = express();
app.use(cors({
  origin: 'http://localhost:3000',
  credentials: true
}));
app.use(express.json());

// SSE endpoint for streaming reasoning steps
app.get('/api/agent/stream-query', async (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive'
  });
  res.flushHeaders();

  const prompt = req.query.prompt || '';
  let lastResult = null;
  await agenticQuery(prompt, (step) => {
    res.write(`data: ${JSON.stringify(step)}\n\n`);
  }).then(result => {
    lastResult = result;
  });

  res.write(`data: ${JSON.stringify({ type: 'done', result: lastResult })}\n\n`);
  res.end();
});

app.use('/api/agent', agentRoutes);

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'success',
    message: 'Agentic AI service is running',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development'
  });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error', detail: err.message });
});

const PORT = process.env.AGENTIC_AI_PORT || 4000;
app.listen(PORT, () => {
  console.log(`Agentic AI service listening on port ${PORT}`);
  console.log(`Database config: ${process.env.DB_HOST}:${process.env.DB_PORT}/${process.env.DB_NAME} (user: ${process.env.DB_USER})`);
}); 