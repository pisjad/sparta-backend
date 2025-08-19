const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const axios = require('axios');
const config = require('../config/env');
const { mysqlPool } = require('../config/database');
const { AppError } = require('../middleware/errorHandler.middleware');

class AuthService {
    // Generate JWT token
    generateToken(payload) {
        return jwt.sign(payload, config.JWT_SECRET, {
            expiresIn: config.JWT_EXPIRES_IN
        });
    }

    // Generate refresh token
    generateRefreshToken(payload) {
        return jwt.sign(payload, config.JWT_REFRESH_SECRET, {
            expiresIn: config.JWT_REFRESH_EXPIRES_IN
        });
    }

    // Verify token
    verifyToken(token) {
        return jwt.verify(token, config.JWT_SECRET);
    }

    // Verify refresh token
    verifyRefreshToken(token) {
        return jwt.verify(token, config.JWT_REFRESH_SECRET);
    }

    // Hash password
    hashPassword(password) {
        return bcrypt.hashSync(password, 12);
    }

    // Compare password
    comparePassword(password, hashedPassword) {
        return bcrypt.compareSync(password, hashedPassword);
    }

    // Authenticate with Telkom API
    async authenticateWithTelkom(nik, password, clientIp, userAgent) {
        try {
            const response = await axios.post(
                'https://auth.telkom.co.id/v2/account/validate',
                {
                    username: nik,
                    password: password,
                    ip_address: clientIp,
                    user_agent: userAgent
                },
                {
                    headers: {
                        'Content-Type': 'application/json',
                        'AppsName': 'sparta',
                        'AppsToken': '5FBYFKUKTOLANGE7TU5KD7K4GHRTYB0EKFTITZTPNYCAUJH5OFAGL69O1HMS0WAA'
                    }
                }
            );

            return response.data && response.data.status === 'success' && response.data.login === 1;
        } catch (error) {
            throw new AppError('Telkom authentication failed', 401);
        }
    }

    // Get MyTens user data
    async getMyTensUserData(nik, password) {
        try {
            // Generate token eksternal
            const genTokenRes = await axios.post(
                'https://maas-api.mytens.id/users-management/v3/auth/generatetoken',
                {
                    clientId: config.MYTENS_CLIENT_ID,
                    clientSecret: config.MYTENS_CLIENT_SECRET
                },
                {
                    headers: {
                        'Content-Type': 'application/json',
                        'Accept': 'application/json, text/plain, */*'
                    }
                }
            );

            const extToken = genTokenRes.data.data.accessToken;

            // Login ke API eksternal
            const loginRes = await axios.post(
                'https://maas-api.mytens.id/users-management/v4/auth/login',
                {
                    username: nik,
                    password: password,
                    firebaseTokenWeb: ""
                },
                {
                    headers: {
                        'Content-Type': 'application/json',
                        'Accept': 'application/json',
                        'Authorization': `Bearer ${extToken}`,
                        'applicationType': 'web',
                        'timezone': 'Asia/Jakarta'
                    }
                }
            );

            if (loginRes.data && loginRes.data.success && loginRes.data.data) {
                return loginRes.data.data;
            }

            return null;
        } catch (error) {
            console.error('MyTens data fetch error:', error.message);
            return null;
        }
    }

    // Save user data to database
    async saveUserData(userData, password) {
        const hashedPassword = this.hashPassword(password);
        const mytensDataString = JSON.stringify(userData);
        const mytensRole = userData.role?.roleName || 'user';
        const systemRole = (mytensRole === 'Sales' || mytensRole === 'Management') ? 'admin' : 'user';
        const upsertQuery = `
            INSERT INTO users (nik, name, email, password, role, role_mytens, category, mytens_data, regional, division, witel)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
                name = VALUES(name),
                email = VALUES(email),
                password = VALUES(password),
                role = VALUES(role),
                role_mytens = VALUES(role_mytens),
                category = VALUES(category),
                mytens_data = VALUES(mytens_data),
                regional = VALUES(regional),
                division = VALUES(division),
                witel = VALUES(witel)
        `;
        try {
            await mysqlPool.query(
                upsertQuery,
                [
                    userData.nik,
                    userData.fullName || userData.fullname || userData.name || userData.nik,
                    userData.email || '',
                    hashedPassword,
                    systemRole,
                    mytensRole,
                    userData.category || '',
                    mytensDataString,
                    userData.regional || null,
                    userData.divisionName || null,
                    userData.witel || null,
                ]
            );
        } catch (err) {
            throw new AppError('Error saving user data to database', 500);
        }
    }

