const { mysqlPool } = require('../config/database');
const axios = require('axios');

// Get customer base filters - using sto_telda_data table like old endpoint
const getCustomerBaseFilters = async (req, res) => {
  try {
    const query = `
      SELECT DISTINCT
        new_regional AS regional,
        new_witel AS witel,
        telkom_daerah AS telda
      FROM sto_telda_data
      WHERE new_regional IS NOT NULL AND new_regional != ''
        AND new_witel IS NOT NULL AND new_witel != ''
        AND telkom_daerah IS NOT NULL AND telkom_daerah != ''
      ORDER BY regional, witel, telda
    `;
    
    const [rows] = await mysqlPool.query(query);
    
    // Susun struktur cascading seperti endpoint lama
    const regionals = {};
    rows.forEach(row => {
      if (!regionals[row.regional]) regionals[row.regional] = {};
      if (!regionals[row.regional][row.witel]) regionals[row.regional][row.witel] = [];
      if (!regionals[row.regional][row.witel].includes(row.telda)) {
        regionals[row.regional][row.witel].push(row.telda);
      }
    });
    
    // Ubah ke array agar mudah di-frontend
    const regionalArr = Object.keys(regionals).map(regional => ({
      name: regional,
      witels: Object.keys(regionals[regional]).map(witel => ({
        name: witel,
        teldas: regionals[regional][witel]
      }))
    }));
    
    res.status(200).json(regionalArr);
  } catch (error) {
    console.error('Error fetching customer base filters:', error);
    res.status(500).json({ message: 'Error fetching data for customer base filters', error: error.message });
  }
};

// Get customer base data - using old format response
const getCustomerBase = async (req, res) => {
  try {
    let { page = 1, limit = 20, search = '', regional, witel, telda, nik_am } = req.query;
    page = parseInt(page);
    limit = parseInt(limit);
    const offset = (page - 1) * limit;
    const searchPattern = `%${search}%`;

    // Mapping format regional/witel seperti endpoint lama
    function mapRegionalToDbFormat(regional) {
      if (!regional) return '';
      // "Regional 2" => "REG-2"
      const match = regional.match(/Regional (\d+)/i);
      if (match) return `REG-${match[1]}`;
      return regional;
    }
    function mapWitelToDbFormat(witel) {
      if (!witel) return '';
      // "Telkom BANDUNG" => "Telkom BANDUNG"
      if (witel.startsWith('Telkom')) return witel;
      return `Telkom ${witel}`;
    }

    // Filter wajib: minimal salah satu regional/witel/telda
    if (!regional && !witel && !telda) {
      return res.status(200).json({ data: [], total: 0 });
    }

    let whereClause = '1=1';
    const params = [];

    // Filter regional
    if (regional) {
      whereClause += ' AND REGIONAL_HO = ?';
      params.push(mapRegionalToDbFormat(regional));
    }
    // Filter witel
    if (witel) {
      whereClause += ' AND WITEL_HO = ?';
      params.push(mapWitelToDbFormat(witel));
    }
    // Filter telda
    if (telda) {
      whereClause += ' AND TELDA_HO = ?';
      params.push(telda);
    }
    // Filter NIK_AM jika ada
    if (nik_am && nik_am !== 'Admin') {
      whereClause += ' AND LOWER(NIK_AM) = LOWER(?)';
      params.push(nik_am);
    }
    // Search
    if (search) {
      whereClause += ` AND (
        NIPNAS LIKE ? OR
        STANDARD_NAME LIKE ? OR
        TELDA_HO LIKE ? OR
        AM_NAME LIKE ? OR
        Segment LIKE ?
      )`;
      params.push(searchPattern, searchPattern, searchPattern, searchPattern, searchPattern);
    }

    const query = `
      SELECT * FROM customer_base
      WHERE ${whereClause}
      ORDER BY monthly_rev DESC
      LIMIT ? OFFSET ?
    `;
    params.push(limit, offset);

    const countQuery = `
      SELECT COUNT(*) as total FROM customer_base
      WHERE ${whereClause}
    `;
    const countParams = params.slice(0, -2); // tanpa limit, offset

    const [results] = await mysqlPool.query(query, params);
    const [countResult] = await mysqlPool.query(countQuery, countParams);
    
    res.status(200).json({ data: results, total: countResult[0].total });
  } catch (error) {
    console.error('Error fetching customer base:', error);
    res.status(500).json({ message: 'Error fetching customer base', error: error.message, data: [], total: 0 });
  }
};

