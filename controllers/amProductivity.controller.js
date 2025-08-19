const AmProductivityService = require('../services/amProductivity.service');
const { success, error } = require('../utils/apiResponse');
const logger = require('../utils/logger');

class AmProductivityController {
    constructor() {
        this.service = new AmProductivityService();
        
        // Bind methods to preserve 'this' context
        this.getSummary = this.getSummary.bind(this);
        this.getMonthlyData = this.getMonthlyData.bind(this);
        this.getScalingBreakdown = this.getScalingBreakdown.bind(this);
        this.getRevenueTypeBreakdown = this.getRevenueTypeBreakdown.bind(this);
        this.getFilterOptions = this.getFilterOptions.bind(this);
        this.getWitelOptions = this.getWitelOptions.bind(this);
        this.getAMOptions = this.getAMOptions.bind(this);
        this.getTopPerformers = this.getTopPerformers.bind(this);
    }

    /**
     * Get AM Productivity summary data
     */
    async getSummary(req, res) {
        try {
            const { year, regional_bill, witel_bill } = req.query;
            
            // Validate required parameters
            if (!year) {
                return res.status(400).json(error('Year parameter is required', 400));
            }

            const filters = {
                year: parseInt(year),
                regional_bill: regional_bill || null,
                witel_bill: witel_bill || null
            };

            const summary = await this.service.getSummary(filters);
            
            return res.status(200).json(success(summary, 'AM Productivity summary retrieved successfully'));
        } catch (err) {
            logger.error('Error getting AM Productivity summary:', err);
            return res.status(500).json(error('Failed to get AM Productivity summary', 500));
        }
    }

    /**
     * Get AM Productivity monthly data
     */
    async getMonthlyData(req, res) {
        try {
            const { year, regional_bill, witel_bill, nama_am, page, limit } = req.query;
            console.log('🔍 Controller getMonthlyData called with query:', req.query);
            
            // Validate required parameters
            if (!year) {
                return res.status(400).json(error('Year parameter is required', 400));
            }

            const filters = {
                year: parseInt(year),
                regional_bill: regional_bill || null,
                witel_bill: witel_bill || null,
                nama_am: nama_am || null,
                page: parseInt(page) || 1,
                limit: parseInt(limit) || 10
            };
            
            console.log('🔍 Controller filters:', filters);

            const monthlyData = await this.service.getMonthlyData(filters);
            console.log('🔍 Controller returning monthly data with pagination:', monthlyData.pagination);
            
            return res.status(200).json(success(monthlyData, 'AM Productivity monthly data retrieved successfully'));
        } catch (err) {
            logger.error('Error getting AM Productivity monthly data:', err);
            return res.status(500).json(error('Failed to get AM Productivity monthly data', 500));
        }
    }

    /**
     * Get AM Productivity breakdown by scaling flag
     */
    async getScalingBreakdown(req, res) {
        try {
            const { year, regional_bill, witel_bill, nama_am } = req.query;
            
            // Validate required parameters
            if (!year || !nama_am) {
                return res.status(400).json(error('Year and nama_am parameters are required', 400));
            }

            const filters = {
                year: parseInt(year),
                regional_bill: regional_bill || null,
                witel_bill: witel_bill || null,
                nama_am: nama_am
            };

            const breakdown = await this.service.getScalingBreakdown(filters);
            
            return res.status(200).json(success(breakdown, 'AM Productivity scaling breakdown retrieved successfully'));
        } catch (err) {
            logger.error('Error getting AM Productivity scaling breakdown:', err);
            return res.status(500).json(error('Failed to get AM Productivity scaling breakdown', 500));
        }
    }

    /**
     * Get AM Productivity breakdown by revenue type
     */
    async getRevenueTypeBreakdown(req, res) {
        try {
            const { year, regional_bill, witel_bill, nama_am, flag_scaling_sustain_revenue, periode_revenue } = req.query;
            
            // Validate required parameters
            if (!year || !nama_am || !flag_scaling_sustain_revenue || !periode_revenue) {
                return res.status(400).json(error('Year, nama_am, flag_scaling_sustain_revenue, and periode_revenue parameters are required', 400));
            }

            const filters = {
                year: parseInt(year),
                regional_bill: regional_bill || null,
                witel_bill: witel_bill || null,
                nama_am: nama_am,
                flag_scaling_sustain_revenue: flag_scaling_sustain_revenue,
                periode_revenue: periode_revenue
            };

            const breakdown = await this.service.getRevenueTypeBreakdown(filters);
            
            return res.status(200).json(success(breakdown, 'AM Productivity revenue type breakdown retrieved successfully'));
        } catch (err) {
            logger.error('Error getting AM Productivity revenue type breakdown:', err);
            return res.status(500).json(error('Failed to get AM Productivity revenue type breakdown', 500));
        }
    }

    /**
     * Get available filter options
     */
    async getFilterOptions(req, res) {
        try {
            const options = await this.service.getFilterOptions();
            
            return res.status(200).json(success(options, 'Filter options retrieved successfully'));
        } catch (err) {
            logger.error('Error getting filter options:', err);
            return res.status(500).json(error('Failed to get filter options', 500));
        }
    }

    /**
     * Get witel options based on selected regional
     */
    async getWitelOptions(req, res) {
        try {
            const { regional_bill } = req.query;
            
            if (!regional_bill) {
                return res.status(400).json(error('Regional parameter is required', 400));
            }

            const witels = await this.service.getWitelOptions(regional_bill);
            
            return res.status(200).json(success(witels, 'Witel options retrieved successfully'));
        } catch (err) {
            logger.error('Error getting witel options:', err);
            return res.status(500).json(error('Failed to get witel options', 500));
        }
    }

    /**
     * Get AM options based on selected regional and witel
     */
    async getAMOptions(req, res) {
        try {
            const { regional_bill, witel_bill } = req.query;

            const ams = await this.service.getAMOptions(regional_bill, witel_bill);
            
            return res.status(200).json(success(ams, 'AM options retrieved successfully'));
        } catch (err) {
            logger.error('Error getting AM options:', err);
            return res.status(500).json(error('Failed to get AM options', 500));
        }
    }

    /**
     * Get top performing AMs
     */
    async getTopPerformers(req, res) {
        try {
            const { year, regional_bill, witel_bill, limit = 10 } = req.query;
            
            // Validate required parameters
            if (!year) {
                return res.status(400).json(error('Year parameter is required', 400));
            }

            const filters = {
                year: parseInt(year),
                regional_bill: regional_bill || null,
                witel_bill: witel_bill || null,
                limit: parseInt(limit)
            };

            const topPerformers = await this.service.getTopPerformers(filters);
            
            return res.status(200).json(success(topPerformers, 'Top performers retrieved successfully'));
        } catch (err) {
            logger.error('Error getting top performers:', err);
            return res.status(500).json(error('Failed to get top performers', 500));
        }
    }
}

module.exports = new AmProductivityController(); 