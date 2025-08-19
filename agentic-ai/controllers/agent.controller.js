import { agenticQuery, testDatabaseConnection } from '../services/langchain.service.js';

export const handleQuery = async (req, res, next) => {
  try {
    const { prompt } = req.body;
    if (!prompt) return res.status(400).json({ error: 'Prompt is required' });
    
    console.log('Received query request:', prompt);
    const result = await agenticQuery(prompt);
    res.json(result);
  } catch (err) {
    console.error('Query error:', err);
    next(err);
  }
};

export const testConnection = async (req, res, next) => {
  try {
    console.log('Testing database connection...');
    const result = await testDatabaseConnection();
    res.json(result);
  } catch (err) {
    console.error('Connection test error:', err);
    next(err);
  }
}; 