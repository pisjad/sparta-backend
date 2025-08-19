const axios = require('axios');
const moment = require('moment');
const fs = require('fs');
const path = require('path');

const { mysqlPool } = require('../config/database');
const { getRevenueOracleConnection } = require('../config/database');

/**
 * Get hierarchical filter data for battlefield (TREG > WITEL > TELDA > STO)
 */
const getBattlefieldFilters = async () => {
    const query = `
        SELECT DISTINCT
            new_regional AS treg,
            new_witel AS witel,
            telkom_daerah AS telda,
            sto
        FROM 
            sto_telda_data
        WHERE
            new_regional IS NOT NULL AND new_regional != '' AND
            new_witel IS NOT NULL AND new_witel != '' AND
            telkom_daerah IS NOT NULL AND telkom_daerah != '' AND
            sto IS NOT NULL AND sto != ''
        ORDER BY
            treg, witel, telda, sto;
    `;

    const [results] = await mysqlPool.execute(query);

    // Process raw data into hierarchical structure
    const hierarchicalData = {};

    results.forEach(row => {
        const { treg, witel, telda, sto } = row;

        // Ensure all levels exist
        if (!hierarchicalData[treg]) {
            hierarchicalData[treg] = {};
        }
        if (!hierarchicalData[treg][witel]) {
            hierarchicalData[treg][witel] = {};
        }
        if (!hierarchicalData[treg][witel][telda]) {
            hierarchicalData[treg][witel][telda] = [];
        }

        // Add STO to Telda
        hierarchicalData[treg][witel][telda].push(sto);
    });

    // Convert structure to array of objects for easier frontend usage
    const finalStructure = Object.keys(hierarchicalData).map(tregName => ({
        name: tregName,
        witels: Object.keys(hierarchicalData[tregName]).map(witelName => ({
            name: witelName,
            teldas: Object.keys(hierarchicalData[tregName][witelName]).map(teldaName => ({
                name: teldaName,
                stos: hierarchicalData[tregName][witelName][teldaName]
            }))
        }))
    }));

    return finalStructure;
};

/**
 * Get STO polygon data from external Telkom dashboard API
 */
const getStoPolygon = async (stoCode) => {
    const url = `https://dashboard.telkom.co.id/hero/indihomemap/statusodp/herosearch/${stoCode}/objecttype/STO`;

    try {
        const response = await axios.get(url, {
            headers: {
                'Accept': 'application/json, text/javascript, */*; q=0.01',
                'Accept-Language': 'en-US,en;q=0.9',
                'Connection': 'keep-alive',
                'Cookie': '_clck=10nq86w%7C2%7Cfti%7C0%7C1828; _ga_6NG02GF42K=GS1.1.1739783709.2.1.1739784582.0.0.0; _ga_JJW17WJDRS=GS1.1.1739783709.2.1.1739784582.60.0.0; _ga_PNHH8QRRWV=GS1.1.1741336422.2.0.1741336422.0.0.0; twk_uuid_608a43965eb20e09cf37a2d5=%7B%22uuid%22%3A%221.SwwFprF3OhIaUOiTBDdeaonOxW0bM3B19iqs8sJDPEjEZPVLafrT56okw9DgAPAeGUcoDdsAY73ML6sSltXG5JVU4cabZDm5SL9Pkceh0Gj5mVdBy3qpZ%22%2C%22version%22%3A3%2C%22domain%22%3A%22telkom.co.id%22%2C%22ts%22%3A1749707481050%7D; _ga_CWH55GQTYS=GS2.1.s1749707479$o6$g0$t1749707481$j58$l0$h0; dashboardtelkom=0342d4c28830e299158e3c2bd0fb4413',
                'Referer': 'https://dashboard.telkom.co.id/hero/indihomemap/statusodp',
                'Sec-Fetch-Dest': 'empty',
                'Sec-Fetch-Mode': 'cors',
                'Sec-Fetch-Site': 'same-origin',
                'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
                'X-Requested-With': 'XMLHttpRequest',
            },
            timeout: 10000 // 10 second timeout
        });

        return response.data;
    } catch (error) {
        console.error(`Error fetching polygon for STO ${stoCode}:`, error.message);
        throw new Error(`Failed to fetch polygon for STO ${stoCode}: ${error.message}`);
    }
};

