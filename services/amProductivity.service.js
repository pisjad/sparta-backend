const { mysqlPool } = require('../config/database');
const logger = require('../utils/logger');

class AmProductivityService {
    constructor() {
        this.pool = mysqlPool;
    }

    /**
     * Build WHERE clause for filters
     */
    buildWhereClause(filters) {
        const conditions = [];
        const params = [];

        // Year filter
        if (filters.year) {
            conditions.push('periode_revenue LIKE ?');
            params.push(`${filters.year}%`);
        }

        // Regional filter
        if (filters.regional_bill) {
            conditions.push('regional_bill = ?');
            params.push(filters.regional_bill);
        }

        // Witel filter
        if (filters.witel_bill) {
            conditions.push('witel_bill = ?');
            params.push(filters.witel_bill);
        }

        // AM filter
        if (filters.nama_am) {
            conditions.push('nama_am = ?');
            params.push(filters.nama_am);
        }

        // Period filter
        if (filters.periode_revenue) {
            conditions.push('periode_revenue = ?');
            params.push(filters.periode_revenue);
        }

        // Scaling flag filter
        if (filters.flag_scaling_sustain_revenue) {
            conditions.push('flag_scaling_sustain_revenue = ?');
            params.push(filters.flag_scaling_sustain_revenue);
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        
        return { whereClause, params };
    }

    /**
     * Get AM Productivity summary
     */
    async getSummary(filters) {
        try {
            const { whereClause, params } = this.buildWhereClause(filters);

            const query = `
                SELECT 
                    COUNT(DISTINCT nama_am) as total_am,
                    COUNT(DISTINCT CASE WHEN total_revenue > 0 THEN nama_am END) as active_am,
                    ROUND(AVG(total_revenue), 2) as avg_revenue_per_am,
                    SUM(total_revenue) as total_revenue,
                    COUNT(DISTINCT periode_revenue) as total_periods,
                    COUNT(DISTINCT regional_bill) as total_regionals,
                    COUNT(DISTINCT witel_bill) as total_witels
                FROM mart_am_revenue
                WHERE nama_am IS NOT NULL AND nama_am != '' AND nama_am != 'Unknown'
                ${whereClause ? 'AND ' + whereClause.replace('WHERE ', '') : ''}
            `;

            const [rows] = await this.pool.execute(query, params);
            
            if (rows.length === 0) {
                return {
                    total_am: 0,
                    active_am: 0,
                    avg_revenue_per_am: 0,
                    total_revenue: 0,
                    total_periods: 0,
                    total_regionals: 0,
                    total_witels: 0
                };
            }

            return rows[0];
        } catch (error) {
            logger.error('Error getting AM Productivity summary:', error);
            throw error;
        }
    }

    /**
     * Get AM Productivity monthly data with pagination - Table format
     */
    async getMonthlyData(filters) {
        try {
            console.log('🔍 Backend getMonthlyData called with filters:', filters);
            const { whereClause, params } = this.buildWhereClause(filters);
            const page = parseInt(filters.page) || 1;
            const limit = parseInt(filters.limit) || 10;
            const offset = (page - 1) * limit;
            
            console.log('🔍 Backend pagination params:', { page, limit, offset });

            // First, get total count for pagination
            const countQuery = `
                SELECT COUNT(DISTINCT nama_am) as total
                FROM mart_am_revenue
                WHERE nama_am IS NOT NULL AND nama_am != '' AND nama_am != 'Unknown'
                ${whereClause ? 'AND ' + whereClause.replace('WHERE ', '') : ''}
            `;

            const [countRows] = await this.pool.execute(countQuery, params);
            const totalAMs = countRows[0].total;
            console.log('🔍 Backend total AMs found:', totalAMs);

            // Get AMs with pagination, ordered by total revenue
            const amQuery = `
                SELECT 
                    nama_am,
                    SUM(total_revenue) as total_revenue
                FROM mart_am_revenue
                WHERE nama_am IS NOT NULL AND nama_am != '' AND nama_am != 'Unknown'
                ${whereClause ? 'AND ' + whereClause.replace('WHERE ', '') : ''}
                GROUP BY nama_am
                ORDER BY total_revenue DESC
                LIMIT ? OFFSET ?
            `;

            const [amRows] = await this.pool.execute(amQuery, [...params, limit, offset]);
            const amList = amRows.map(row => row.nama_am);
            console.log('🔍 Backend AMs for current page:', amList);

            if (amList.length === 0) {
                console.log('🔍 Backend no AMs found, returning empty result');
                return {
                    data: [],
                    months: [],
                    pagination: {
                        page,
                        limit,
                        total: 0,
                        totalPages: 0
                    }
                };
            }

            // Get all months for the selected year
            const monthsQuery = `
                SELECT DISTINCT periode_revenue
                FROM mart_am_revenue
                WHERE SUBSTRING(periode_revenue, 1, 4) = ?
                AND nama_am IS NOT NULL AND nama_am != '' AND nama_am != 'Unknown'
                ${whereClause ? 'AND ' + whereClause.replace('WHERE ', '') : ''}
                ORDER BY periode_revenue
            `;

            const [monthRows] = await this.pool.execute(monthsQuery, [filters.year, ...params]);
            const months = monthRows.map(row => row.periode_revenue);

            // Get monthly data for these AMs
            const monthlyQuery = `
                SELECT 
                    nama_am,
                    periode_revenue,
                    SUM(total_revenue) as total_revenue,
                    SUM(record_count) as total_records,
                    COUNT(DISTINCT flag_scaling_sustain_revenue) as scaling_flags_count,
                    COUNT(DISTINCT tipe_revenue) as revenue_types_count
                FROM mart_am_revenue
                WHERE nama_am IN (${amList.map(() => '?').join(',')})
                AND nama_am IS NOT NULL AND nama_am != '' AND nama_am != 'Unknown'
                ${whereClause ? 'AND ' + whereClause.replace('WHERE ', '') : ''}
                GROUP BY nama_am, periode_revenue
                ORDER BY nama_am, periode_revenue
            `;

            const [monthlyRows] = await this.pool.execute(monthlyQuery, [...amList, ...params]);
            
            // Create table structure with months as columns
            const tableData = amList.map(nama_am => {
                const amData = {
                    nama_am,
                    months: {}
                };

                // Initialize all months with zero values
                months.forEach(month => {
                    amData.months[month] = {
                        total_revenue: 0,
                        total_records: 0,
                        scaling_flags_count: 0,
                        revenue_types_count: 0,
                        has_data: false
                    };
                });

                // Fill in actual data
                monthlyRows
                    .filter(row => row.nama_am === nama_am)
                    .forEach(row => {
                        amData.months[row.periode_revenue] = {
                            total_revenue: parseFloat(row.total_revenue),
                            total_records: parseInt(row.total_records),
                            scaling_flags_count: parseInt(row.scaling_flags_count),
                            revenue_types_count: parseInt(row.revenue_types_count),
                            has_data: true
                        };
                    });

                return amData;
            });

            return {
                data: tableData,
                months: months,
                pagination: {
                    page,
                    limit,
                    total: totalAMs,
                    totalPages: Math.ceil(totalAMs / limit)
                }
            };
            
            console.log('🔍 Backend returning pagination:', {
                page,
                limit,
                total: totalAMs,
                totalPages: Math.ceil(totalAMs / limit)
            });
        } catch (error) {
            logger.error('Error getting AM Productivity monthly data:', error);
            throw error;
        }
    }

    /**
     * Get scaling breakdown for specific AM by month
     */
    async getScalingBreakdown(filters) {
        try {
            const { whereClause, params } = this.buildWhereClause(filters);

            const query = `
                SELECT 
                    periode_revenue,
                    flag_scaling_sustain_revenue,
                    SUM(total_revenue) as total_revenue,
                    SUM(record_count) as total_records,
                    COUNT(DISTINCT tipe_revenue) as revenue_types_count
                FROM mart_am_revenue
                WHERE nama_am IS NOT NULL AND nama_am != '' AND nama_am != 'Unknown'
                ${whereClause ? 'AND ' + whereClause.replace('WHERE ', '') : ''}
                GROUP BY periode_revenue, flag_scaling_sustain_revenue
                ORDER BY periode_revenue, total_revenue DESC
            `;

            const [rows] = await this.pool.execute(query, params);
            
            // Group by month and scaling flag
            const monthlyData = {};
            rows.forEach(row => {
                const month = row.periode_revenue;
                if (!monthlyData[month]) {
                    monthlyData[month] = [];
                }
                monthlyData[month].push({
                    flag_scaling_sustain_revenue: row.flag_scaling_sustain_revenue,
                    total_revenue: parseFloat(row.total_revenue),
                    total_records: parseInt(row.total_records),
                    revenue_types_count: parseInt(row.revenue_types_count)
                });
            });
            
            return monthlyData;
        } catch (error) {
            logger.error('Error getting scaling breakdown:', error);
            throw error;
        }
    }

    /**
     * Get revenue type breakdown for specific AM, scaling flag, and month
     */
    async getRevenueTypeBreakdown(filters) {
        try {
            const { whereClause, params } = this.buildWhereClause(filters);

            const query = `
                SELECT 
                    tipe_revenue,
                    SUM(total_revenue) as total_revenue,
                    SUM(record_count) as total_records
                FROM mart_am_revenue
                WHERE nama_am IS NOT NULL AND nama_am != '' AND nama_am != 'Unknown'
                ${whereClause ? 'AND ' + whereClause.replace('WHERE ', '') : ''}
                GROUP BY tipe_revenue
                ORDER BY total_revenue DESC
            `;

            const [rows] = await this.pool.execute(query, params);
            
            return rows.map(row => ({
                tipe_revenue: row.tipe_revenue,
                total_revenue: parseFloat(row.total_revenue),
                total_records: parseInt(row.total_records)
            }));
        } catch (error) {
            logger.error('Error getting revenue type breakdown:', error);
            throw error;
        }
    }

    /**
     * Get available filter options
     */
    async getFilterOptions() {
        try {
            const [years] = await this.pool.execute(`
                SELECT DISTINCT SUBSTRING(periode_revenue, 1, 4) as year
                FROM mart_am_revenue
                WHERE nama_am IS NOT NULL AND nama_am != '' AND nama_am != 'Unknown'
                ORDER BY year DESC
            `);

            const [regionals] = await this.pool.execute(`
                SELECT DISTINCT regional_bill
                FROM mart_am_revenue
                WHERE regional_bill IS NOT NULL AND regional_bill != '' 
                AND nama_am IS NOT NULL AND nama_am != '' AND nama_am != 'Unknown'
                ORDER BY regional_bill
            `);

            const [witels] = await this.pool.execute(`
                SELECT DISTINCT witel_bill
                FROM mart_am_revenue
                WHERE witel_bill IS NOT NULL AND witel_bill != ''
                AND nama_am IS NOT NULL AND nama_am != '' AND nama_am != 'Unknown'
                ORDER BY witel_bill
            `);

            const [ams] = await this.pool.execute(`
                SELECT DISTINCT nama_am
                FROM mart_am_revenue
                WHERE nama_am IS NOT NULL AND nama_am != '' AND nama_am != 'Unknown'
                ORDER BY nama_am
            `);

            return {
                years: years.map(row => row.year),
                regionals: regionals.map(row => row.regional_bill),
                witels: witels.map(row => row.witel_bill),
                ams: ams.map(row => row.nama_am)
            };
        } catch (error) {
            logger.error('Error getting filter options:', error);
            throw error;
        }
    }

    /**
     * Get witel options based on selected regional
     */
    async getWitelOptions(regional_bill) {
        try {
            const [witels] = await this.pool.execute(`
                SELECT DISTINCT witel_bill
                FROM mart_am_revenue
                WHERE witel_bill IS NOT NULL AND witel_bill != ''
                AND regional_bill = ?
                AND nama_am IS NOT NULL AND nama_am != '' AND nama_am != 'Unknown'
                ORDER BY witel_bill
            `, [regional_bill]);

            return witels.map(row => row.witel_bill);
        } catch (error) {
            logger.error('Error getting witel options:', error);
            throw error;
        }
    }

    /**
     * Get AM options based on selected regional and witel
     */
    async getAMOptions(regional_bill, witel_bill) {
        try {
            let query = `
                SELECT DISTINCT nama_am
                FROM mart_am_revenue
                WHERE nama_am IS NOT NULL AND nama_am != '' AND nama_am != 'Unknown'
            `;
            const params = [];

            if (regional_bill) {
                query += ' AND regional_bill = ?';
                params.push(regional_bill);
            }

            if (witel_bill) {
                query += ' AND witel_bill = ?';
                params.push(witel_bill);
            }

            query += ' ORDER BY nama_am';

            const [ams] = await this.pool.execute(query, params);
            return ams.map(row => row.nama_am);
        } catch (error) {
            logger.error('Error getting AM options:', error);
            throw error;
        }
    }

    /**
     * Get top performing AMs
     */
    async getTopPerformers(filters) {
        try {
            const { whereClause, params } = this.buildWhereClause(filters);

            const query = `
                SELECT 
                    nama_am,
                    SUM(total_revenue) as total_revenue,
                    SUM(record_count) as total_records,
                    COUNT(DISTINCT periode_revenue) as active_periods,
                    COUNT(DISTINCT regional_bill) as regionals_covered,
                    COUNT(DISTINCT witel_bill) as witels_covered,
                    ROUND(AVG(total_revenue), 2) as avg_revenue_per_period
                FROM mart_am_revenue
                WHERE nama_am IS NOT NULL AND nama_am != '' AND nama_am != 'Unknown'
                ${whereClause ? 'AND ' + whereClause.replace('WHERE ', '') : ''}
                GROUP BY nama_am
                ORDER BY total_revenue DESC
                LIMIT ?
            `;

            const [rows] = await this.pool.execute(query, [...params, filters.limit]);
            
            return rows.map(row => ({
                nama_am: row.nama_am,
                total_revenue: parseFloat(row.total_revenue),
                total_records: parseInt(row.total_records),
                active_periods: parseInt(row.active_periods),
                regionals_covered: parseInt(row.regionals_covered),
                witels_covered: parseInt(row.witels_covered),
                avg_revenue_per_period: parseFloat(row.avg_revenue_per_period)
            }));
        } catch (error) {
            logger.error('Error getting top performers:', error);
            throw error;
        }
    }
}

module.exports = AmProductivityService; 