// Get customer detail - simplified version without Oracle dependency
const getCustomerDetail = async (req, res) => {
  try {
    const { nipnas } = req.params;
    
    // Helper untuk merge monthly_rev
    const mergeMonthlyRev = (detail, cb) => {
      if (cb && cb.monthly_rev) detail.monthly_rev = cb.monthly_rev;
      return detail;
    };
    
    // Ambil monthly_rev dari customer_base
    const [cbResult] = await mysqlPool.query('SELECT monthly_rev FROM customer_base WHERE NIPNAS = ?', [nipnas]);
    const cbData = cbResult.length > 0 ? cbResult[0] : null;
    
    // Ambil token terbaru
    const [tokenRows] = await mysqlPool.query('SELECT token FROM api_tokens ORDER BY updated_at DESC LIMIT 1');
    const bearerToken = tokenRows && tokenRows.length > 0 ? tokenRows[0].token : '';
    
    // Try Carent API first
    if (bearerToken) {
      const apiUrl = 'https://carent-backend-prod-msacrm-prod.apps.kpaasjtn1.telkom.co.id/ebis/account/v1/getNipnasAccountV1';
      try {
        const response = await axios.get(apiUrl, {
          params: {
            idValue: nipnas,
            idType: 'Customer',
            server: 'ebisprod',
          },
          headers: {
            'Authorization': `Basic ${bearerToken}`,
            'Accept': 'application/json',
            'User-Agent': 'Mozilla/5.0',
            'Referer': 'https://carent.telkom.co.id/',
          },
          validateStatus: () => true,
        });
        
        // Jika sukses (status 200), simpan ke customer_detail
        if (response.status === 200 && response.data && response.data.data && response.data.data.length > 0) {
          const detail = response.data.data[0];
          const nipnasValue = detail.x_pti1__nipnas || detail.nipnas || nipnas;
          
          await mysqlPool.query(
            `REPLACE INTO customer_detail (
              nipnas, row_id, name, cust_since_dt, email_addr, main_ph_num, ou_type_cd, x_customer_tier, x_pti1_region, x_pti1_segment, x_pti1_sub_segment, x_pti1_witel, cust_stat_cd, addr_name, addr_district, addr_city, addr_country, addr_zipcode, primary_contact, work_phone
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              nipnasValue,
              detail.row_id || null,
              detail.name || '',
              detail.cust_since_dt || null,
              detail.email_addr || '',
              detail.main_ph_num || '',
              detail.ou_type_cd || '',
              detail.x_customer_tier || '',
              detail.x_pti1_region || '',
              detail.x_pti1_segment || '',
              detail.x_pti1_sub_segment || '',
              detail.x_pti1_witel || '',
              detail.cust_stat_cd || '',
              detail.addr_name || '',
              detail.addr_district || '',
              detail.addr_city || '',
              detail.addr_country || '',
              detail.addr_zipcode || '',
              detail.primary_contact || '',
              detail.work_phone || ''
            ]
          );
          
          res.status(200).json({
            success: true,
            data: [mergeMonthlyRev(detail, cbData)]
          });
          return;
        }
      } catch (error) {
        console.error('Carent API error:', error.message);
      }
    }
    
    // Fallback ke database lokal
    const [localResults] = await mysqlPool.query('SELECT * FROM customer_detail WHERE nipnas = ?', [nipnas]);
    
    if (localResults && localResults.length > 0) {
      res.status(200).json({
        success: true,
        data: [mergeMonthlyRev(localResults[0], cbData)]
      });
    } else {
      // Jika tidak ada di customer_detail, cari di customer_base
      const [baseResults] = await mysqlPool.query('SELECT * FROM customer_base WHERE NIPNAS = ?', [nipnas]);
      
      if (baseResults && baseResults.length > 0) {
        res.status(200).json({
          success: true,
          data: [baseResults[0]]
        });
      } else {
        res.status(404).json({
          success: false,
          message: 'Customer not found'
        });
      }
    }
  } catch (error) {
    console.error('Error fetching customer detail:', error);
    res.status(500).json({ message: 'Failed to fetch customer detail', error: error.message });
  }
};

// Get customer services
const getCustomerServices = async (req, res) => {
  try {
    const { rowId } = req.params;
    
    const query = `
      SELECT 
        row_id,
        name,
        sid
      FROM CUSTOMER_SERVICES 
      WHERE customer_row_id = ?
      ORDER BY name
    `;
    
    const [results] = await mysqlPool.query(query, [rowId]);
    
    res.status(200).json({ data: results, recordsTotal: results.length });
  } catch (error) {
    console.error('Error fetching customer services:', error);
    res.status(500).json({ message: 'Failed to fetch customer services', error: error.message });
  }
};

// Get customer profile - using MyTens API
const getCustomerProfile = async (req, res) => {
  try {
    const { nipnas } = req.params;
    
    // Real implementation using MyTens API (always use hardcoded credentials like old backend)
    // Step 1: Generate token eksternal
    const genTokenRes = await axios.post(
      'https://maas-api.mytens.id/users-management/v3/auth/generatetoken',
      {
        clientId: "dGVsa29tdGRzY3VzdG9tZXI=",
        clientSecret: "ZDNhMjk2MmYtOTM1Ni00MzJjLTk0NDYtOTkyOTNhODM1ZTQz"
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json, text/plain, */*'
        }
      }
    );
    const extToken = genTokenRes.data.data.accessToken;

    // Step 2: Login ke API eksternal
    const loginRes = await axios.post(
      'https://maas-api.mytens.id/users-management/v4/auth/login',
      {
        username: '940076',
        password: 'Raffa5th',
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
    const bearer = loginRes.data.data?.accessToken;
    if (!bearer) throw new Error('Failed to get Bearer token');

    // Step 3: Fetch customer profile
    const profileRes = await axios.get(
      `https://maas-api.mytens.id/tds-maps/form/v1/maps/customer-profile/${nipnas}`,
      {
        headers: {
          'Accept': 'application/json',
          'Authorization': `Bearer ${bearer}`,
          'applicationType': 'web',
          'Accept-Language': 'en-US,en;q=0.9',
          'User-Agent': 'Mozilla/5.0',
          'Origin': 'https://newgobeyond.mytens.co.id',
          'Referer': 'https://newgobeyond.mytens.co.id/',
          'timezone': 'Asia/Jakarta'
        }
      }
    );

    // Strip HTML tags from customerSubsidiary if it exists (match old backend)
    if (profileRes.data?.data?.data?.customerSubsidiary) {
      profileRes.data.data.data.customerSubsidiary = profileRes.data.data.data.customerSubsidiary
        .replace(/<[^>]*>/g, '')
        .replace(/\n\s*\n/g, '\n')
        .trim();
    }

    res.json(profileRes.data);
  } catch (error) {
    console.error('Error fetching customer profile:', error);
    res.status(500).json({ error: 'Failed to fetch customer profile', details: error.message });
  }
};

// Get strategic highlight - using MyTens API
const getStrategicHighlight = async (req, res) => {
  try {
    const { nipnas } = req.params;
    
    // Real implementation using MyTens API (always use hardcoded credentials like old backend)
    // Step 1: Generate token eksternal
    const genTokenRes = await axios.post(
      'https://maas-api.mytens.id/users-management/v3/auth/generatetoken',
      {
        clientId: "dGVsa29tdGRzY3VzdG9tZXI=",
        clientSecret: "ZDNhMjk2MmYtOTM1Ni00MzJjLTk0NDYtOTkyOTNhODM1ZTQz"
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json, text/plain, */*'
        }
      }
    );
    const extToken = genTokenRes.data.data.accessToken;

    // Step 2: Login ke API eksternal
    const loginRes = await axios.post(
      'https://maas-api.mytens.id/users-management/v4/auth/login',
      {
        username: '940076',
        password: 'Raffa5th',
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
    const bearer = loginRes.data.data?.accessToken;
    if (!bearer) throw new Error('Failed to get Bearer token');

    // Step 3: Fetch strategic highlight
    const profileRes = await axios.get(
      `https://maas-api.mytens.id/tds-maps/form/v1/maps/strategic-highlight/${nipnas}`,
      {
        headers: {
          'Accept': 'application/json',
          'Authorization': `Bearer ${bearer}`,
          'applicationType': 'web',
          'Accept-Language': 'en-US,en;q=0.9',
          'User-Agent': 'Mozilla/5.0',
          'Origin': 'https://newgobeyond.mytens.co.id',
          'Referer': 'https://newgobeyond.mytens.co.id/',
          'timezone': 'Asia/Jakarta'
        }
      }
    );

    // Clean all WYSIWYG fields from HTML (match old backend)
    const wysiwygFields = [
      'strategicHighlightVision',
      'strategicHighlightMission',
      'strategicHighlightMiddleTermStrategy',
      'strategicHighlightLongTermStrategy',
      'strategicHighlightFinancialAndOperationalPerformance',
      'strategicHighlightAwardsReceived'
    ];
    if (profileRes.data?.data?.data) {
      wysiwygFields.forEach(field => {
        if (profileRes.data.data.data[field]) {
          profileRes.data.data.data[field] = profileRes.data.data.data[field]
            .replace(/<[^>]*>/g, '')
            .replace(/\n\s*\n/g, '\n')
            .trim();
        }
      });
    }

    res.json(profileRes.data);
  } catch (error) {
    console.error('Error fetching strategic highlight:', error);
    res.status(500).json({ error: 'Failed to fetch strategic highlight', details: error.message });
  }
};

// Get management profile - using MyTens API
const getManagementProfile = async (req, res) => {
  try {
    const { nipnas } = req.params;
    
    // Real implementation using MyTens API (always use hardcoded credentials like old backend)
    // Step 1: Generate token eksternal
    const genTokenRes = await axios.post(
      'https://maas-api.mytens.id/users-management/v3/auth/generatetoken',
      {
        clientId: "dGVsa29tdGRzY3VzdG9tZXI=",
        clientSecret: "ZDNhMjk2MmYtOTM1Ni00MzJjLTk0NDYtOTkyOTNhODM1ZTQz"
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json, text/plain, */*'
        }
      }
    );
    const extToken = genTokenRes.data.data.accessToken;

    // Step 2: Login ke API eksternal
    const loginRes = await axios.post(
      'https://maas-api.mytens.id/users-management/v4/auth/login',
      {
        username: '940076',
        password: 'Raffa5th',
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
    const bearer = loginRes.data.data?.accessToken;
    if (!bearer) throw new Error('Failed to get Bearer token');

    // Step 3: Fetch management profile
    const profileRes = await axios.get(
      `https://maas-api.mytens.id/tds-maps/form/v1/maps/management-profile/${nipnas}`,
      {
        headers: {
          'Accept': 'application/json',
          'Authorization': `Bearer ${bearer}`,
          'applicationType': 'web',
          'Accept-Language': 'en-US,en;q=0.9',
          'User-Agent': 'Mozilla/5.0',
          'Origin': 'https://newgobeyond.mytens.co.id',
          'Referer': 'https://newgobeyond.mytens.co.id/',
          'timezone': 'Asia/Jakarta'
        }
      }
    );

    res.json(profileRes.data);
  } catch (error) {
    console.error('Error fetching management profile:', error);
    res.status(500).json({ error: 'Failed to fetch management profile', details: error.message });
  }
};

// Get industry profile - using MyTens API
const getIndustryProfile = async (req, res) => {
  try {
    const { nipnas } = req.params;
    
    // Real implementation using MyTens API (always use hardcoded credentials like old backend)
    // Step 1: Generate token eksternal
    const genTokenRes = await axios.post(
      'https://maas-api.mytens.id/users-management/v3/auth/generatetoken',
      {
        clientId: "dGVsa29tdGRzY3VzdG9tZXI=",
        clientSecret: "ZDNhMjk2MmYtOTM1Ni00MzJjLTk0NDYtOTkyOTNhODM1ZTQz"
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json, text/plain, */*'
        }
      }
    );
    const extToken = genTokenRes.data.data.accessToken;

    // Step 2: Login ke API eksternal
    const loginRes = await axios.post(
      'https://maas-api.mytens.id/users-management/v4/auth/login',
      {
        username: '940076',
        password: 'Raffa5th',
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
    const bearer = loginRes.data.data?.accessToken;
    if (!bearer) throw new Error('Failed to get Bearer token');

    // Step 3: Fetch industry profile
    const profileRes = await axios.get(
      `https://maas-api.mytens.id/tds-maps/form/v1/maps/industry-profiles/${nipnas}`,
      {
        headers: {
          'Accept': 'application/json',
          'Authorization': `Bearer ${bearer}`,
          'applicationType': 'web',
          'Accept-Language': 'en-US,en;q=0.9',
          'User-Agent': 'Mozilla/5.0',
          'Origin': 'https://newgobeyond.mytens.co.id',
          'Referer': 'https://newgobeyond.mytens.co.id/',
          'timezone': 'Asia/Jakarta'
        }
      }
    );

    // Clean HTML from WYSIWYG/text fields (match old backend)
    if (profileRes.data?.data?.data) {
      const d = profileRes.data.data.data;
      // Clean IVCA chart fields
      if (d.ivcaChart) {
        Object.keys(d.ivcaChart).forEach(key => {
          if (typeof d.ivcaChart[key] === 'string') {
            d.ivcaChart[key] = d.ivcaChart[key].replace(/<[^>]*>/g, '').replace(/\n\s*\n/g, '\n').trim();
          }
        });
      }
      // Clean 3C fields
      ['f3cCompetitor', 'f3cCustomer', 'f3cKeyChallenges'].forEach(field => {
        if (typeof d[field] === 'string') {
          d[field] = d[field].replace(/<[^>]*>/g, '').replace(/\n\s*\n/g, '\n').trim();
        }
      });
    }

    res.json(profileRes.data);
  } catch (error) {
    console.error('Error fetching industry profile:', error);
    res.status(500).json({ error: 'Failed to fetch industry profile', details: error.message });
  }
};

// Get benchmark best practices TOWS - using MyTens API
const getBenchmarkBestPracticesTows = async (req, res) => {
  try {
    const { nipnas } = req.params;
    
    // Real implementation using MyTens API (always use hardcoded credentials like old backend)
    // Step 1: Generate token eksternal
    const genTokenRes = await axios.post(
      'https://maas-api.mytens.id/users-management/v3/auth/generatetoken',
      {
        clientId: "dGVsa29tdGRzY3VzdG9tZXI=",
        clientSecret: "ZDNhMjk2MmYtOTM1Ni00MzJjLTk0NDYtOTkyOTNhODM1ZTQz"
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json, text/plain, */*'
        }
      }
    );
    const extToken = genTokenRes.data.data.accessToken;

    // Step 2: Login ke API eksternal
    const loginRes = await axios.post(
      'https://maas-api.mytens.id/users-management/v4/auth/login',
      {
        username: '940076',
        password: 'Raffa5th',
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
    const bearer = loginRes.data.data?.accessToken;
    if (!bearer) throw new Error('Failed to get Bearer token');

    // Step 3: Fetch benchmark best practices TOWS
    const profileRes = await axios.get(
      `https://maas-api.mytens.id/tds-maps/form/v1/maps/benchmark-best-practices-and-tows-analysis/${nipnas}`,
      {
        headers: {
          'Accept': 'application/json',
          'Authorization': `Bearer ${bearer}`,
          'applicationType': 'web',
          'Accept-Language': 'en-US,en;q=0.9',
          'User-Agent': 'Mozilla/5.0',
          'Origin': 'https://newgobeyond.mytens.co.id',
          'Referer': 'https://newgobeyond.mytens.co.id/',
          'timezone': 'Asia/Jakarta'
        }
      }
    );

    // Clean HTML from WYSIWYG/text fields (match old backend)
    if (profileRes.data?.data?.data?.towsAnalysis) {
      const t = profileRes.data.data.data.towsAnalysis;
      Object.keys(t).forEach(key => {
        if (typeof t[key] === 'string') {
          t[key] = t[key].replace(/<[^>]*>/g, '').replace(/\n\s*\n/g, '\n').trim();
        }
      });
    }

    res.json(profileRes.data);
  } catch (error) {
    console.error('Error fetching benchmark best practices TOWS:', error);
    res.status(500).json({ error: 'Failed to fetch benchmark best practices TOWS', details: error.message });
  }
};

// Get customer value innovation - using MyTens API
const getCustomerValueInnovation = async (req, res) => {
  try {
    const { nipnas } = req.params;
    
    // Real implementation using MyTens API (always use hardcoded credentials like old backend)
    // Step 1: Generate token eksternal
    const genTokenRes = await axios.post(
      'https://maas-api.mytens.id/users-management/v3/auth/generatetoken',
      {
        clientId: "dGVsa29tdGRzY3VzdG9tZXI=",
        clientSecret: "ZDNhMjk2MmYtOTM1Ni00MzJjLTk0NDYtOTkyOTNhODM1ZTQz"
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json, text/plain, */*'
        }
      }
    );
    const extToken = genTokenRes.data.data.accessToken;

    // Step 2: Login ke API eksternal
    const loginRes = await axios.post(
      'https://maas-api.mytens.id/users-management/v4/auth/login',
      {
        username: '940076',
        password: 'Raffa5th',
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
    const bearer = loginRes.data.data?.accessToken;
    if (!bearer) throw new Error('Failed to get Bearer token');

    // Step 3: Fetch customer value innovation
    const profileRes = await axios.get(
      `https://maas-api.mytens.id/tds-maps/form/v1/maps/customer-value-innovation/${nipnas}`,
      {
        headers: {
          'Accept': 'application/json',
          'Authorization': `Bearer ${bearer}`,
          'applicationType': 'web',
          'Accept-Language': 'en-US,en;q=0.9',
          'User-Agent': 'Mozilla/5.0',
          'Origin': 'https://newgobeyond.mytens.co.id',
          'Referer': 'https://newgobeyond.mytens.co.id/',
          'timezone': 'Asia/Jakarta'
        }
      }
    );

    res.json(profileRes.data);
  } catch (error) {
    console.error('Error fetching customer value innovation:', error);
    res.status(500).json({ error: 'Failed to fetch customer value innovation', details: error.message });
  }
};

// Get revenue wallet shared - using MyTens API
const getRevenueWalletShared = async (req, res) => {
  try {
    const { nipnas } = req.params;
    
    // Real implementation using MyTens API (always use hardcoded credentials like old backend)
    // Step 1: Generate token eksternal
    const genTokenRes = await axios.post(
      'https://maas-api.mytens.id/users-management/v3/auth/generatetoken',
      {
        clientId: "dGVsa29tdGRzY3VzdG9tZXI=",
        clientSecret: "ZDNhMjk2MmYtOTM1Ni00MzJjLTk0NDYtOTkyOTNhODM1ZTQz"
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json, text/plain, */*'
        }
      }
    );
    const extToken = genTokenRes.data.data.accessToken;

    // Step 2: Login ke API eksternal
    const loginRes = await axios.post(
      'https://maas-api.mytens.id/users-management/v4/auth/login',
      {
        username: '940076',
        password: 'Raffa5th',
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
    const bearer = loginRes.data.data?.accessToken;
    if (!bearer) throw new Error('Failed to get Bearer token');

    // Step 3: Fetch revenue and wallet shared (using correct URL from old backend)
    const profileRes = await axios.get(
      `https://maas-api.mytens.id/tds-maps/form/v1/maps/revenue-and-wallet-shared/${nipnas}`,
      {
        headers: {
          'Accept': 'application/json',
          'Authorization': `Bearer ${bearer}`,
          'applicationType': 'web',
          'Accept-Language': 'en-US,en;q=0.9',
          'User-Agent': 'Mozilla/5.0',
          'Origin': 'https://newgobeyond.mytens.co.id',
          'Referer': 'https://newgobeyond.mytens.co.id/',
          'timezone': 'Asia/Jakarta'
        }
      }
    );
    
    // Clean HTML from all string fields in data (same as old backend)
    let data = profileRes.data?.data;
    function cleanStrings(obj) {
      if (typeof obj === 'string') {
        return obj.replace(/<[^>]*>/g, '').replace(/\n\s*\n/g, '\n').trim();
      } else if (Array.isArray(obj)) {
        return obj.map(cleanStrings);
      } else if (typeof obj === 'object' && obj !== null) {
        const cleaned = {};
        for (const key in obj) {
          cleaned[key] = cleanStrings(obj[key]);
        }
        return cleaned;
      }
      return obj;
    }
    data = cleanStrings(data);
    res.json({ success: true, data });
  } catch (error) {
    console.error('Error fetching revenue wallet shared:', error);
    res.status(500).json({ error: 'Failed to fetch revenue wallet shared', details: error.message });
  }
};

// Get history gangguan - using MyTens API
const getHistoryGangguan = async (req, res) => {
  try {
    const { nipnas } = req.params;
    
    // Real implementation using MyTens API (always use hardcoded credentials like old backend)
    // Step 1: Generate token eksternal
    const genTokenRes = await axios.post(
      'https://maas-api.mytens.id/users-management/v3/auth/generatetoken',
      {
        clientId: "dGVsa29tdGRzY3VzdG9tZXI=",
        clientSecret: "ZDNhMjk2MmYtOTM1Ni00MzJjLTk0NDYtOTkyOTNhODM1ZTQz"
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json, text/plain, */*'
        }
      }
    );
    const extToken = genTokenRes.data.data.accessToken;

    // Step 2: Login ke API eksternal
    const loginRes = await axios.post(
      'https://maas-api.mytens.id/users-management/v4/auth/login',
      {
        username: '940076',
        password: 'Raffa5th',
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
    const bearer = loginRes.data.data?.accessToken;
    if (!bearer) throw new Error('Failed to get Bearer token');

    // Step 3: Fetch history gangguan (using correct URL from old backend)
    const gangguanRes = await axios.get(
      `https://maas-api.mytens.id/tds-maps/form/v1/maps/complaint-and-solution/${nipnas}`,
      {
        headers: {
          'Accept': 'application/json',
          'Authorization': `Bearer ${bearer}`,
          'applicationType': 'web',
          'Accept-Language': 'en-US,en;q=0.9',
          'User-Agent': 'Mozilla/5.0',
          'Origin': 'https://newgobeyond.mytens.co.id',
          'Referer': 'https://newgobeyond.mytens.co.id/',
          'timezone': 'Asia/Jakarta'
        }
      }
    );
    
    // Clean HTML from all string fields in data (same as old backend)
    let data = gangguanRes.data?.data;
    function cleanStrings(obj) {
      if (typeof obj === 'string') {
        return obj.replace(/<[^>]*>/g, '').replace(/\n\s*\n/g, '\n').trim();
      } else if (Array.isArray(obj)) {
        return obj.map(cleanStrings);
      } else if (typeof obj === 'object' && obj !== null) {
        const cleaned = {};
        for (const key in obj) {
          cleaned[key] = cleanStrings(obj[key]);
        }
        return cleaned;
      }
      return obj;
    }
    data = cleanStrings(data);
    res.json({ success: true, data });
  } catch (error) {
    console.error('Error fetching history gangguan:', error);
    res.status(500).json({ error: 'Failed to fetch history gangguan', details: error.message });
  }
};

// Get customer revenue per product
const getCustomerRevenuePerProduct = async (req, res) => {
  try {
    const { nipnas } = req.params;
    
    // Real implementation using Oracle (always try Oracle like old backend)
    const { getRevenueOracleConnection } = require('../config/database');
    let connection;
    try {
      connection = await getRevenueOracleConnection();
      const oracledb = require('oracledb');
      const now = new Date();
      const year = now.getFullYear();
      const nMinus1 = now.getMonth(); // 0-based, Jan=0, N-1
      const months = Array.from({ length: nMinus1 }, (_, i) => (i + 1).toString().padStart(2, '0'));
      let allRows = [];
      
      for (const mm of months) {
        const npTable = `PMSDBS.MART_REV_PMS_NP_${year}${mm}`;
        const potsTable = `PMSDBS.MART_REV_PMS_POTS_${year}${mm}`;
        
        // NP
        const npSql = `SELECT GROUP5, SUM(REVENUE) AS TOTAL_REVENUE FROM ${npTable} WHERE NIP_NAS = :nipnas GROUP BY GROUP5`;
        try {
          const npRes = await connection.execute(npSql, { nipnas }, { outFormat: oracledb.OUT_FORMAT_OBJECT });
          allRows.push(...(npRes.rows || []).map(row => ({ group5: row.GROUP5, revenue_np: Number(row.TOTAL_REVENUE), revenue_pots: 0 })));
        } catch (e) { /* skip if table not exist */ }
        
        // POTS
        const potsSql = `SELECT GROUP5, SUM(REVENUE) AS TOTAL_REVENUE FROM ${potsTable} WHERE NIP_NAS = :nipnas GROUP BY GROUP5`;
        try {
          const potsRes = await connection.execute(potsSql, { nipnas }, { outFormat: oracledb.OUT_FORMAT_OBJECT });
          allRows.push(...(potsRes.rows || []).map(row => ({ group5: row.GROUP5, revenue_np: 0, revenue_pots: Number(row.TOTAL_REVENUE) })));
        } catch (e) { /* skip if table not exist */ }
      }
      
      // Gabungkan per group5
      const resultMap = {};
      for (const row of allRows) {
        const key = row.group5 || '-';
        if (!resultMap[key]) resultMap[key] = { group5: key, revenue_np: 0, revenue_pots: 0 };
        resultMap[key].revenue_np += row.revenue_np || 0;
        resultMap[key].revenue_pots += row.revenue_pots || 0;
      }
      
      const result = Object.values(resultMap).map(r => ({
        group5: r.group5,
        revenue_np: r.revenue_np,
        revenue_pots: r.revenue_pots,
        total_revenue: r.revenue_np + r.revenue_pots
      })).sort((a, b) => b.total_revenue - a.total_revenue);
      
      res.status(200).json(result);
    } catch (err) {
      console.error('Error fetching revenue per product:', err);
      res.status(500).json({ error: 'Failed to fetch revenue per product', details: err.message });
    } finally {
      if (connection) try { await connection.close(); } catch {}
    }
  } catch (error) {
    console.error('Error in revenue per product:', error);
    res.status(500).json({ message: 'Failed to fetch customer revenue per product', error: error.message });
  }
};

// Get business prospect - using MyTens API
const getBusinessProspect = async (req, res) => {
  try {
    const { nipnas } = req.params;
    
    // Real implementation using MyTens API (always use hardcoded credentials like old backend)
    // Step 1: Generate token eksternal
    const genTokenRes = await axios.post(
      'https://maas-api.mytens.id/users-management/v3/auth/generatetoken',
      {
        clientId: "dGVsa29tdGRzY3VzdG9tZXI=",
        clientSecret: "ZDNhMjk2MmYtOTM1Ni00MzJjLTk0NDYtOTkyOTNhODM1ZTQz"
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json, text/plain, */*'
        }
      }
    );
    const extToken = genTokenRes.data.data.accessToken;

    // Step 2: Login ke API eksternal
    const loginRes = await axios.post(
      'https://maas-api.mytens.id/users-management/v4/auth/login',
      {
        username: '940076',
        password: 'Raffa5th',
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
    const bearer = loginRes.data.data?.accessToken;
    if (!bearer) throw new Error('Failed to get Bearer token');

    // Step 3: Fetch business prospect
    const profileRes = await axios.get(
      `https://maas-api.mytens.id/buying/subsidiary/v1?page=1&size=1000&nipnas=${nipnas}`,
      {
        headers: {
          'Accept': 'application/json',
          'Authorization': `Bearer ${bearer}`,
          'applicationType': 'web',
          'Accept-Language': 'en-US,en;q=0.9',
          'User-Agent': 'Mozilla/5.0',
          'Origin': 'https://newgobeyond.mytens.co.id',
          'Referer': 'https://newgobeyond.mytens.co.id/',
          'timezone': 'Asia/Jakarta'
        }
      }
    );
    
    // Clean HTML from all string fields in data
    function cleanStrings(obj) {
      if (typeof obj === 'string') {
        return obj.replace(/<[^>]*>/g, '').replace(/\n\s*\n/g, '\n').trim();
      } else if (Array.isArray(obj)) {
        return obj.map(cleanStrings);
      } else if (typeof obj === 'object' && obj !== null) {
        const cleaned = {};
        for (const key in obj) {
          cleaned[key] = cleanStrings(obj[key]);
        }
        return cleaned;
      }
      return obj;
    }
    const data = cleanStrings(profileRes.data.data);
    const meta = profileRes.data.meta;
    res.json({ success: true, data, meta });
  } catch (error) {
    console.error('Error fetching business prospect:', error);
    res.status(500).json({ error: 'Failed to fetch business prospect', details: error.message });
  }
};

// Get market trend
const getMarketTrend = async (req, res) => {
  try {
    const { q } = req.query;
    
    if (!q) {
      return res.status(400).json({ error: 'Missing query parameter' });
    }
    
    const apiKey = '46aca5367102490fc5ea845789090dfd';
    const url = `https://gnews.io/api/v4/search?q=${encodeURIComponent(q)}&max=3&lang=id&token=${apiKey}`;
    
    const response = await axios.get(url);
    const data = response.data;
    
    res.status(200).json(data);
  } catch (error) {
    console.error('Error fetching market trend:', error);
    res.status(500).json({ error: 'Failed to fetch market trend', detail: error.message });
  }
};

// IVCA AI Analysis
const analyzeIvcaAI = async (req, res) => {
  try {
    const { customer_name, nipnas, force = false } = req.body;
    
    if (!customer_name || !nipnas) {
      return res.status(400).json({ error: 'customer_name and nipnas are required' });
    }
    
    // Real implementation using OpenAI (always use hardcoded key like old backend)
    // 1. Cek di customer_base dulu (kecuali jika force = true)
    if (!force) {
      const [results] = await mysqlPool.query('SELECT ivca_analysis FROM customer_base WHERE NIPNAS = ? LIMIT 1', [nipnas]);
      if (results && results.length > 0 && results[0].ivca_analysis) {
        // Sudah ada di database, parse JSON string ke object
        try {
          const parsedData = JSON.parse(results[0].ivca_analysis);
          return res.status(200).json({ success: true, data: parsedData, source: 'db' });
        } catch (parseErr) {
          console.error('Error parsing IVCA data:', parseErr);
          return res.status(500).json({ error: 'Failed to parse IVCA data' });
        }
      } else {
        // Belum ada, generate ke OpenAI
        await generateIVCAWithAI(customer_name, nipnas, res);
      }
    } else {
      // Force regenerate
      await generateIVCAWithAI(customer_name, nipnas, res);
    }
  } catch (error) {
    console.error('Error in IVCA AI analysis:', error);
    res.status(500).json({ error: 'Failed to get IVCA analysis', details: error.message });
  }
};

// Helper function to generate IVCA with AI
async function generateIVCAWithAI(customer_name, nipnas, res) {
  try {
    const OpenAI = require('openai');
    const openai = new OpenAI({
      apiKey: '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',
    });
    
    const input = [
      {
        role: 'user',
        content: [
          {
            type: 'input_text',
            text: `buatkan IVCA analysis untuk ${customer_name}`
          }
        ]
      }
    ];
    
    const response = await openai.responses.create({
      model: 'gpt-4.1-mini',
      input,
      text: { format: { type: 'text' } },
      tools: [
        {
          type: 'function',
          name: 'create_ivca_analysis',
          strict: true,
          parameters: {
            type: 'object',
            required: [
              'company_name',
              'website_url',
              'industry',
              'customer',
              'primary_activity',
              'supporting_activity',
              'pain_problems'
            ],
            properties: {
              customer: {
                type: 'string',
                description: "Description of the company's target customer base"
              },
              industry: {
                type: 'string',
                description: 'The industry in which the company operates'
              },
              website_url: {
                type: 'string',
                description: "The URL of the company's official website"
              },
              company_name: {
                type: 'string',
                description: 'The name of the company for which the IVCA analysis is to be conducted'
              },
              pain_problems: {
                type: 'array',
                items: {
                  type: 'string',
                  description: 'Specific pain problem related to the company or industry'
                },
                description: 'List of pain points or problems faced by the company or its customers'
              },
              primary_activity: {
                type: 'string',
                description: 'The primary activity or service that the company provides'
              },
              supporting_activity: {
                type: 'string',
                description: 'Additional activities that support the primary business operations'
              }
            },
            additionalProperties: false
          },
          description: 'Create IVCA analysis for a company profile through company website/web searching, finding details about Industry, Customer, Primary Activity, Supporting Activity, and Pain Problems.'
        }
      ],
      store: true
    });
    
    let output = null;
    if (response && response.output) {
      output = response.output;
    } else if (response && response.choices && response.choices[0]) {
      output = response.choices[0].output;
    }
    
    // Konversi output object ke string JSON sebelum simpan ke database
    const outputString = JSON.stringify(output);
    
    // Simpan ke customer_base berdasarkan NIPNAS
    await mysqlPool.query('UPDATE customer_base SET ivca_analysis = ? WHERE NIPNAS = ?', [outputString, nipnas]);
    
    res.status(200).json({ success: true, data: output, source: 'ai' });
  } catch (errAI) {
    console.error('AI generation error:', errAI);
    res.status(500).json({ error: 'Failed to get IVCA analysis', details: errAI.message });
  }
}

// Get product recommendation by row_id (with IVCA integration)
const getProductRecommendation = async (req, res) => {
  try {
    const { row_id } = req.params;
    const { customer_name, nipnas } = req.query;
    
    if (!customer_name || !nipnas) {
      return res.status(400).json({
        error: 'Missing required parameters',
        details: 'customer_name and nipnas are required'
      });
    }
    
    // Real implementation (always use hardcoded key like old backend)
    // 1. Get IVCA data
    let ivcaData;
    try {
      const ivcaResponse = await axios.post(`${req.protocol}://${req.get('host')}/api/ivca-ai`, {
        customer_name,
        nipnas,
        force: true // Force new analysis
      });
      ivcaData = ivcaResponse.data;
    } catch (error) {
      console.error('Error fetching IVCA data:', error);
      ivcaData = null;
    }

    // 2. Get Telkom Products from local database
    let products = [];
    try {
      // Query database untuk semua produk aktif
      const query = `SELECT * FROM produk WHERE is_active = 1 ORDER BY name ASC`;
      const [results] = await mysqlPool.query(query);
      products = results;
    } catch (e) { 
      console.error('Error fetching products from database:', e);
      // Fallback: gunakan produk mock jika tabel tidak ada atau kosong
      products = [
        {
          slug: 'sd-wan-enterprise',
          name: 'SD-WAN Enterprise',
          brand: 'Telkom Indonesia',
          description: 'Solusi jaringan yang fleksibel dan aman untuk menghubungkan kantor cabang dengan performa optimal',
          start_price: 15000000,
          price_unit: 'bulan',
          image_desktop: 'https://via.placeholder.com/300x200?text=SD-WAN',
          is_new: true,
          is_popular: true,
          is_promo: false,
          category_name: 'Network'
        },
        {
          slug: 'cloud-backup-solution',
          name: 'Cloud Backup Solution',
          brand: 'Telkom Indonesia',
          description: 'Layanan backup cloud yang aman dan scalable untuk melindungi data penting perusahaan',
          start_price: 5000000,
          price_unit: 'bulan',
          image_desktop: 'https://via.placeholder.com/300x200?text=Cloud+Backup',
          is_new: false,
          is_popular: true,
          is_promo: true,
          category_name: 'Cloud'
        },
        {
          slug: 'iot-platform',
          name: 'IoT Platform',
          brand: 'Telkom Indonesia',
          description: 'Platform Internet of Things untuk digitalisasi operasional dan monitoring real-time',
          start_price: 8000000,
          price_unit: 'bulan',
          image_desktop: 'https://via.placeholder.com/300x200?text=IoT+Platform',
          is_new: true,
          is_popular: false,
          is_promo: false,
          category_name: 'IoT'
        }
      ];
    }

    // 3. Get Existing Services
    let existingServices = [];
    let uniqueServiceNames = [];
    if (row_id) {
      try {
        const servicesResponse = await axios.get(`${req.protocol}://${req.get('host')}/api/customer/${row_id}/services`);
        existingServices = servicesResponse.data;
        // Ambil array layanan dari data jika ada
        let serviceArr = [];
        if (Array.isArray(existingServices)) {
          serviceArr = existingServices;
        } else if (existingServices && Array.isArray(existingServices.data)) {
          serviceArr = existingServices.data;
        }
        uniqueServiceNames = [...new Set(serviceArr.map(service => service.name || service.Name).filter(Boolean))];
      } catch (error) {
        console.error('Error fetching existing services:', error);
      }
    }

    // Ambil hanya nama produk utama Telkom dari database
    const productNames = Array.isArray(products) ? products.map(p => p.name).filter(Boolean) : [];

    // Ambil hanya arguments dari function_call di IVCA
    let ivcaArguments = null;
    if (ivcaData && ivcaData.success && Array.isArray(ivcaData.data)) {
      const funcCall = ivcaData.data.find(d => d.type === 'function_call' && d.arguments);
      if (funcCall && funcCall.arguments) {
        try {
          ivcaArguments = JSON.parse(funcCall.arguments);
        } catch (e) {
          ivcaArguments = funcCall.arguments; // fallback as string
        }
      }
    }

    const input = [
      {
        role: 'user',
        content: [
          {
            type: 'input_text',
            text: `Anda adalah Expert Solution Engineer Telkom. Berdasarkan IVCA berikut:\n${JSON.stringify(ivcaArguments, null, 2)}\n\nLayanan eksisting yang sudah dipakai customer ini: ${uniqueServiceNames.join(', ') || '-'}\n\nProduk Telkom yang tersedia: ${productNames.join(', ')}\n\nBuatkan 3 rekomendasi solusi produk Telkom yang relevan untuk customer ini, urutkan prioritas, dan jelaskan alasan singkat padat. Formatkan dengan jelas dan terstruktur bukan tabel. State layanan yang sudah dipakai.`
          }
        ]
      }
    ];

    // === OPENAI o4-mini ===
    const OpenAI = require('openai');
    const openai = new OpenAI({
      apiKey: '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',
    });

    let recommendation = '';
    try {
      const response = await openai.responses.create({
        model: 'gpt-4.1-mini',
        input,
        text: { format: { type: 'text' } },
      });
      recommendation = response.output || (response.choices && response.choices[0]?.output) || '';
    } catch (err) {
      console.error('Error from OpenAI:', err);
      recommendation = 'Gagal mendapatkan rekomendasi dari AI.';
    }

    // Format the final response
    const responseObj = {
      customerId: row_id,
      customerName: customer_name,
      nipnas: nipnas,
      ivcaData: ivcaData,
      uniqueServiceNames: uniqueServiceNames,
      recommendation: recommendation,
      timestamp: new Date().toISOString()
    };

    res.json(responseObj);

  } catch (error) {
    console.error('Error generating product recommendation:', error);
    res.status(500).json({
      error: 'Failed to generate product recommendation',
      details: error.message
    });
  }
};

// Generate product recommendation
const generateProductRecommendation = async (req, res) => {
  try {
    const { standard_name } = req.body;
    
    if (!standard_name) {
      return res.status(400).json({ error: 'standard_name is required' });
    }
    
    // Real implementation using OpenAI (always use hardcoded key like old backend)
    const OpenAI = require('openai');
    const openai = new OpenAI({ 
      apiKey: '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' 
    });
    
    // 1. Cari profil singkat perusahaan via OpenAI
    const profilePrompt = `Ceritakan profil singkat perusahaan bernama: ${standard_name} (maksimal 3 kalimat, bahasa Indonesia)`;
    const profileRes = await openai.chat.completions.create({
      model: 'gpt-4.1-mini',
      messages: [
        { role: 'system', content: 'Kamu adalah analis bisnis B2B Indonesia.' },
        { role: 'user', content: profilePrompt }
      ],
      max_tokens: 256,
      temperature: 0.5
    });
    const profile = profileRes.choices[0]?.message?.content || '';

    // 2. Ambil daftar produk dari database lokal dan siapkan ringkasan untuk AI
    let products = [];
    try {
      // Query database untuk semua produk aktif
      const query = `SELECT * FROM produk WHERE is_active = 1 ORDER BY name ASC`;
      const [results] = await mysqlPool.query(query);
      products = results;
    } catch (e) { 
      console.error('Error fetching products from database:', e);
      // Fallback: gunakan produk mock jika tabel tidak ada atau kosong
      products = [
        {
          slug: 'sd-wan-enterprise',
          name: 'SD-WAN Enterprise',
          brand: 'Telkom Indonesia',
          description: 'Solusi jaringan yang fleksibel dan aman untuk menghubungkan kantor cabang dengan performa optimal',
          start_price: 15000000,
          price_unit: 'bulan',
          image_desktop: 'https://via.placeholder.com/300x200?text=SD-WAN',
          is_new: true,
          is_popular: true,
          is_promo: false,
          category_name: 'Network'
        },
        {
          slug: 'cloud-backup-solution',
          name: 'Cloud Backup Solution',
          brand: 'Telkom Indonesia',
          description: 'Layanan backup cloud yang aman dan scalable untuk melindungi data penting perusahaan',
          start_price: 5000000,
          price_unit: 'bulan',
          image_desktop: 'https://via.placeholder.com/300x200?text=Cloud+Backup',
          is_new: false,
          is_popular: true,
          is_promo: true,
          category_name: 'Cloud'
        },
        {
          slug: 'iot-platform',
          name: 'IoT Platform',
          brand: 'Telkom Indonesia',
          description: 'Platform Internet of Things untuk digitalisasi operasional dan monitoring real-time',
          start_price: 8000000,
          price_unit: 'bulan',
          image_desktop: 'https://via.placeholder.com/300x200?text=IoT+Platform',
          is_new: true,
          is_popular: false,
          is_promo: false,
          category_name: 'IoT'
        }
      ];
    }
    
    // Buat ringkasan produk untuk dikirim ke AI (lebih hemat token)
    const productSummaryForAI = products.map(p => ({
      slug: p.slug,
      name: p.name,
      category: p.category_name || '',
      description: (p.description || p.subtitle || '').substring(0, 150) + '...' // Deskripsi singkat
    }));

    // 3. Rekomendasi produk via OpenAI dengan prompt yang dioptimalkan
    const recPrompt = `Anda adalah expert solution engineer Telkom yang bertugas sebagai mesin rekomendasi.
Tugas Anda adalah merekomendasikan 3 produk yang paling relevan untuk profil perusahaan yang diberikan, dari daftar produk yang tersedia.
Anda HARUS merespon dengan objek JSON. Objek JSON harus memiliki satu kunci "recommendations", yang merupakan array dari 3 objek.

Berikut adalah profil perusahaan:
${profile}

Berikut adalah daftar ringkas produk yang tersedia (gunakan 'slug' untuk identifikasi):
${JSON.stringify(productSummaryForAI, null, 2)}

Untuk setiap 3 produk yang direkomendasikan, berikan "recommendation_reason" yang menjelaskan mengapa produk tersebut cocok.

Struktur untuk setiap objek dalam array "recommendations" HARUS sebagai berikut:
{
  "slug": "slug-produk-yang-dipilih-dari-daftar",
  "recommendation_reason": "Penjelasan rinci Anda mengapa produk ini direkomendasikan."
}

Analisis perusahaan dan produk, lalu kembalikan 3 produk paling relevan dalam format JSON yang ditentukan. Pastikan 'slug' yang dikembalikan ada di dalam daftar produk.`;
    
    const recRes = await openai.chat.completions.create({
      model: 'gpt-4.1-mini', // Menggunakan model yang lebih baru dan efisien
      messages: [
        { role: 'system', content: 'Anda adalah mesin rekomendasi B2B yang menghasilkan output JSON.' },
        { role: 'user', content: recPrompt }
      ],
      response_format: { type: 'json_object' },
      temperature: 0.2 // Suhu lebih rendah untuk hasil yang lebih konsisten
    });

    let finalRecommendations = [];
    try {
        const aiResponse = JSON.parse(recRes.choices[0]?.message?.content || '{}');
        if (aiResponse.recommendations && Array.isArray(aiResponse.recommendations)) {
            // Buat Peta Produk untuk pencarian cepat berdasarkan slug
            const productsBySlug = new Map(products.map(p => [p.slug, p]));

            // Gabungkan hasil dari AI dengan detail produk lengkap
            finalRecommendations = aiResponse.recommendations.map(rec => {
                const productDetail = productsBySlug.get(rec.slug);
                if (!productDetail) return null;

                const formattedPrice = productDetail.start_price ? `Rp${new Intl.NumberFormat('id-ID').format(productDetail.start_price)}` : null;
                const tags = [];
                if (productDetail.is_new) tags.push('Baru');
                if (productDetail.is_popular) tags.push('Populer');
                if (productDetail.is_promo) tags.push('Promo');

                return {
                    name: productDetail.name,
                    brand: productDetail.brand || 'Telkom',
                    description: productDetail.description || productDetail.subtitle || '',
                    price_string: formattedPrice ? `${formattedPrice}/${productDetail.price_unit || 'Unit'}` : 'Harga sesuai permintaan',
                    image_url: productDetail.image_desktop,
                    tags: tags,
                    pkp_status: productDetail.pkp_status,
                    recommendation_reason: rec.recommendation_reason
                };
            }).filter(Boolean); // Hapus hasil null jika slug tidak ditemukan
        }
    } catch (e) {
        console.error('Gagal mem-parsing atau memproses respons AI:', e);
        console.error('Respons mentah dari AI:', recRes.choices[0]?.message?.content);
    }
    
    res.status(200).json({ 
      profile, 
      recommendations: finalRecommendations
    });
  } catch (error) {
    console.error('Error generating product recommendation:', error);
    res.status(500).json({ error: 'Failed to generate product recommendation', details: error.message });
  }
};

module.exports = {
  getCustomerBaseFilters,
  getCustomerBase,
  getCustomerDetail,
  getCustomerServices,
  getCustomerProfile,
  getStrategicHighlight,
  getManagementProfile,
  getIndustryProfile,
  getBenchmarkBestPracticesTows,
  getCustomerValueInnovation,
  getRevenueWalletShared,
  getHistoryGangguan,
  getCustomerRevenuePerProduct,
  getBusinessProspect,
  getMarketTrend,
  analyzeIvcaAI,
  getProductRecommendation,
  generateProductRecommendation
};