/**
 * Get ODP points data based on geographic filters
 */
const getOdpPoints = async (filters) => {
    const { treg, witel, telda } = filters;

    // Build the WHERE clause for the sto_telda_data query dynamically
    let stoWhereClause = 'new_regional = ?';
    const stoParams = [treg];

    if (witel) {
        stoWhereClause += ' AND new_witel = ?';
        stoParams.push(witel);
    }
    if (telda) {
        stoWhereClause += ' AND telkom_daerah = ?';
        stoParams.push(telda);
    }

    // Step 1: Get STO codes for the given level
    const stoQuery = `SELECT DISTINCT sto FROM sto_telda_data WHERE ${stoWhereClause}`;
    const [stoResults] = await mysqlPool.execute(stoQuery, stoParams);

    if (stoResults.length === 0) {
        return []; // No STO, so no ODP points
    }

    const stoCodes = stoResults.map(row => row.sto);

    // Step 2: Get ODP points using STO codes (case-insensitive comparison)
    // Create dynamic placeholders for IN clause
    const placeholders = stoCodes.map(() => '?').join(',');
    const odpQuery = `SELECT LATITUDE, LONGITUDE, STATUS, IS_TOTAL, USED FROM odp_data WHERE UPPER(STO) IN (${placeholders}) AND LATITUDE IS NOT NULL AND LONGITUDE IS NOT NULL`;
    const [odpResults] = await mysqlPool.execute(odpQuery, stoCodes.map(code => code.toUpperCase()));

    const points = odpResults.map(row => ({
        lat: row.LATITUDE,
        lng: row.LONGITUDE,
        status: row.STATUS,
        capacity: row.IS_TOTAL,
        used: row.USED
    }));

    return points;
};

/**
 * Get ODP resume data based on filters
 */
const getOdpResume = async (filters) => {
    // Get ODP points data
    const points = await getOdpPoints(filters);

    // Calculate resume
    let statusCounts = {};
    let totalCapacity = 0;
    let totalUsed = 0;
    
    points.forEach(point => {
        statusCounts[point.status] = (statusCounts[point.status] || 0) + 1;
        totalCapacity += point.capacity || 0;
        totalUsed += point.used || 0;
    });

    const occupancy = totalCapacity > 0 ? (totalUsed / totalCapacity) * 100 : 0;
    
    return {
        statusCounts,
        totalOdp: points.length,
        totalCapacity,
        totalUsed,
        occupancy: occupancy.toFixed(2)
    };
};

/**
 * Get revenue resume data with caching support
 */
