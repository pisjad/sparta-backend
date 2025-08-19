import dotenv from 'dotenv';
dotenv.config();

export default {
  DB_HOST: process.env.DB_HOST,
  DB_USER: process.env.DB_USER,
  DB_PASSWORD: process.env.DB_PASSWORD,
  DB_NAME: process.env.DB_NAME,
  DB_PORT: process.env.DB_PORT,
  LLM_API_KEY: process.env.LLM_API_KEY,
  OPENAI_API_KEY: process.env.OPENAI_API_KEY || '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',
};