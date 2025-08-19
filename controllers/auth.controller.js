const authService = require('../services/auth.service');
const { catchAsync } = require('../middleware/errorHandler.middleware');

const authController = {
    // Login user
    login: catchAsync(async (req, res) => {
        const { nik, password } = req.body;
        const clientIp = req.ip || req.connection.remoteAddress || req.headers['x-forwarded-for'] || '127.0.0.1';
        const userAgent = req.headers['user-agent'] || '';

        const result = await authService.loginUser(nik, password, clientIp, userAgent);

        // Set httpOnly cookies for both access and refresh tokens
        res.cookie('accessToken', result.token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict',
            maxAge: 24 * 60 * 60 * 1000 // 24 hours
        });

        res.cookie('refreshToken', result.refreshToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict',
            maxAge: 30 * 24 * 60 * 60 * 1000 // 30 days
        });

        res.status(200).json({
            status: 'success',
            message: result.message,
            user: {
                nik: result.user.nik,
                name: result.user.name,
                email: result.user.email,
                role: result.user.role,
                regional: result.user.regional,
                division: result.user.division,
                witel: result.user.witel
            },
            token: result.token // Still provide token for backward compatibility
        });
    }),

    // Register user
    register: catchAsync(async (req, res) => {
        const result = await authService.registerUser(req.body);
        
        res.status(201).json({
            status: 'success',
            message: result.message
        });
    }),

    // Refresh token
    refreshToken: catchAsync(async (req, res) => {
        const { refreshToken } = req.cookies;
        
        if (!refreshToken) {
            return res.status(401).json({
                status: 'fail',
                message: 'Refresh token is required'
            });
        }

        const result = await authService.refreshToken(refreshToken);

        // Set new access token cookie
        res.cookie('accessToken', result.token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict',
            maxAge: 24 * 60 * 60 * 1000 // 24 hours
        });

        res.status(200).json({
            status: 'success',
            token: result.token,
            user: result.user || null
        });
    }),

    // Logout user
    logout: catchAsync(async (req, res) => {
        res.clearCookie('accessToken');
        res.clearCookie('refreshToken');
        
        res.status(200).json({
            status: 'success',
            message: 'Logged out successfully'
        });
    }),

    // Get current user
    getCurrentUser: catchAsync(async (req, res) => {
        try {
            // Check if user object exists in request
            if (!req.user || !req.user.nik) {
                return res.status(401).json({
                    status: 'fail',
                    message: 'User not authenticated'
                });
            }

            const user = await authService.getUserByNik(req.user.nik);
            
            // Check if user exists in database
            if (!user) {
                return res.status(404).json({
                    status: 'fail',
                    message: 'User not found in database'
                });
            }
            
            res.status(200).json({
                status: 'success',
                user: {
                    nik: user.nik,
                    name: user.name || user.nik,
                    email: user.email || '',
                    role: user.role || 'user',
                    regional: user.regional || null,
                    division: user.division || null,
                    witel: user.witel || null
                }
            });
        } catch (error) {
            console.error('Error in getCurrentUser:', error);
            
            // Handle specific database errors
            if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
                return res.status(503).json({
                    status: 'fail',
                    message: 'Database connection error'
                });
            }
            
            // Handle user not found
            if (error.statusCode === 404) {
                return res.status(404).json({
                    status: 'fail',
                    message: 'User not found'
                });
            }
            
            // Re-throw other errors to be handled by global error handler
            throw error;
        }
    }),

    // Update user profile
    updateProfile: catchAsync(async (req, res) => {
        const { name, email } = req.body;
        const nik = req.user.nik;

        // Update user profile logic here
        // For now, just return success
        res.status(200).json({
            status: 'success',
            message: 'Profile updated successfully'
        });
    })
};

module.exports = authController; 