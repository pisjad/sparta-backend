const { catchAsync } = require('../middleware/errorHandler.middleware');
const { AppError } = require('../middleware/errorHandler.middleware');
const { getRevenueOracleConnection, getOracleConnection } = require('../config/database');
const oracledb = require('oracledb');
const ExcelJS = require('exceljs');
const moment = require('moment');
const mysqlPool = require('../config/db');

const performanceController = {
    // Get grouped scaling data YTD
    

    // Get sales trend data by year (monthly breakdown)
    getSalesTrend: catchAsync(async (req, res) => {
        let connection;
        try {
            const { year, witel } = req.query;
            if (!year || !/^\d{4}$/.test(year)) {
                return res.status(400).json({
                    status: 'error',
                    message: 'Parameter year (YYYY) wajib diisi',
                    timestamp: new Date().toISOString()
                });
            }

            console.log(`🔍 [Performance] Sales Trend starting query for year: ${year}, witel: ${witel || 'all'}`);
            connection = await getOracleConnection();
            console.log(`✅ [Performance] Sales Trend connection acquired, executing query...`);
            
            const sql = `
                SELECT
                    WITEL,
                    TO_CHAR(TO_DATE(TANGGAL_PS, 'YYYYMMDD'), 'MM') AS BULAN,
                    COUNT(*) AS TOTAL_ORDER
                FROM PMSDBS.SALES_ALL_PRODUK
                WHERE
                    REGIONAL = 'REG-2'
                    AND TYPE_TRANS = 'NEW SALES'
                    AND PRODUK <> 'ASTINet'
                    AND PRODUK <> 'WMS'
                    AND TO_CHAR(TO_DATE(TANGGAL_PS, 'YYYYMMDD'), 'YYYY') = :year
                    ${witel ? 'AND WITEL = :witel' : ''}
                GROUP BY WITEL, TO_CHAR(TO_DATE(TANGGAL_PS, 'YYYYMMDD'), 'MM')
                ORDER BY WITEL, BULAN
            `;
            
            const binds = { year };
            if (witel) binds.witel = witel;
            
            const startTime = Date.now();
            const result = await connection.execute(sql, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
            const endTime = Date.now();
            
            console.log(`✅ [Performance] Sales Trend query completed in ${endTime - startTime}ms, returned ${result.rows?.length || 0} rows`);
            
            res.status(200).json({
                status: 'success',
                data: result.rows,
                metadata: {
                    year: year,
                    witel: witel || 'all',
                    queryTime: `${endTime - startTime}ms`,
                    totalRecords: result.rows?.length || 0
                },
                timestamp: new Date().toISOString()
            });
        } catch (error) {
            console.error('❌ [Performance] Sales Trend error:', error);
            throw new AppError('Failed to fetch sales trend data', 500, error.message);
        } finally {
            if (connection) {
                try { 
                    await connection.close(); 
                    console.log('🔌 [Performance] Sales Trend connection closed');
                } catch (e) { 
                    console.error('Error closing Oracle connection:', e); 
                }
            }
        }
    }),

    // Get daily sales trend data
    getSalesTrendDaily: catchAsync(async (req, res) => {
        let connection;
        try {
            const { year, bulan } = req.query;
            if (!year || !/^\d{4}$/.test(year) || !bulan || !/^\d{2}$/.test(bulan)) {
                return res.status(400).json({
                    status: 'error',
                    message: 'Parameter year (YYYY) dan bulan (MM) wajib diisi',
                    timestamp: new Date().toISOString()
                });
            }

            console.log(`🔍 [Performance] Sales Trend Daily starting query for year: ${year}, bulan: ${bulan}`);
            connection = await getOracleConnection();
            console.log(`✅ [Performance] Sales Trend Daily connection acquired, executing query...`);
            
            const sql = `
                SELECT
                    WITEL,
                    TO_CHAR(TO_DATE(TANGGAL_PS, 'YYYYMMDD'), 'DD') AS TANGGAL,
                    COUNT(*) AS TOTAL_ORDER
                FROM PMSDBS.SALES_ALL_PRODUK
                WHERE
                    REGIONAL = 'REG-2'
                    AND TYPE_TRANS = 'NEW SALES'
                    AND PRODUK <> 'ASTINet'
                    AND PRODUK <> 'WMS'
                    AND TO_CHAR(TO_DATE(TANGGAL_PS, 'YYYYMMDD'), 'YYYY') = :year
                    AND TO_CHAR(TO_DATE(TANGGAL_PS, 'YYYYMMDD'), 'MM') = :bulan
                GROUP BY WITEL, TO_CHAR(TO_DATE(TANGGAL_PS, 'YYYYMMDD'), 'DD')
                ORDER BY WITEL, TANGGAL
            `;
            
            const startTime = Date.now();
            const result = await connection.execute(sql, { year, bulan }, { outFormat: oracledb.OUT_FORMAT_OBJECT });
            const endTime = Date.now();
            
            console.log(`✅ [Performance] Sales Trend Daily query completed in ${endTime - startTime}ms, returned ${result.rows?.length || 0} rows`);
            
            res.status(200).json({
                status: 'success',
                data: result.rows,
                metadata: {
                    year: year,
                    bulan: bulan,
                    queryTime: `${endTime - startTime}ms`,
                    totalRecords: result.rows?.length || 0
                },
                timestamp: new Date().toISOString()
            });
        } catch (error) {
            console.error('❌ [Performance] Sales Trend Daily error:', error);
            throw new AppError('Failed to fetch daily sales trend data', 500, error.message);
        } finally {
            if (connection) {
                try { 
                    await connection.close(); 
                    console.log('🔌 [Performance] Sales Trend Daily connection closed');
                } catch (e) { 
                    console.error('Error closing Oracle connection:', e); 
                }
            }
        }
    }),

    // Download performance data as Excel
    download: catchAsync(async (req, res) => {
        let connection;
        try {
            console.log('📥 [Performance] Starting Excel download...');
            connection = await getRevenueOracleConnection();
            const result = await connection.execute(
                `SELECT * FROM PMSDBS.MART_REV_PMS_NP_202501 WHERE WITEL_BILL = 'Telkom BEKASI KARAWANG'`,
                [],
                { outFormat: oracledb.OUT_FORMAT_OBJECT }
            );

            console.log('📊 [Performance] Excel data fetched, rows:', result.rows.length);

            const workbook = new ExcelJS.Workbook();
            const worksheet = workbook.addWorksheet('Performance Data');

            // Add headers
            if (result.rows.length > 0) {
                const headers = Object.keys(result.rows[0]);
                worksheet.addRow(headers);
            }

            // Add data
            result.rows.forEach(row => {
                worksheet.addRow(Object.values(row));
            });

            // Set response headers
            res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
            res.setHeader('Content-Disposition', 'attachment; filename=performance_data.xlsx');

            // Write to response
            await workbook.xlsx.write(res);
            res.end();
            console.log('✅ [Performance] Excel file sent successfully');
        } catch (err) {
            console.error('❌ [Performance] Error generating Excel file:', err);
            throw new AppError('Failed to generate Excel file', 500);
        } finally {
            if (connection) {
                try {
                    await connection.close();
                } catch (err) {
                    console.error('Error closing Oracle connection:', err);
                }
            }
        }
    }),

    // Get performance download data
    getPerformanceDownload: async (req, res) => {
        try {
            const query = `
                SELECT 
                    witel,
                    regional,
                    SUM(CASE WHEN product_type = 'NP' THEN revenue ELSE 0 END) as revenue_np,
                    SUM(CASE WHEN product_type = 'POTS' THEN revenue ELSE 0 END) as revenue_pots,
                    SUM(revenue) as total_revenue
                FROM performance_data 
                GROUP BY witel, regional
                ORDER BY total_revenue DESC
            `;
            
            db.query(query, (err, rows) => {
                if (err) {
                    console.error('Error fetching performance download:', err);
                    return res.status(500).json({ error: 'Failed to fetch performance download', details: err.message });
                }
                res.json(rows);
            });
        } catch (error) {
            console.error('Error in performance download controller:', error);
            res.status(500).json({ error: 'Failed to fetch performance download', details: error.message });
        }
    },

    // Get grouped scaling data
    getGroupedScaling: async (req, res) => {
        try {
            const query = `
                SELECT 
                    product_category,
                    SUM(revenue) as total_revenue,
                    COUNT(*) as total_customers
                FROM performance_data 
                GROUP BY product_category
                ORDER BY total_revenue DESC
            `;
            
            db.query(query, (err, rows) => {
                if (err) {
                    console.error('Error fetching grouped scaling:', err);
                    return res.status(500).json({ error: 'Failed to fetch grouped scaling', details: err.message });
                }
                res.json(rows);
            });
        } catch (error) {
            console.error('Error in grouped scaling controller:', error);
            res.status(500).json({ error: 'Failed to fetch grouped scaling', details: error.message });
        }
    },

    // Get grouped scaling per month
    getGroupedScalingPerBulan: async (req, res) => {
        try {
            const query = `
                SELECT 
                    product_category,
                    MONTH(created_at) as month,
                    SUM(revenue) as total_revenue,
                    COUNT(*) as total_customers
                FROM performance_data 
                GROUP BY product_category, MONTH(created_at)
                ORDER BY month, total_revenue DESC
            `;
            
            db.query(query, (err, rows) => {
                if (err) {
                    console.error('Error fetching grouped scaling per bulan:', err);
                    return res.status(500).json({ error: 'Failed to fetch grouped scaling per bulan', details: err.message });
                }
                res.json(rows);
            });
        } catch (error) {
            console.error('Error in grouped scaling per bulan controller:', error);
            res.status(500).json({ error: 'Failed to fetch grouped scaling per bulan', details: error.message });
        }
    },

    // Get grouped scaling POTS per month
    getGroupedScalingPotsPerBulan: async (req, res) => {
        try {
            const query = `
                SELECT 
                    product_category,
                    MONTH(created_at) as month,
                    SUM(revenue) as total_revenue,
                    COUNT(*) as total_customers
                FROM performance_data 
                WHERE product_type = 'POTS'
                GROUP BY product_category, MONTH(created_at)
                ORDER BY month, total_revenue DESC
            `;
            
            db.query(query, (err, rows) => {
                if (err) {
                    console.error('Error fetching grouped scaling POTS per bulan:', err);
                    return res.status(500).json({ error: 'Failed to fetch grouped scaling POTS per bulan', details: err.message });
                }
                res.json(rows);
            });
        } catch (error) {
            console.error('Error in grouped scaling POTS per bulan controller:', error);
            res.status(500).json({ error: 'Failed to fetch grouped scaling POTS per bulan', details: error.message });
        }
    },

    getRevenueResumeMariaDB: async (req, res) => {
        try {
            const { tahun, regional } = req.query;
            const year = tahun || new Date().getFullYear();
            const months = [
                { col: 'jan', num: '01' },
                { col: 'feb', num: '02' },
                { col: 'mar', num: '03' },
                { col: 'apr', num: '04' },
                { col: 'may', num: '05' },
                { col: 'jun', num: '06' },
                { col: 'jul', num: '07' },
                { col: 'aug', num: '08' },
                { col: 'sep', num: '09' },
                { col: 'oct', num: '10' },
                { col: 'nov', num: '11' },
                { col: 'des', num: '12' }
            ];
            
            // 1. Query revenue
            const [revenueRows] = await mysqlPool.query(`
                SELECT witel_bill, rev_type, flag_scaling_sustain_revenue, periode_revenue, total_revenue
                FROM mart_revenue_resume
                WHERE periode_revenue LIKE ?
                    AND regional_bill = ?
            `, [`${year}%`, regional]);
            
            // 2. Query target
            const [targetRows] = await mysqlPool.query(`
                SELECT witel, jan, feb, mar, apr, may, jun, jul, aug, sep, oct, nov, des
                FROM new_target_operasional
                WHERE year = ? AND type = 'Revenue SME'
            `, [year]);
            
            // 3. Create WITEL mapping function
            const mapWitelName = (witelBill) => {
                // Remove 'Telkom ' prefix, trim, and uppercase for robust matching
                return witelBill.replace(/^Telkom\s+/i, '').trim().toUpperCase();
            };
            
            // 4. Pivot revenue per WITEL, breakdown rev_type, breakdown flag_scaling_sustain_revenue
            const witelMap = {};
            for (const row of revenueRows) {
                const witelBill = row.witel_bill;
                const witel = mapWitelName(witelBill); // Map to match target table
                const revType = row.rev_type;
                const flag = row.flag_scaling_sustain_revenue;
                const month = row.periode_revenue.slice(4,6);
                const revenue = Number(row.total_revenue);
                if (!witelMap[witel]) witelMap[witel] = { total: {}, revType: {}, target: {}, achievement: {}, growth: {} };
                if (!witelMap[witel].total[month]) witelMap[witel].total[month] = 0;
                witelMap[witel].total[month] += revenue;
                // Breakdown rev_type
                if (!witelMap[witel].revType[revType]) witelMap[witel].revType[revType] = { total: {}, flag: {} };
                if (!witelMap[witel].revType[revType].total[month]) witelMap[witel].revType[revType].total[month] = 0;
                witelMap[witel].revType[revType].total[month] += revenue;
                // Breakdown flag_scaling_sustain_revenue
                if (!witelMap[witel].revType[revType].flag[flag]) witelMap[witel].revType[revType].flag[flag] = {};
                if (!witelMap[witel].revType[revType].flag[flag][month]) witelMap[witel].revType[revType].flag[flag][month] = 0;
                witelMap[witel].revType[revType].flag[flag][month] += revenue;
            }
            
            // 5. Masukkan target per WITEL
            for (const t of targetRows) {
                const witel = t.witel.trim().toUpperCase();
                if (!witelMap[witel]) {
                    console.log('[DEBUG] Target WITEL tidak ditemukan di revenue:', witel);
                }
                months.forEach(({col, num}) => {
                    witelMap[witel] = witelMap[witel] || { total: {}, revType: {}, target: {}, achievement: {}, growth: {} };
                    witelMap[witel].target[num] = Number(t[col]) || 0;
                });
            }

            // Debug log: cek witel yang tidak dapat target
            for (const witel in witelMap) {
                if (!witelMap[witel].target || Object.values(witelMap[witel].target).every(v => v === 0)) {
                    console.log('[DEBUG] WITEL tanpa target:', witel, witelMap[witel].target);
                }
            }
            // 5. Hitung achievement & growth
            for (const witel in witelMap) {
                let prev = 0;
                months.forEach((m, idx) => {
                    const real = witelMap[witel].total[m.num] || 0;
                    const target = witelMap[witel].target[m.num] || 0;
                    witelMap[witel].achievement[m.num] = target > 0 ? (real / target * 100) : 0;
                    witelMap[witel].growth[m.num] = idx === 0 ? 0 : prev === 0 ? 0 : ((real - prev) / Math.abs(prev)) * 100;
                    prev = real;
                });
                // Growth per rev_type
                for (const revType in witelMap[witel].revType) {
                    let prevType = 0;
                    witelMap[witel].revType[revType].growth = {};
                    months.forEach((m, idx) => {
                        const real = witelMap[witel].revType[revType].total[m.num] || 0;
                        witelMap[witel].revType[revType].growth[m.num] = idx === 0 ? 0 : prevType === 0 ? 0 : ((real - prevType) / Math.abs(prevType)) * 100;
                        prevType = real;
                    });
                    // Growth per flag
                    for (const flag in witelMap[witel].revType[revType].flag) {
                        let prevFlag = 0;
                        witelMap[witel].revType[revType].flag[flag].growth = {};
                        months.forEach((m, idx) => {
                            const real = witelMap[witel].revType[revType].flag[flag][m.num] || 0;
                            witelMap[witel].revType[revType].flag[flag].growth[m.num] = idx === 0 ? 0 : prevFlag === 0 ? 0 : ((real - prevFlag) / Math.abs(prevFlag)) * 100;
                            prevFlag = real;
                        });
                    }
                }
            }
            console.log('[DEBUG] Revenue WITEL keys:', Object.keys(witelMap));
            console.log('[DEBUG] Target WITEL rows:', targetRows.map(t => ({
                witel: t.witel,
                mapped: t.witel.trim().toUpperCase(),
                jan: t.jan
            })));
            res.json({
                year,
                regional,
                months,
                data: witelMap
            });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: 'Failed to get revenue resume', details: err.message });
        }
    }
};

module.exports = performanceController; 