const getRevenueResume = async (filters) => {
    const { treg, witel, telda } = filters;
    let connection;

    try {
        console.log('🔍 [Revenue Resume] Starting with filters:', { treg, witel, telda });
        
        // Ensure cache directory exists
        const cacheDir = path.join(__dirname, '../cache');
        if (!fs.existsSync(cacheDir)) {
            fs.mkdirSync(cacheDir, { recursive: true });
        }

        const currentMonth = moment().month(); // 0-11
        const year = moment().format('YYYY');
        const monthsToQuery = Array.from({ length: currentMonth }, (_, i) => moment().month(i).format('MM'));
        const regionalBill = treg.replace('Regional ', 'REG-');
        const witelBill = witel ? `Telkom ${witel}` : null;

        console.log('📅 [Revenue Resume] Date calculation:', { 
            currentMonth, 
            year, 
            monthsToQuery,
            regionalBill,
            witelBill 
        });

        const cacheKey = `battlefield-revenue-v2-${regionalBill}-${witelBill || 'ALL'}-${telda || 'ALL'}-${year}.json`;
        const cachePath = path.join(cacheDir, cacheKey);

        // Check for bypass cache flag (useful for development)
        const bypassCache = process.env.BYPASS_REVENUE_CACHE === 'true';

        // Try to load from cache (unless bypassed)
        if (!bypassCache && fs.existsSync(cachePath)) {
            try {
                const cacheContent = fs.readFileSync(cachePath, 'utf8');
                const parsed = JSON.parse(cacheContent);
                // Only use cache if all months are present
                if (monthsToQuery.every(m => parsed.months.includes(moment().month(parseInt(m)-1).format('MMM YYYY')))) {
                    console.log('✅ [Revenue Resume] Using cached data');
                    return parsed;
                }
            } catch (e) {
                console.warn('Cache read error:', e.message);
            }
        }

        console.log('🔌 [Revenue Resume] Connecting to Oracle...');
        connection = await getRevenueOracleConnection();
        const oracledb = require('oracledb');
        console.log('✅ [Revenue Resume] Oracle connected successfully');

        // Check which tables are available
        console.log('🔍 [Revenue Resume] Checking table availability...');
        const checkTableSQL = `
            SELECT table_name 
            FROM all_tables 
            WHERE owner = 'PMSDBS' 
            AND table_name LIKE 'MART_REV_PMS_%'
            ORDER BY table_name DESC
        `;
        
        const tableCheckResult = await connection.execute(checkTableSQL, [], { outFormat: oracledb.OUT_FORMAT_OBJECT });
        const availableTables = tableCheckResult.rows.map(row => row.TABLE_NAME);
        console.log('📋 [Revenue Resume] Available tables:', availableTables.slice(0, 10), '...'); // Show first 10

        // Determine which year/months to use based on available tables
        let actualYear = year;
        let actualMonthsToQuery = monthsToQuery;
        
        // Check if current year tables exist
        const currentYearTableExists = availableTables.some(table => 
            table.includes(`_${year}01`) || table.includes(`_${year}02`)
        );
        
        if (!currentYearTableExists) {
            console.log(`⚠️  [Revenue Resume] No tables found for year ${year}, checking previous year...`);
            const previousYear = (parseInt(year) - 1).toString();
            const previousYearTableExists = availableTables.some(table => 
                table.includes(`_${previousYear}01`) || table.includes(`_${previousYear}02`)
            );
            
            if (previousYearTableExists) {
                actualYear = previousYear;
                actualMonthsToQuery = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];
                console.log(`✅ [Revenue Resume] Using previous year data: ${actualYear}`);
            } else {
                console.log('❌ [Revenue Resume] No suitable tables found');
                return {
                    months: [],
                    groups: [],
                    data: {}
                };
            }
        }

        let monthlyData = {};
        let tablesFound = [];
        let tablesNotFound = [];

        // Query for all months, both POTS and NP, group by GROUP1 and GROUP5
        for (const month of actualMonthsToQuery) {
            const monthName = moment().year(parseInt(actualYear)).month(parseInt(month) - 1).format('MMM YYYY');
            monthlyData[monthName] = {};
            
            for (const type of ['POTS', 'NP']) {
                const tableName = `PMSDBS.MART_REV_PMS_${type}_${actualYear}${month}`;
                let sql, params;
                
                console.log(`🔍 [Revenue Resume] Querying table: ${tableName}`);
                
                if (type === 'POTS') {
                    let whereClause = `REGIONAL_BILL = :regionalBill`;
                    params = { regionalBill };
                    if (witelBill) {
                        whereClause += ` AND WITEL_BILL = :witelBill`;
                        params.witelBill = witelBill;
                    }
                    if (telda) {
                        whereClause += ` AND TELDA = :telda`;
                        params.telda = telda;
                    }
                    sql = `
                        SELECT 
                            GROUP1, GROUP5,
                            SUM(REVENUE) as total_revenue, 
                            COUNT(WITEL_BILL) as customer_count
                        FROM ${tableName}
                        WHERE ${whereClause}
                        GROUP BY GROUP1, GROUP5
                    `;
                } else {
                    let whereClause = `p.REGIONAL_BILL = :regionalBill`;
                    params = { regionalBill };
                    if (witelBill) {
                        whereClause += ` AND p.WITEL_BILL = :witelBill`;
                        params.witelBill = witelBill;
                    }
                    if (telda) {
                        whereClause += ` AND s.TELKOM_DAERAH = :telda`;
                        params.telda = telda;
                    }
                    sql = `
                        SELECT 
                            p.GROUP1, p.GROUP5,
                            SUM(p.REVENUE) as total_revenue, 
                            COUNT(p.WITEL_BILL) as customer_count
                        FROM ${tableName} p
                        LEFT JOIN PMSDBS.SID_STO_TELDA s ON p.CID = s.SID
                        WHERE ${whereClause}
                        GROUP BY p.GROUP1, p.GROUP5
                    `;
                }
                
                try {
                    console.log(`📊 [Revenue Resume] Executing SQL for ${tableName} with params:`, params);
                    const result = await connection.execute(sql, params, { outFormat: oracledb.OUT_FORMAT_OBJECT });
                    console.log(`✅ [Revenue Resume] ${tableName} found, rows: ${result.rows.length}`);
                    tablesFound.push(tableName);
                    
                    result.rows.forEach(row => {
                        const group1 = row.GROUP1 || 'N/A';
                        const group5 = row.GROUP5 || 'N/A';
                        if (!monthlyData[monthName][group1]) monthlyData[monthName][group1] = {};
                        if (!monthlyData[monthName][group1][group5]) monthlyData[monthName][group1][group5] = { revenue: 0, count: 0 };
                        monthlyData[monthName][group1][group5].revenue += row.TOTAL_REVENUE || 0;
                        monthlyData[monthName][group1][group5].count += row.CUSTOMER_COUNT || 0;
                        
                        console.log(`💰 [Revenue Resume] Added revenue: ${row.TOTAL_REVENUE} for ${group1}/${group5} in ${monthName}`);
                    });
                } catch (err) {
                    if (err.errorNum === 942) {
                        // Table not found, skip
                        console.warn(`⚠️  [Revenue Resume] Table ${tableName} not found, skipping...`);
                        tablesNotFound.push(tableName);
                    } else {
                        console.error(`❌ [Revenue Resume] Error querying ${tableName}:`, err);
                        throw err;
                    }
                }
            }
        }

        console.log('📊 [Revenue Resume] Query summary:', {
            tablesFound: tablesFound.length,
            tablesNotFound: tablesNotFound.length,
            tablesFoundList: tablesFound,
            tablesNotFoundList: tablesNotFound
        });

        // Format response: group1 expandable to group5
        const months = Object.keys(monthlyData);
        const allGroups = new Set();
        months.forEach(month => {
            Object.keys(monthlyData[month]).forEach(group1 => allGroups.add(group1));
        });
        
        const groups = Array.from(allGroups).sort().map(group1 => ({
            group1,
            details: months.map(month => {
                const group5s = monthlyData[month][group1] || {};
                return Object.keys(group5s).map(group5 => ({
                    month,
                    group5,
                    revenue: group5s[group5].revenue,
                    count: group5s[group5].count
                }));
            }).flat()
        }));

        const formattedResponse = {
            months,
            groups,
            data: monthlyData
        };

        console.log('📋 [Revenue Resume] Final response summary:', {
            monthsCount: months.length,
            groupsCount: groups.length,
            totalRevenue: groups.reduce((sum, group) => sum + group.details.reduce((s, d) => s + (d.revenue || 0), 0), 0)
        });

        // Save to cache
        try {
            fs.writeFileSync(cachePath, JSON.stringify(formattedResponse, null, 2));
            console.log('💾 [Revenue Resume] Data cached successfully');
        } catch (e) {
            console.warn('Cache write error:', e.message);
        }

        return formattedResponse;

    } catch (error) {
        console.error('❌ [Revenue Resume] Error fetching battlefield revenue resume:', error);
        throw error;
    } finally {
        if (connection) {
            try {
                await connection.close();
                console.log('🔌 [Revenue Resume] Oracle connection closed');
            } catch (e) {
                console.error('Error closing Oracle connection:', e);
            }
        }
    }
};