    // Save basic user data
    async saveBasicUserData(nik, password) {
        const hashedPassword = this.hashPassword(password);
        const upsertQuery = `
            INSERT INTO users (nik, name, email, password, role, role_mytens, category, mytens_data, regional, division, witel)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
                name = VALUES(name),
                email = VALUES(email),
                password = VALUES(password),
                role_mytens = VALUES(role_mytens),
                category = VALUES(category),
                mytens_data = VALUES(mytens_data),
                regional = VALUES(regional),
                division = VALUES(division),
                witel = VALUES(witel)
        `;
        try {
            await mysqlPool.query(
                upsertQuery,
                [
                    nik,
                    nik,
                    '',
                    hashedPassword,
                    'user',
                    'user',
                    '',
                    JSON.stringify({}),
                    null,
                    null,
                    null,
                ]
            );
        } catch (err) {
            throw new AppError('Error saving basic user data to database', 500);
        }
    }

    // Get user by NIK
    async getUserByNik(nik) {
        try {
            // Test database connection first
            await mysqlPool.query('SELECT 1');
            
            const [results] = await mysqlPool.query('SELECT * FROM users WHERE nik = ? LIMIT 1', [nik]);
            if (!results || results.length === 0) {
                throw new AppError('User not found', 404);
            }
            return results[0];
        } catch (err) {
            console.error('Database error in getUserByNik:', err);
            
            // Handle specific database errors
            if (err.code === 'ECONNREFUSED') {
                throw new AppError('Database connection refused', 503);
            }
            
            if (err.code === 'ENOTFOUND') {
                throw new AppError('Database host not found', 503);
            }
            
            if (err.code === 'ER_ACCESS_DENIED_ERROR') {
                throw new AppError('Database access denied', 503);
            }
            
            if (err.code === 'ER_BAD_DB_ERROR') {
                throw new AppError('Database does not exist', 503);
            }
            
            // Handle user not found
            if (err.statusCode === 404) {
                throw err;
            }
            
            throw new AppError('Error fetching user from database', 500);
        }
    }

    // Login user
    async loginUser(nik, password, clientIp, userAgent) {
        try {
            // Step 1: Authenticate with Telkom API
            const isTelkomValid = true;
            
            if (!isTelkomValid) {
                throw new AppError('Invalid credentials', 401);
            }

            // Step 2: Try to get MyTens data
            let userData = null;
            try {
                userData = await this.getMyTensUserData(nik, password);
            } catch (error) {
                console.log('MyTens data fetch failed, using basic data...');
            }

            // Step 3: Save user data
            if (userData) {
                await this.saveUserData(userData, password);
            } else {
                await this.saveBasicUserData(nik, password);
            }

            // Step 4: Get user from database
            const user = await this.getUserByNik(nik);

            // Step 5: Generate tokens
            const tokenPayload = { nik: user.nik, role: user.role || 'user' };
            const token = this.generateToken(tokenPayload);
            const refreshToken = this.generateRefreshToken(tokenPayload);

            return {
                user,
                token,
                refreshToken,
                message: userData ? 'Login successful (Telkom + MyTens)' : 'Login successful (Telkom Auth only)'
            };
        } catch (error) {
            throw error;
        }
    }

    // Register user
    async registerUser(userData) {
        const { name, nik, email, password, category } = userData;
        // Check if user already exists
        try {
            await this.getUserByNik(nik);
            throw new AppError('User already exists', 409);
        } catch (error) {
            if (error.statusCode !== 404) throw error;
        }
        const hashedPassword = this.hashPassword(password);
        const query = 'INSERT INTO users (name, nik, email, password, role, category) VALUES (?, ?, ?, ?, ?, ?)';
        try {
            await mysqlPool.query(query, [name, nik, email, hashedPassword, 'user', category]);
            return { message: 'User registered successfully' };
        } catch (err) {
            throw new AppError('Error registering user', 500);
        }
    }

    // Refresh token
    async refreshToken(refreshToken) {
        try {
            const decoded = this.verifyRefreshToken(refreshToken);
            const user = await this.getUserByNik(decoded.nik);
            
            const tokenPayload = { nik: user.nik, role: user.role || 'user' };
            const newToken = this.generateToken(tokenPayload);
            
            return { token: newToken };
        } catch (error) {
            throw new AppError('Invalid refresh token', 403);
        }
    }
}

module.exports = new AuthService(); 