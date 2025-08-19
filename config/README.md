# Database Configuration

This directory contains the database configuration files for the Bridge application.

## Files

- `database.js` - Main database configuration file that manages MySQL and Oracle connections
- `env-template.txt` - Template for environment variables

## Setup Instructions

1. Copy the content from `env-template.txt` to create a `.env` file in the root directory
2. Update the `.env` file with your actual database credentials
3. **Important**: If your passwords contain special characters like `#`, `$`, `%`, etc., make sure to wrap them in quotes in the `.env` file
   - Example: `ORACLE_PASSWORD="telkom#2015"` (with quotes)
   - Example: `ORACLE_PASSWORD=telkom#2015` (without quotes) - This will be truncated at the `#` character
4. The application will automatically use these environment variables for database connections

## Database Connections

### MySQL Database
- Used for user authentication, sessions, and application data
- Configuration: `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`

### Oracle Database (PMS)
- Used for PMS (Performance Management System) data
- Configuration: `ORACLE_USER`, `ORACLE_PASSWORD`, `ORACLE_CONNECT_STRING`

### Oracle Database (Revenue)
- Used for revenue data
- Configuration: `ORACLE_REVENUE_USER`, `ORACLE_REVENUE_PASSWORD`, `ORACLE_REVENUE_CONNECT_STRING`

### JWT Configuration
- Used for authentication tokens
- Configuration: `JWT_SECRET`, `JWT_REFRESH_SECRET`

## Features

- Automatic connection pooling for all databases
- Connection refresh every 24 hours for MySQL
- Error handling and logging for connection issues
- Environment variable based configuration for security

## Usage

```javascript
const { 
    mysqlPool, 
    oraclePool, 
    revenueOraclePool,
    initializeAllPools,
    refreshMysqlConnection 
} = require('./config/database');

// Use the connection pools
mysqlPool.query('SELECT * FROM users', (err, results) => {
    // Handle results
});
``` 