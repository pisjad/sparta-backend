const { catchAsync } = require('../middleware/errorHandler.middleware');
const { AppError } = require('../middleware/errorHandler.middleware');
const { mysqlPool } = require('../config/database');
const { getOracleConnection } = require('../config/database');
const axios = require('axios');
const moment = require('moment');

const dashboardController = {
    // Get dashboard filters (WITEL list from Regional 2)
    getDashboardFilters: catchAsync(async (req, res) => {
        const query = `
            SELECT DISTINCT
                new_witel AS witel
            FROM sto_telda_data
            WHERE new_regional = 'Regional 2'
              AND new_witel IS NOT NULL AND new_witel != ''
            ORDER BY new_witel
        `;
        
        try {
            const [results] = await mysqlPool.query(query);
            const witels = results.map(row => row.witel);
            res.status(200).json(witels);
        } catch (err) {
            throw new AppError('Error fetching dashboard filters', 500);
        }
    }),

    // Get AI News
    getAiNews: catchAsync(async (req, res) => {
        try {
            const [results] = await mysqlPool.query('SELECT * FROM ai_news ORDER BY created_at DESC LIMIT 5');
            res.status(200).json(results);
        } catch (err) {
            throw new AppError('Error fetching AI news', 500);
        }
    }),

    // Get AI Insights
    getAiInsights: catchAsync(async (req, res) => {
        const { date } = req.query;
        let sql = 'SELECT * FROM ai_insights';
        let params = [];
        if (date) {
            sql += ' WHERE analysis_date = ?';
            params.push(date);
        } else {
            sql += ' ORDER BY analysis_date DESC, id DESC LIMIT 10';
        }
        
        try {
            const [results] = await mysqlPool.query(sql, params);
            res.status(200).json(results);
        } catch (err) {
            throw new AppError('Error fetching AI insights', 500);
        }
    }),

    // Get Target Operational
    getTargetOperational: catchAsync(async (req, res) => {
        const { year, witel } = req.query;
        let sql = 'SELECT * FROM new_target_operasional';
        const params = [];
        const conditions = [];
        
        if (year) {
            conditions.push('year = ?');
            params.push(year);
        }
        
        if (witel) {
            conditions.push('witel = ?');
            params.push(witel);
        }
        
        if (conditions.length > 0) {
            sql += ' WHERE ' + conditions.join(' AND ');
        }
        
        try {
            const [results] = await mysqlPool.query(sql, params);
            res.json(results);
        } catch (err) {
            throw new AppError('Error fetching target operational', 500);
        }
    }),

    // Get Realisasi Operational
    getRealisasiOperational: catchAsync(async (req, res) => {
        const { year, witel } = req.query;
        let sql = 'SELECT * FROM realisasi_operational';
        const params = [];
        const conditions = [];
        
        if (year) {
            conditions.push('year = ?');
            params.push(year);
        }
        
        if (witel) {
            conditions.push('witel = ?');
            params.push(witel);
        }
        
        if (conditions.length > 0) {
            sql += ' WHERE ' + conditions.join(' AND ');
        }
        
        try {
            const [results] = await mysqlPool.query(sql, params);
            res.json(results);
        } catch (err) {
            throw new AppError('Error fetching realisasi operational', 500);
        }
    }),

    // AI Analysis - Revenue Trend
    getRevenueTrend: catchAsync(async (req, res) => {
        const year = req.query.year || new Date().getFullYear();
        const witel = req.query.witel;
        
        try {
            const months = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','des'];
            const now = new Date();
            const nMinus1 = now.getMonth(); // 0-based, Jan=0, N-1
            const monthsN1 = months.slice(0, nMinus1);
            
            // Query realisasi hanya dari Revenue SME dan Revenue NGTMA
            let where = 'year=? AND (type=? OR type=?)';
            let params = [year, 'Revenue SME', 'Revenue NGTMA'];
            if (witel) {
                where += ' AND witel=?';
                params.push(witel);
            }
            
            const [realisasiRows] = await mysqlPool.query(`SELECT * FROM realisasi_operational WHERE ${where}`, params);
            
            // Query target dari Revenue SME dan Revenue NGTMA
            let whereTarget = 'year=? AND (type=? OR type=?)';
            let paramsTarget = [year, 'Revenue SME', 'Revenue NGTMA'];
            if (witel) {
                whereTarget += ' AND witel=?';
                paramsTarget.push(witel);
            }
            
            const [targetRows] = await mysqlPool.query(`SELECT * FROM new_target_operasional WHERE ${whereTarget}`, paramsTarget);
            
            // Agregasi total realisasi & target per bulan (N-1)
            const sumPerMonth = (rows, monthsArr) =>
                monthsArr.map(m => rows.reduce((sum, r) => sum + (Number(r[m]) || 0), 0));
            
            const realisasiArr = sumPerMonth(realisasiRows, monthsN1);
            const targetArr = sumPerMonth(targetRows, monthsN1);
            
            const prompt = `\nAnalisa trend revenue berikut (dalam satuan rupiah):\nRealisasi: ${realisasiArr.join(', ')}\nTarget: ${targetArr.join(', ')}\n\nbuatkan insight analisis dalam 1 paragraf singkat.`;
            
            // Use OpenAI for analysis
            const OpenAI = require('openai');
            const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY || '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' });
            
            const aiRes = await openai.chat.completions.create({
                model: 'gpt-4o-mini',
                messages: [
                    { role: 'system', content: 'Kamu adalah expert data analyst' },
                    { role: 'user', content: prompt }
                ],
                max_tokens: 256,
                temperature: 0.5
            });
            
            const text = aiRes.choices[0]?.message?.content || 'Tidak ada respons dari model.';
            res.json({ analysis: text });
        } catch (err) {
            throw new AppError('Gagal analisis AI revenue trend', 500);
        }
    }),

    // AI Analysis - Sales Resume
    getSalesResume: catchAsync(async (req, res) => {
        const year = req.query.year || new Date().getFullYear();
        const witel = req.query.witel;
        
        try {
            const excludeTypes = ['SUSTAIN', 'SCALING', 'NGTMA'];
            let where = 'year=?';
            let params = [year];
            if (witel) {
                where += ' AND witel=?';
                params.push(witel);
            }
            
            const [realisasiRows] = await mysqlPool.query(`SELECT * FROM realisasi_operational WHERE ${where}`, params);
            
            const [targetRows] = await mysqlPool.query('SELECT * FROM new_target_operasional WHERE year=?', [year]);

            // Siapkan data per produk (exclude SUSTAIN, SCALING, NGTMA)
            const months = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','des'];
            const products = realisasiRows.filter(row => !excludeTypes.includes(row.type)).map(row => row.type);
            const data = products.map(prod => {
                const real = realisasiRows.find(r => r.type === prod);
                const tgt = targetRows.find(t => t.type === prod);
                return {
                    product: prod,
                    realisasi: months.map(m => Number(real?.[m] || 0)),
                    target: months.map(m => Number(tgt?.[m] || 0))
                };
            });

            // Prompt ke OpenAI
            const prompt = `\nBerikut data sales per produk (dalam satuan unit):\n${data.map(d => `${d.product}: Realisasi [${d.realisasi.join(', ')}], Target [${d.target.join(', ')}]`).join('\n')}\n\nbuatkan insight  analisis dalam 1 paragraf singkat`;
            
            const OpenAI = require('openai');
            const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY || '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' });
            
            const aiRes = await openai.chat.completions.create({
                model: 'gpt-4o-mini',
                messages: [
                    { role: 'system', content: 'Kamu adalah expert data analyst' },
                    { role: 'user', content: prompt }
                ],
                max_tokens: 512,
                temperature: 0.5
            });
            
            const text = aiRes.choices[0]?.message?.content || '';
            res.json({ analysis: text });
        } catch (err) {
            throw new AppError('Gagal analisis AI sales resume', 500);
        }
    }),

    // AI Analysis - Summary (Gabungan Revenue & Sales + Rekomendasi)
    getSummary: catchAsync(async (req, res) => {
        const year = req.query.year || new Date().getFullYear();
        const witel = req.query.witel;
        
        try {
            const months = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','des'];
            const now = new Date();
            const nMinus1 = now.getMonth(); // 0-based, Jan=0, N-1
            const monthsN1 = months.slice(0, nMinus1);
            
            // Query realisasi hanya dari Revenue SME dan Revenue NGTMA
            let where = 'year=? AND (type=? OR type=?)';
            let params = [year, 'Revenue SME', 'Revenue NGTMA'];
            if (witel) {
                where += ' AND witel=?';
                params.push(witel);
            }
            
            const [realisasiRows] = await mysqlPool.query(`SELECT * FROM realisasi_operational WHERE ${where}`, params);
            
            // Query target dari Revenue SME dan Revenue NGTMA
            let whereTarget = 'year=? AND (type=? OR type=?)';
            let paramsTarget = [year, 'Revenue SME', 'Revenue NGTMA'];
            if (witel) {
                whereTarget += ' AND witel=?';
                paramsTarget.push(witel);
            }
            
            const [targetRows] = await mysqlPool.query(`SELECT * FROM new_target_operasional WHERE ${whereTarget}`, paramsTarget);
            
            const sumPerMonth = (rows, monthsArr) =>
                monthsArr.map(m => rows.reduce((sum, r) => sum + (Number(r[m]) || 0), 0));
            
            const realisasiArr = sumPerMonth(realisasiRows, monthsN1);
            const targetArr = sumPerMonth(targetRows, monthsN1);
            
            // Query sales data
            const excludeTypes = ['SUSTAIN', 'SCALING', 'NGTMA'];
            let whereSales = 'year=?';
            let paramsSales = [year];
            if (witel) {
                whereSales += ' AND witel=?';
                paramsSales.push(witel);
            }
            
            const [salesRealisasiRows] = await mysqlPool.query(`SELECT * FROM realisasi_operational WHERE ${whereSales}`, paramsSales);
            
            const [salesTargetRows] = await mysqlPool.query('SELECT * FROM new_target_operasional WHERE year=?', [year]);
            
            const products = salesRealisasiRows.filter(row => !excludeTypes.includes(row.type)).map(row => row.type);
            const salesData = products.map(prod => {
                const real = salesRealisasiRows.find(r => r.type === prod);
                const tgt = salesTargetRows.find(t => t.type === prod);
                return {
                    product: prod,
                    realisasi: months.map(m => Number(real?.[m] || 0)),
                    target: months.map(m => Number(tgt?.[m] || 0))
                };
            });
            
            // Prompt ke OpenAI
            const prompt = `Berikut data revenue dan sales:
Revenue (rupiah, YTD N-1):
Realisasi: ${realisasiArr.join(', ')}
Target: ${targetArr.join(', ')}

Sales per produk (unit, YTD N-1):
${salesData.map(d => `${d.product}: Realisasi [${d.realisasi.join(', ')}], Target [${d.target.join(', ')}]`).join('\n')}

Buatkan analisis gabungan (2-3 kalimat) tentang pencapaian revenue dan sales, serta berikan 2-3 rekomendasi aksi bisnis yang relevan berdasarkan insight data tersebut. Jawab dalam bahasa Indonesia, format output:
{
  "analysis": "...",
  "recommendation": ["...", "...", "..."]
}`;
            
            const OpenAI = require('openai');
            const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY || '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' });
            
            const aiRes = await openai.chat.completions.create({
                model: 'gpt-4o-mini',
                messages: [
                    { role: 'system', content: 'Kamu adalah expert data analyst.' },
                    { role: 'user', content: prompt }
                ],
                max_tokens: 512,
                temperature: 0.5
            });
            
            let text = aiRes.choices[0]?.message?.content || '';
            
            // Ambil JSON dari blok kode jika ada
            let match = text.match(/```json\s*([\s\S]*?)```/i);
            let jsonStr = match ? match[1] : text;
            if (!jsonStr.trim().startsWith('{')) {
                // Coba cari object di text
                const objMatch = text.match(/{[\s\S]*}/);
                if (objMatch) jsonStr = objMatch[0];
            }
            
            let result = { analysis: '', recommendation: [] };
            try {
                result = JSON.parse(jsonStr);
            } catch (e) {
                // fallback: isi analysis saja
                result.analysis = text;
            }
            
            res.json(result);
        } catch (err) {
            throw new AppError('Gagal analisis AI summary', 500);
        }
    }),

    // AI Chat - Dynamic data-aware chat
    chat: catchAsync(async (req, res) => {
        const { message, witel } = req.body;
        
        if (!message) {
            throw new AppError('Message is required', 400);
        }
        
        const year = new Date().getFullYear();
        const months = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','des'];
        const now = new Date();
        const nMinus1 = now.getMonth(); // 0-based, Jan=0, N-1
        const monthsN1 = months.slice(0, nMinus1);
        
        let context = '';
        let prompt = '';
        
        try {
            // --- Intent detection ---
            const msg = message.toLowerCase();
            
            // 1. Trend revenue
            if (msg.includes('revenue')) {
                // Query realisasi hanya dari Revenue SME dan Revenue NGTMA
                let where = 'year=? AND (type=? OR type=?)';
                let params = [year, 'Revenue SME', 'Revenue NGTMA'];
                if (witel) {
                    where += ' AND witel=?';
                    params.push(witel);
                }
                
                const [realisasiRows] = await mysqlPool.query(`SELECT * FROM realisasi_operational WHERE ${where}`, params);
                
                // Query target dari Revenue SME dan Revenue NGTMA
                let whereTarget = 'year=? AND (type=? OR type=?)';
                let paramsTarget = [year, 'Revenue SME', 'Revenue NGTMA'];
                if (witel) {
                    whereTarget += ' AND witel=?';
                    paramsTarget.push(witel);
                }
                
                const [targetRows] = await mysqlPool.query(`SELECT * FROM new_target_operasional WHERE ${whereTarget}`, paramsTarget);
                
                const sumPerMonth = (rows, monthsArr) =>
                    monthsArr.map(m => rows.reduce((sum, r) => sum + (Number(r[m]) || 0), 0));
                
                const realisasiArr = sumPerMonth(realisasiRows, monthsN1);
                const targetArr = sumPerMonth(targetRows, monthsN1);
                
                context = `Data trend revenue (YTD N-1):\nRealisasi: ${realisasiArr.join(', ')}\nTarget: ${targetArr.join(', ')}`;
                prompt = `Berikut data trend revenue perusahaan:\n${context}\n\n${message}\n\nBuatkan analisis singkat dan insight berdasarkan data di atas. Jawab dalam bahasa Indonesia.`;
            }
            // 2. Pertanyaan umum (fallback)
            else {
                // Ambil data summary revenue & sales
                let where = 'year=? AND (type=? OR type=?)';
                let params = [year, 'Revenue SME', 'Revenue NGTMA'];
                if (witel) {
                    where += ' AND witel=?';
                    params.push(witel);
                }
                
                const [realisasiRows] = await mysqlPool.query(`SELECT * FROM realisasi_operational WHERE ${where}`, params);
                
                const sumPerMonth = (rows, monthsArr) =>
                    monthsArr.map(m => rows.reduce((sum, r) => sum + (Number(r[m]) || 0), 0));
                
                const realisasiArr = sumPerMonth(realisasiRows, monthsN1);
                
                context = `Data summary revenue (YTD N-1):\nRealisasi: ${realisasiArr.join(', ')}`;
                prompt = `Berikut data summary revenue perusahaan:\n${context}\n\n${message}\n\nJawab dengan analisis atau insight yang relevan dan komprehensif. Bahasa Indonesia.`;
            }
            
            // --- OpenAI call ---
            const OpenAI = require('openai');
            const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY || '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' });
            
            const aiRes = await openai.chat.completions.create({
                model: 'gpt-4o-mini',
                messages: [
                    { role: 'system', content: 'Kamu adalah expert data analyst. Jawab singkat, jelas, dan berbasis data.' },
                    { role: 'user', content: prompt }
                ],
                max_tokens: 512,
                temperature: 0.5
            });
            
            const text = aiRes.choices[0]?.message?.content || '';
            res.json({ reply: text });
        } catch (err) {
            throw new AppError('Gagal memproses pertanyaan AI', 500);
        }
    }),

    // Market Trend endpoint for compatibility
    getMarketTrend: catchAsync(async (req, res) => {
        const { q } = req.query;
        if (!q) {
            throw new AppError('Missing query parameter', 400);
        }
        
        const apiKey = '46aca5367102490fc5ea845789090dfd';
        const url = `https://gnews.io/api/v4/search?q=${encodeURIComponent(q)}&max=3&lang=id&token=${apiKey}`;
        
        try {
            const response = await axios.get(url);
            res.json(response.data);
        } catch (err) {
            throw new AppError('Failed to fetch market trend', 500);
        }
    })
};

module.exports = dashboardController; 