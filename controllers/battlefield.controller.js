const battlefieldService = require('../services/battlefield.service');
const { AppError } = require('../middleware/errorHandler.middleware');
const { validatePaginationParams, sanitizeString } = require('../middleware/validation.middleware');

/**
 * Get hierarchical filter data for battlefield (TREG > WITEL > TELDA > STO)
 */
const getBattlefieldFilters = async (req, res, next) => {
    try {
        const filters = await battlefieldService.getBattlefieldFilters();
        
        res.status(200).json({
            status: 'success',
            data: filters,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        next(new AppError('Failed to fetch battlefield filters', 500, error.message));
    }
};

/**
 * Get STO polygon data from external API
 */
const getStoPolygon = async (req, res, next) => {
    try {
        const { stoCode } = req.params;
        
        if (!stoCode || typeof stoCode !== 'string' || stoCode.trim().length === 0) {
            return next(new AppError('Invalid STO code provided', 400));
        }

        const sanitizedStoCode = sanitizeString(stoCode.trim());
        const polygon = await battlefieldService.getStoPolygon(sanitizedStoCode);
        
        res.status(200).json({
            status: 'success',
            data: polygon,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        if (error.message.includes('Failed to fetch polygon')) {
            next(new AppError(`Failed to fetch polygon for STO ${req.params.stoCode}`, 502, error.message));
        } else {
            next(new AppError('Error processing STO polygon request', 500, error.message));
        }
    }
};

/**
 * Get ODP resume data based on filters
 */
const getOdpResume = async (req, res, next) => {
    try {
        const { treg, witel, telda } = req.query;
        
        if (!treg || typeof treg !== 'string' || treg.trim().length === 0) {
            return next(new AppError('Missing required parameter: treg', 400));
        }

        const filters = {
            treg: sanitizeString(treg.trim()),
            witel: witel ? sanitizeString(witel.trim()) : null,
            telda: telda ? sanitizeString(telda.trim()) : null
        };

        const odpResume = await battlefieldService.getOdpResume(filters);
        
        res.status(200).json({
            status: 'success',
            data: odpResume,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        next(new AppError('Failed to fetch ODP resume', 500, error.message));
    }
};

/**
 * Get revenue resume data based on filters
 */
const getRevenueResume = async (req, res, next) => {
    try {
        const { treg, witel, telda } = req.query;
        
        if (!treg || typeof treg !== 'string' || treg.trim().length === 0) {
            return next(new AppError('Missing required parameter: treg', 400));
        }

        const filters = {
            treg: sanitizeString(treg.trim()),
            witel: witel ? sanitizeString(witel.trim()) : null,
            telda: telda ? sanitizeString(telda.trim()) : null
        };

        const revenueResume = await battlefieldService.getRevenueResume(filters);
        
        res.status(200).json({
            status: 'success',
            data: revenueResume,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        next(new AppError('Failed to fetch revenue resume', 500, error.message));
    }
};

/**
 * Get dropdown options for STO/TELDA filters
 */
const getStoTeldaOptions = async (req, res, next) => {
    try {
        const options = await battlefieldService.getStoTeldaOptions();
        
        res.status(200).json({
            status: 'success',
            data: options,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        next(new AppError('Failed to fetch STO/TELDA options', 500, error.message));
    }
};

/**
 * Get top customers data with caching and pagination
 */
const getTopCustomers = async (req, res, next) => {
    try {
        console.log('🔍 [TopCustomer Controller] Starting with query:', req.query);
        
        const { telkom_daerah, witel, regional, page = 1, limit = 10 } = req.query;
        
        // Validate pagination parameters
        const { page: validPage, limit: validLimit } = validatePaginationParams(page, limit);
        
        const filters = {
            telkom_daerah: telkom_daerah ? sanitizeString(telkom_daerah.trim()) : null,
            witel: witel ? sanitizeString(witel.trim()) : null,
            regional: regional ? sanitizeString(regional.trim()) : null,
            page: validPage,
            limit: validLimit
        };

        console.log('🔍 [TopCustomer Controller] Processed filters:', filters);

        // Check if at least one filter is provided
        if (!filters.regional && !filters.witel && !filters.telkom_daerah) {
            console.log('⚠️ [TopCustomer Controller] No filters provided, returning empty result');
            return res.status(200).json({
                status: 'success',
                data: {
                    top10: [],
                    list: [],
                    total: 0,
                    filterOptions: { telkom_daerah: [], subsegmen_ho: [] }
                },
                timestamp: new Date().toISOString()
            });
        }

        console.log('🔍 [TopCustomer Controller] Calling battlefieldService.getTopCustomers...');
        const topCustomers = await battlefieldService.getTopCustomers(filters);
        console.log('✅ [TopCustomer Controller] Service call completed successfully');
        
        res.status(200).json({
            status: 'success',
            data: topCustomers,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        console.error('❌ [TopCustomer Controller] Error details:', {
            message: error.message,
            stack: error.stack,
            name: error.name,
            code: error.code
        });
        next(new AppError('Failed to fetch top customers', 500, error.message));
    }
};

/**
 * Get ODP points data based on geographic filters
 */
const getOdpPoints = async (req, res, next) => {
    try {
        const { treg, witel, telda } = req.query;
        
        if (!treg || typeof treg !== 'string' || treg.trim().length === 0) {
            return next(new AppError('Missing required parameter: treg', 400));
        }

        const filters = {
            treg: sanitizeString(treg.trim()),
            witel: witel ? sanitizeString(witel.trim()) : null,
            telda: telda ? sanitizeString(telda.trim()) : null
        };

        const odpPoints = await battlefieldService.getOdpPoints(filters);
        
        res.status(200).json({
            status: 'success',
            data: odpPoints,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        next(new AppError('Failed to fetch ODP points', 500, error.message));
    }
};

module.exports = {
    getBattlefieldFilters,
    getStoPolygon,
    getOdpResume,
    getRevenueResume,
    getStoTeldaOptions,
    getTopCustomers,
    getOdpPoints
}; 