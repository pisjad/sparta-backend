require('dotenv').config();

const config = {
    // Server Configuration
    PORT: process.env.PORT || 8000,
    NODE_ENV: process.env.NODE_ENV || 'development',
    
    // JWT Configuration
    JWT_SECRET: process.env.JWT_SECRET || 'your-secret-key-change-this',
    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
    JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || 'your-refresh-secret-change-this',
    JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
    
    // Database Configuration
    DB_HOST: process.env.DB_HOST || 'localhost',
    DB_PORT: process.env.DB_PORT || 3306,
    DB_USER: process.env.DB_USER || 'root',
    DB_PASSWORD: process.env.DB_PASSWORD || '',
    DB_NAME: process.env.DB_NAME || 'bridge',
    
    // Oracle Configuration
    ORACLE_USER: process.env.ORACLE_USER,
    ORACLE_PASSWORD: process.env.ORACLE_PASSWORD,
    ORACLE_CONNECTION_STRING: process.env.ORACLE_CONNECTION_STRING,
    
    // External API Configuration
    MYTENS_CLIENT_ID: process.env.MYTENS_CLIENT_ID,
    MYTENS_CLIENT_SECRET: process.env.MYTENS_CLIENT_SECRET,
    MYTENS_USERNAME: process.env.MYTENS_USERNAME,
    MYTENS_PASSWORD: process.env.MYTENS_PASSWORD,
    
    // OpenAI Configuration
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    
    // Email Configuration
    EMAIL_HOST: process.env.EMAIL_HOST,
    EMAIL_PORT: process.env.EMAIL_PORT || 587,
    EMAIL_USER: process.env.EMAIL_USER,
    EMAIL_PASS: process.env.EMAIL_PASS,
    
    // Security Configuration
    CORS_ORIGIN: process.env.CORS_ORIGIN || 'http://localhost:3000',
    RATE_LIMIT_MAX: process.env.RATE_LIMIT_MAX || 100,
    RATE_LIMIT_WINDOW_MS: process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000, // 15 minutes
    
    // Cookie Configuration
    COOKIE_SECRET: process.env.COOKIE_SECRET || 'your-cookie-secret-change-this',
    COOKIE_SECURE: process.env.NODE_ENV === 'production',
    COOKIE_SAME_SITE: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
};

module.exports = config;