/**
 * Get dropdown options for STO/TELDA filters
 */
const getStoTeldaOptions = async () => {
    const [regionals] = await mysqlPool.execute('SELECT DISTINCT new_regional FROM sto_telda_data WHERE new_regional IS NOT NULL');
    const [witels] = await mysqlPool.execute('SELECT DISTINCT new_witel, new_regional FROM sto_telda_data WHERE new_witel IS NOT NULL');
    const [daerahs] = await mysqlPool.execute('SELECT DISTINCT sto, telkom_daerah, new_witel, new_regional FROM sto_telda_data WHERE sto IS NOT NULL AND telkom_daerah IS NOT NULL');

    return {
        regionals: regionals.map(r => r.new_regional),
        witels: witels.map(w => ({ witel: w.new_witel, regional: w.new_regional })),
        daerahs: daerahs.map(d => ({ sto: d.sto, telkom_daerah: d.telkom_daerah, witel: d.new_witel, regional: d.new_regional }))
    };
};

/**
 * Get top customers data with caching and complex business logic
 */
const getTopCustomers = async (filters) => {
    const { telkom_daerah, witel, regional, page = 1, limit = 10 } = filters;
    let oracleConn;

    try {
        console.log('🔍 [TopCustomer] Starting with filters:', { telkom_daerah, witel, regional });

        // Caching logic
        const now = new Date();
        const currentYear = now.getFullYear();
        const currentMonth = now.getMonth() + 1; // 1-based
        const nMinus1Month = currentMonth - 1; // N-1 month
        const batchSize = 300;

        // Create base cache key
        const baseCacheKey = `${currentYear}-${nMinus1Month}_${regional || ''}_${witel || ''}_${telkom_daerah || ''}`;

        // Check cache: get all existing batches
        const cacheQuery = 'SELECT cache_key, data FROM top_customer_cache WHERE cache_key LIKE ?';
        const [cacheRows] = await mysqlPool.execute(cacheQuery, [`${baseCacheKey}_batch%`]);

        if (cacheRows.length > 0) {
            console.log('✅ [TopCustomer] Using cached data');
            // Combine all batches
            let allList = [];
            let top10Cache = null;
            let filterOptions = null;

            // Sort batches by index
            const sortedBatches = cacheRows.sort((a, b) => {
                const aIdx = parseInt(a.cache_key.split('_batch')[1], 10);
                const bIdx = parseInt(b.cache_key.split('_batch')[1], 10);
                return aIdx - bIdx;
            });

            sortedBatches.forEach(batch => {
                const data = JSON.parse(batch.data);
                if (!top10Cache && data.top10) top10Cache = data.top10;
                if (!filterOptions && data.filterOptions) filterOptions = data.filterOptions;
                allList = allList.concat(data.list || []);
            });

            return {
                top10: top10Cache || [],
                list: allList,
                total: allList.length,
                filterOptions: filterOptions || { telkom_daerah: [], subsegmen_ho: [] }
            };
        }

        console.log('🔌 [TopCustomer] Connecting to Oracle...');
        
        // Category calculation function
        const getKategori = (revenue) => {
            try {
                const ytdMonths = nMinus1Month;
                const perBulan = revenue / (ytdMonths || 1);
                if (perBulan <= 1_000_000) return 'low';
                if (perBulan <= 5_000_000) return 'middle';
                return 'high';
            } catch (err) {
                console.error('[TopCustomer] Error in getKategori:', err, { revenue, ytdMonths: nMinus1Month });
                return 'low'; // fallback
            }
        };

        // Get STO mapping from MySQL
        const [stoRows] = await mysqlPool.execute('SELECT * FROM sto_telda_data');
        const stoMap = {};
        stoRows.forEach(row => { stoMap[row.sto] = row; });

        let stoList = [];
        if (telkom_daerah) {
            const [stoRowsTelda] = await mysqlPool.execute('SELECT sto FROM sto_telda_data WHERE telkom_daerah = ?', [telkom_daerah]);
            stoList = stoRowsTelda.map(r => r.sto);
            if (stoList.length === 0) {
                console.log('⚠️ [TopCustomer] No STO found for telkom_daerah:', telkom_daerah);
                return { top10: [], list: [], total: 0, filterOptions: { telkom_daerah: [], subsegmen_ho: [] } };
            }
        }

        // Get Oracle connection
        oracleConn = await getRevenueOracleConnection();
        const oracledb = require('oracledb');
        console.log('✅ [TopCustomer] Oracle connected');

        // Check available tables first
        const checkTableSQL = `
            SELECT table_name 
            FROM all_tables 
            WHERE owner = 'PMSDBS' 
            AND table_name LIKE 'MART_REV_PMS_%'
            ORDER BY table_name DESC
        `;
        
        const tableCheckResult = await oracleConn.execute(checkTableSQL, [], { outFormat: oracledb.OUT_FORMAT_OBJECT });
        const availableTables = tableCheckResult.rows.map(row => row.TABLE_NAME);
        console.log('📋 [TopCustomer] Available tables:', availableTables.slice(0, 10), '...');

        // Determine which year/months to use based on available tables
        let actualYear = currentYear.toString();
        let actualMonthsToQuery = Array.from({ length: nMinus1Month }, (_, i) => (i + 1).toString().padStart(2, '0'));
        
        // Check if current year tables exist
        const currentYearTableExists = availableTables.some(table => 
            table.includes(`_${actualYear}01`) || table.includes(`_${actualYear}02`)
        );
        
        if (!currentYearTableExists) {
            console.log(`⚠️ [TopCustomer] No tables found for year ${actualYear}, using previous year...`);
            const previousYear = (parseInt(actualYear) - 1).toString();
            actualYear = previousYear;
            actualMonthsToQuery = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];
            console.log(`✅ [TopCustomer] Using previous year data: ${actualYear}`);
        }

        // Build parameter values for string literals
        const regionalValue = regional || '';
        const witelValue = witel || '';
        const stoValues = telkom_daerah && stoList.length ? stoList.map(sto => `'${sto}'`).join(',') : '';

        // Build UNION queries for each month
        let potsUnionQueries = [];
        let nonPotsUnionQueries = [];

        for (const month of actualMonthsToQuery) {
            const tableSuffix = `${actualYear}${month}`;
            
            potsUnionQueries.push(`
                SELECT standard_name, nip_nas, subsegmen_ho, group5, csto, 
                       revenue, nd, ncli, gl_acc, '${month}' as month
                FROM PMSDBS.MART_REV_PMS_POTS_${tableSuffix}
                WHERE 1=1
                ${regional ? ` AND regional_bill = '${regionalValue}'` : ''}
                ${witel ? ` AND witel_bill = '${witelValue}'` : ''}
                ${telkom_daerah && stoList.length ? ` AND csto IN (${stoValues})` : ''}
            `);
            
            nonPotsUnionQueries.push(`
                SELECT standard_name, nip_nas, subsegmen_ho, group5, sa_sto, 
                       revenue, cid, circuit_speed, gl_account, '${month}' as month
                FROM PMSDBS.MART_REV_PMS_NP_${tableSuffix}
                WHERE 1=1
                ${regional ? ` AND regional_bill = '${regionalValue}'` : ''}
                ${witel ? ` AND witel_bill = '${witelValue}'` : ''}
                ${telkom_daerah && stoList.length ? ` AND SUBSTR(sa_sto,1,3) IN (${stoValues})` : ''}
            `);
        }

        // Execute POTS query
        const potsSql = `SELECT standard_name, nip_nas, subsegmen_ho, group5, csto, 
                  SUM(revenue) as revenue, nd, ncli, gl_acc
           FROM (
             ${potsUnionQueries.join('\nUNION ALL\n')}
           )
           GROUP BY standard_name, nip_nas, subsegmen_ho, group5, csto, nd, ncli, gl_acc`;

        console.log('📊 [TopCustomer] Executing POTS query...');
        const potsResult = await oracleConn.execute(potsSql, [], { outFormat: oracledb.OUT_FORMAT_OBJECT });
        console.log(`✅ [TopCustomer] POTS query completed: ${potsResult.rows.length} rows`);

        // Execute Non-POTS query
        const nonPotsSql = `SELECT standard_name, nip_nas, subsegmen_ho, group5, sa_sto, 
                  SUM(revenue) as revenue, cid, circuit_speed, gl_account
           FROM (
             ${nonPotsUnionQueries.join('\nUNION ALL\n')}
           )
           GROUP BY standard_name, nip_nas, subsegmen_ho, group5, sa_sto, cid, circuit_speed, gl_account`;

        console.log('📊 [TopCustomer] Executing Non-POTS query...');
        const nonPotsResult = await oracleConn.execute(nonPotsSql, [], { outFormat: oracledb.OUT_FORMAT_OBJECT });
        console.log(`✅ [TopCustomer] Non-POTS query completed: ${nonPotsResult.rows.length} rows`);

        // Close Oracle connection after queries
        if (oracleConn) {
            try {
                await oracleConn.close();
                console.log('🔌 [TopCustomer] Oracle connection closed after queries');
            } catch (e) {
                console.error('Error closing Oracle connection after queries:', e);
            }
            oracleConn = null; // Set to null to prevent double close
        }

        // Process and map results
        const potsRows = (potsResult.rows || []).map(row => {
            const mapping = stoMap[row.CSTO] || {};
            return {
                standard_name: row.STANDARD_NAME,
                nip_nas: row.NIP_NAS,
                subsegmen_ho: row.SUBSEGMEN_HO,
                group5: row.GROUP5,
                csto: row.CSTO,
                revenue: row.REVENUE,
                nd: row.ND,
                ncli: row.NCLI,
                telkom_daerah: mapping.telkom_daerah,
                new_witel: mapping.new_witel,
                new_regional: mapping.new_regional,
                is_pots: true
            };
        });

        const nonPotsRows = (nonPotsResult.rows || []).map(row => {
            const csto = row.SA_STO ? row.SA_STO.substring(0, 3) : null;
            const mapping = stoMap[csto] || {};
            return {
                standard_name: row.STANDARD_NAME,
                nip_nas: row.NIP_NAS,
                subsegmen_ho: row.SUBSEGMEN_HO,
                group5: row.GROUP5,
                csto,
                revenue: row.REVENUE,
                cid: row.CID,
                circuit_speed: row.CIRCUIT_SPEED,
                telkom_daerah: mapping.telkom_daerah,
                new_witel: mapping.new_witel,
                new_regional: mapping.new_regional,
                is_pots: false
            };
        });

        let allRows = [...potsRows, ...nonPotsRows].filter(r => r.standard_name);
        console.log(`📊 [TopCustomer] Total processed rows: ${allRows.length}`);

        // First pass: Group all customers by NIPNAS+standard_name only for both Top 10 and full list
        const customerMap = {};
        allRows.forEach(row => {
            if (!row.nip_nas) return;
            const key = row.nip_nas + '|' + row.standard_name; // Simplified key: only NIPNAS + name
            if (!customerMap[key]) {
                customerMap[key] = {
                    standard_name: row.standard_name,
                    nip_nas: row.nip_nas,
                    subsegmen_ho: row.subsegmen_ho, // Take first one
                    telkom_daerah: row.telkom_daerah, // Take first one
                    new_witel: row.new_witel,
                    new_regional: row.new_regional,
                    total_revenue: 0,
                    layanan: {},
                    // Track all telkom_daerah this customer has services in
                    telkom_daerah_list: new Set(),
                    // Track revenue per telkom_daerah for prioritization
                    telkom_daerah_revenue: {}
                };
            }
            
            // Update totals
            customerMap[key].total_revenue += Number(row.revenue) || 0;
            
            // Track telkom_daerah
            if (row.telkom_daerah) {
                customerMap[key].telkom_daerah_list.add(row.telkom_daerah);
                if (!customerMap[key].telkom_daerah_revenue[row.telkom_daerah]) {
                    customerMap[key].telkom_daerah_revenue[row.telkom_daerah] = 0;
                }
                customerMap[key].telkom_daerah_revenue[row.telkom_daerah] += Number(row.revenue) || 0;
            }

            if (row.group5) {
                if (!customerMap[key].layanan[row.group5]) {
                    customerMap[key].layanan[row.group5] = {
                        total_revenue: 0,
                        service_count: 0,
                        is_pots: row.is_pots,
                        details: {}
                    };
                }
                customerMap[key].layanan[row.group5].total_revenue += Number(row.revenue) || 0;

                // Group details by ND/CID and aggregate
                const detailKey = row.is_pots ? row.nd : row.cid;
                if (detailKey) {
                    if (!customerMap[key].layanan[row.group5].details[detailKey]) {
                        customerMap[key].layanan[row.group5].details[detailKey] = {
                            key: detailKey,
                            revenue: 0,
                            telkom_daerah: row.telkom_daerah, // Track which telkom_daerah this detail belongs to
                            ...(row.is_pots ? { nd: row.nd, ncli: row.ncli } : { cid: row.cid, circuit_speed: row.circuit_speed })
                        };
                    }
                    customerMap[key].layanan[row.group5].details[detailKey].revenue += Number(row.revenue) || 0;
                }
            }
        });

        // Generate Top 10 from customerMap
        const top10 = Object.values(customerMap)
            .map(tc => {
                const kategori = getKategori(tc.total_revenue);
                // Set primary telkom_daerah as the one with highest revenue
                const primaryTelkomDaerah = Object.entries(tc.telkom_daerah_revenue)
                    .sort(([,a], [,b]) => b - a)[0]?.[0] || tc.telkom_daerah;
                
                return {
                    ...tc,
                    telkom_daerah: primaryTelkomDaerah, // Use primary telkom_daerah
                    telkom_daerah_list: Array.from(tc.telkom_daerah_list), // Convert Set to Array
                    kategori,
                    layanan: Object.entries(tc.layanan).map(([group5, data]) => ({
                        group5,
                        total_revenue: data.total_revenue,
                        service_count: Object.keys(data.details).length,
                        is_pots: data.is_pots,
                        details: Object.values(data.details)
                    }))
                };
            })
            .sort((a, b) => b.total_revenue - a.total_revenue)
            .slice(0, 10);

        // Generate full customer list from customerMap (same logic as Top 10)
        let pelangganList = Object.values(customerMap).map(p => {
            const kategori = getKategori(p.total_revenue);
            
            // Set primary telkom_daerah as the one with highest revenue
            const primaryTelkomDaerah = Object.entries(p.telkom_daerah_revenue)
                .sort(([,a], [,b]) => b - a)[0]?.[0] || p.telkom_daerah;
            
            return {
                ...p,
                telkom_daerah: primaryTelkomDaerah, // Use primary telkom_daerah
                telkom_daerah_list: Array.from(p.telkom_daerah_list), // Convert Set to Array
                kategori,
                layanan: Object.entries(p.layanan).map(([group5, data]) => ({
                    group5,
                    total_revenue: data.total_revenue,
                    service_count: Object.keys(data.details).length,
                    is_pots: data.is_pots,
                    details: Object.values(data.details)
                }))
            };
        });

        // Filter options
        const telkomDaerahSet = new Set();
        const subsegmentSet = new Set();
        allRows.forEach(row => {
            if (row.telkom_daerah) telkomDaerahSet.add(row.telkom_daerah);
            if (row.subsegmen_ho) subsegmentSet.add(row.subsegmen_ho);
        });

        // Cache the results in batches
        const totalBatches = Math.ceil(pelangganList.length / batchSize);
        for (let i = 0; i < totalBatches; i++) {
            const batch = pelangganList.slice(i * batchSize, (i + 1) * batchSize);
            const batchData = {
                list: batch,
                ...(i === 0 ? { top10, filterOptions: { telkom_daerah: Array.from(telkomDaerahSet), subsegmen_ho: Array.from(subsegmentSet) } } : {})
            };

            const batchCacheKey = `${baseCacheKey}_batch${i}`;
            await mysqlPool.execute(
                'REPLACE INTO top_customer_cache (cache_key, year, month, regional, witel, telkom_daerah, data, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())',
                [batchCacheKey, currentYear, nMinus1Month, regional, witel, telkom_daerah, JSON.stringify(batchData)]
            );
        }

        console.log(`✅ [TopCustomer] Completed: ${pelangganList.length} customers, ${top10.length} top 10`);

        return {
            top10,
            list: pelangganList,
            total: pelangganList.length,
            filterOptions: {
                telkom_daerah: Array.from(telkomDaerahSet),
                subsegmen_ho: Array.from(subsegmentSet)
            }
        };

    } catch (error) {
        console.error('❌ [TopCustomer] Error fetching top customers:', error);
        throw error;
    } finally {
        if (oracleConn) {
            try {
                await oracleConn.close();
                console.log('🔌 [TopCustomer] Oracle connection closed');
            } catch (e) {
                console.error('Error closing Oracle connection:', e);
            }
        }
    }
};

module.exports = {
    getBattlefieldFilters,
    getStoPolygon,
    getOdpPoints,
    getOdpResume,
    getRevenueResume,
    getStoTeldaOptions,
    getTopCustomers
}; 