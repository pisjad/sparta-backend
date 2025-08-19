const { catchAsync } = require('../middleware/errorHandler.middleware');
const { AppError } = require('../middleware/errorHandler.middleware');
const { getRevenueOracleConnection } = require('../config/database');
const oracledb = require('oracledb');

const collectionController = {
    // Get collection data YTD
    getCollection: catchAsync(async (req, res) => {
        let connection;
        try {
            console.log('🔍 Collection API called - attempting to connect to Oracle...');
            
            connection = await getRevenueOracleConnection();
            console.log('✅ Connected to Oracle database');
            
            // Get current year and month for YTD data (N-1 month calculation)
            const now = new Date();
            const currentYear = now.getFullYear();
            const currentMonth = now.getMonth() + 1;
            const nMinus1Month = currentMonth - 1; // N-1 month for YTD calculation
            
            // Generate NPER values for YTD (N-1 months only)
            const nperValues = [];
            for (let month = 1; month <= nMinus1Month; month++) {
                const nper = `${currentYear}${month.toString().padStart(2, '0')}`;
                nperValues.push(nper);
            }
            
            // If N-1 month is 0 (January), return empty data
            if (nMinus1Month <= 0) {
                console.log('📊 No YTD data available (N-1 month is 0 or negative)');
                return res.status(200).json({
                    status: 'success',
                    data: {
                        summary: {
                            totalOutstanding: 0,
                            totalCollected: 0,
                            collectionRate: 0,
                            overdueAccounts: 0,
                            activeAccounts: 0
                        },
                        monthlyTrend: [],
                        overdueAccounts: [],
                        allOverdue: [],
                        rawData: []
                    },
                    metadata: {
                        totalRecords: 0,
                        year: currentYear,
                        monthsIncluded: 0,
                        ytdCalculation: 'No data available (January)',
                        timestamp: new Date().toISOString()
                    }
                });
            }
            
            console.log('📊 NPER values for YTD (N-1):', nperValues);
            console.log('📊 YTD calculation: Jan to', nMinus1Month === 0 ? 'No data' : `Month ${nMinus1Month}`);
            
            // Get witel filter from query param
            const witelParam = req.query.witel && req.query.witel !== 'All' ? req.query.witel : null;
            console.log('[Collection API] Filter witelParam:', witelParam);
            
            // Build the query with JOIN to get AM information - using DISTINCT to avoid duplicates
            let query = `
                SELECT DISTINCT
                    c.NPER,
                    c.NIP_NAS,
                    c.IDNUMBER,
                    c.ACCOUNT_NAME,
                    c.UBIS,
                    c.DIVISI,
                    c.WITEL,
                    c.JLH_SERVICE_ID,
                    c.BILL_TOTAL,
                    c.COLL_TOTAL,
                    c.COLL_RATE,
                    c.SALDO_AKHIR,
                    c.REFRESH_DATE,
                    m.NAMA_AM,
                    m.WITEL as AM_WITEL
                FROM pmsdbs.COLL_NP c
                LEFT JOIN usr_srv.MYTDS_MASTER_NIPNAS_DBS m 
                    ON c.NIP_NAS = m.NIP_NAS_NEW
                WHERE c.UBIS = 'RBS' 
                    AND c.DIVISI = 'Divre 02'
                    AND c.NPER IN (${nperValues.map((_, i) => `:nper${i}`).join(',')})
            `;
            if (witelParam) {
                query += ` AND c.WITEL = :witel`;
            }
            query += ` ORDER BY c.NPER DESC, c.SALDO_AKHIR DESC`;
            
            // Create bind object for Oracle
            const bindParams = {};
            nperValues.forEach((value, index) => {
                bindParams[`nper${index}`] = value;
            });
            if (witelParam) {
                bindParams['witel'] = witelParam;
            }
            
            console.log('[Collection API] Final SQL:', query);
            console.log('[Collection API] Bind params:', bindParams);
            
            const result = await connection.execute(query, bindParams, {
                outFormat: oracledb.OUT_FORMAT_OBJECT
            });
            
            console.log(`✅ Query executed successfully. Found ${result.rows?.length || 0} records`);
            
            // Process the data
            const collectionData = result.rows || [];
            
            // Calculate summary statistics
            const summary = {
                totalOutstanding: 0,
                totalCollected: 0,
                collectionRate: 0,
                overdueAccounts: 0,
                activeAccounts: collectionData.length
            };
            
            // Group by month for trend analysis
            const monthlyTrend = {};
            const overdueAccounts = [];
            
            collectionData.forEach((row) => {
                const month = row.NPER;
                const billTotal = parseFloat(row.BILL_TOTAL) || 0;
                const collTotal = parseFloat(row.COLL_TOTAL) || 0;
                const saldoAkhir = parseFloat(row.SALDO_AKHIR) || 0;
                
                // Add to summary
                summary.totalOutstanding += saldoAkhir;
                summary.totalCollected += collTotal;
                
                // Group by month
                if (!monthlyTrend[month]) {
                    monthlyTrend[month] = {
                        month: month,
                        collected: 0,
                        target: 0
                    };
                }
                monthlyTrend[month].collected += collTotal;
                monthlyTrend[month].target += billTotal;
                
                // Check for overdue accounts (saldo > 0 and past due date)
                if (saldoAkhir > 0) {
                    // Calculate due date (20th of the month for the billing period)
                    const nperYear = parseInt(row.NPER.substring(0, 4));
                    const nperMonth = parseInt(row.NPER.substring(4, 6));
                    const dueDate = new Date(nperYear, nperMonth - 1, 20); // Month is 0-indexed
                    const today = new Date();
                    
                    // Calculate days overdue
                    const daysOverdue = Math.max(0, Math.floor((today - dueDate) / (1000 * 60 * 60 * 24)));
                    
                    // Only include if overdue (past due date)
                    if (daysOverdue > 0) {
                        overdueAccounts.push({
                            customer: row.ACCOUNT_NAME,
                            amount: saldoAkhir,
                            days: daysOverdue,
                            status: daysOverdue > 30 ? 'Critical' : daysOverdue > 15 ? 'Warning' : 'Normal',
                            am: row.NAMA_AM || 'N/A',
                            nipNas: row.NIP_NAS,
                            nper: row.NPER,
                            witel: row.WITEL || 'N/A',
                            dueDate: dueDate.toISOString().split('T')[0]
                        });
                    }
                }
            });
            
            // Calculate collection rate
            if (summary.totalOutstanding + summary.totalCollected > 0) {
                summary.collectionRate = ((summary.totalCollected / (summary.totalOutstanding + summary.totalCollected)) * 100).toFixed(1);
            }
            
            summary.overdueAccounts = overdueAccounts.length;
            
            // Convert monthly trend to array and sort
            const monthlyTrendArray = Object.values(monthlyTrend).sort((a, b) => a.month.localeCompare(b.month));
            
            res.status(200).json({
                status: 'success',
                data: {
                    summary,
                    monthlyTrend: monthlyTrendArray,
                    overdueAccounts: overdueAccounts.slice(0, 50), // Limit to first 50 for UI preview
                    allOverdue: overdueAccounts, // Full YTD overdue list (no limit) - legacy compatibility
                    rawData: collectionData.slice(0, 100) // Limit raw data for performance
                },
                metadata: {
                    totalRecords: collectionData.length,
                    year: currentYear,
                    monthsIncluded: nMinus1Month,
                    ytdCalculation: `Jan to Month ${nMinus1Month}`,
                    timestamp: new Date().toISOString()
                }
            });
            
        } catch (err) {
            console.error('❌ [Collection] Error fetching collection data:', err);
            
            // Check if it's a connection timeout
            if (err.message && err.message.includes('queueTimeout')) {
                throw new AppError('Connection pool timeout - too many concurrent requests', 500);
            }
            
            throw new AppError('Failed to fetch collection data', 500);
        } finally {
            if (connection) {
                try { 
                    await connection.close(); 
                    console.log('🔌 [Collection] Connection released back to pool');
                } catch (e) { 
                    console.error('Error closing Oracle connection:', e); 
                }
            }
        }
    }),

    // Get collection current month data
    getCollectionCurrentMonth: catchAsync(async (req, res) => {
        let connection;
        try {
            console.log('🔍 Collection Current Month API called...');
            
            connection = await getRevenueOracleConnection();
            console.log('✅ Connected to Oracle database');
            
            // Get current year and month
            const now = new Date();
            const currentYear = now.getFullYear();
            const currentMonth = now.getMonth() + 1;
            const nper = `${currentYear}${currentMonth.toString().padStart(2, '0')}`;
            
            console.log('📊 NPER for current month:', nper);
            
            // Get witel filter from query param
            const witelParam = req.query.witel && req.query.witel !== 'All' ? req.query.witel : null;
            
            // Build the query
            let query = `
                SELECT DISTINCT
                    c.NPER,
                    c.NIP_NAS,
                    c.IDNUMBER,
                    c.ACCOUNT_NAME,
                    c.UBIS,
                    c.DIVISI,
                    c.WITEL,
                    c.JLH_SERVICE_ID,
                    c.BILL_TOTAL,
                    c.COLL_TOTAL,
                    c.COLL_RATE,
                    c.SALDO_AKHIR,
                    c.REFRESH_DATE,
                    m.NAMA_AM,
                    m.WITEL as AM_WITEL
                FROM pmsdbs.COLL_NP c
                LEFT JOIN usr_srv.MYTDS_MASTER_NIPNAS_DBS m 
                    ON c.NIP_NAS = m.NIP_NAS_NEW
                WHERE c.UBIS = 'RBS' 
                    AND c.DIVISI = 'Divre 02'
                    AND c.NPER = :nper
            `;
            
            const bindParams = { nper };
            if (witelParam) {
                query += ` AND c.WITEL = :witel`;
                bindParams['witel'] = witelParam;
            }
            query += ` ORDER BY c.SALDO_AKHIR DESC`;
            
            console.log('[Collection Current Month] SQL:', query);
            console.log('[Collection Current Month] Bind params:', bindParams);
            
            const result = await connection.execute(query, bindParams, {
                outFormat: oracledb.OUT_FORMAT_OBJECT
            });
            
            console.log(`✅ Query executed successfully. Found ${result.rows?.length || 0} records`);
            
            const collectionData = result.rows || [];
            
            // Calculate summary for current month
            const summary = {
                totalOutstanding: 0,
                totalCollected: 0,
                collectionRate: 0,
                activeAccounts: collectionData.length
            };
            
            collectionData.forEach((row) => {
                const billTotal = parseFloat(row.BILL_TOTAL) || 0;
                const collTotal = parseFloat(row.COLL_TOTAL) || 0;
                const saldoAkhir = parseFloat(row.SALDO_AKHIR) || 0;
                
                summary.totalOutstanding += saldoAkhir;
                summary.totalCollected += collTotal;
            });
            
            // Calculate collection rate
            if (summary.totalOutstanding + summary.totalCollected > 0) {
                summary.collectionRate = ((summary.totalCollected / (summary.totalOutstanding + summary.totalCollected)) * 100).toFixed(1);
            }
            
            // Format overdue accounts for current month (legacy compatibility)
            const overdueAccounts = collectionData.map(row => {
                const saldoAkhir = parseFloat(row.SALDO_AKHIR) || 0;
                
                // Calculate due date (20th of the month for the billing period)
                const nperYear = parseInt(row.NPER.substring(0, 4));
                const nperMonth = parseInt(row.NPER.substring(4, 6));
                const dueDate = new Date(nperYear, nperMonth - 1, 20); // Month is 0-indexed
                const today = new Date();
                
                // Calculate days overdue
                const daysOverdue = Math.max(0, Math.floor((today - dueDate) / (1000 * 60 * 60 * 24)));
                
                return {
                    customer: row.ACCOUNT_NAME,
                    amount: saldoAkhir,
                    days: daysOverdue,
                    status: daysOverdue > 30 ? 'Critical' : daysOverdue > 15 ? 'Warning' : 'Normal',
                    am: row.NAMA_AM || 'N/A',
                    nipNas: row.NIP_NAS,
                    nper: row.NPER,
                    witel: row.WITEL || 'N/A',
                    dueDate: dueDate.toISOString().split('T')[0],
                    billTotal: parseFloat(row.BILL_TOTAL) || 0,
                    collTotal: parseFloat(row.COLL_TOTAL) || 0
                };
            });
            
            // Legacy compatibility: return format matching legacy endpoint
            res.status(200).json({
                summary,
                currentPeriod: nper,
                overdueAccounts,
                totalOverdue: overdueAccounts.length
            });
            
        } catch (err) {
            console.error('❌ [Collection Current Month] Error:', err);
            throw new AppError('Failed to fetch collection current month data', 500);
        } finally {
            if (connection) {
                try { 
                    await connection.close(); 
                    console.log('🔌 [Collection Current Month] Connection released back to pool');
                } catch (e) { 
                    console.error('Error closing Oracle connection:', e); 
                }
            }
        }
    })
};

module.exports = collectionController; 