import { ChatOpenAI } from "@langchain/openai";
import mysql from "mysql2/promise";
import axios from "axios";
import config from '../config/index.js';
import { 
  getDatabaseSchema, 
  extractIntent, 
  extractEntities, 
  findRelevantTableAndColumns,
  buildSchemaSummary,
  buildSynonymMapping
} from './schema.service.js';

const LLM_API_KEY = config.LLM_API_KEY;
const OPENAI_API_KEY = config.OPENAI_API_KEY;

// Pool MariaDB
let pool;
function getPool() {
  if (!pool) {
    pool = mysql.createPool({
      host: config.DB_HOST,
      user: config.DB_USER,
      password: config.DB_PASSWORD,
      database: config.DB_NAME,
      port: config.DB_PORT,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0
    });
  }
  return pool;
}

// OpenAI API function as fallback
async function callOpenAI(textInput, additionalInstruction = "") {
  try {
    console.log('Calling OpenAI API as fallback with:', {
      textInputLength: textInput.length,
      additionalInstruction,
      hasApiKey: !!OPENAI_API_KEY
    });
    
    const response = await axios.post('https://api.openai.com/v1/chat/completions', {
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a SQL expert and business analyst. ' + additionalInstruction
        },
        {
          role: 'user',
          content: textInput
        }
      ],
      max_tokens: 2000,
      temperature: 0.1
    }, {
      headers: {
        'Authorization': `Bearer ${OPENAI_API_KEY}`,
        'Content-Type': 'application/json'
      }
    });
    
    console.log('OpenAI API response received');
    return {
      response: response.data.choices[0].message.content,
      status: 'success'
    };
  } catch (error) {
    console.error('OpenAI API error:', {
      status: error.response?.status,
      statusText: error.response?.statusText,
      data: error.response?.data,
      message: error.message
    });
    throw error;
  }
}

// Telkom LLM API function with OpenAI fallback
async function callTelkomLLM(textInput, additionalInstruction = "") {
  try {
    console.log('Calling Telkom LLM API with:', {
      url: 'https://telkom-ai-dag.api.apilogy.id/LLama3Summarize/0.0.4/telkomllm/summarize',
      textInputLength: textInput.length,
      additionalInstruction,
      hasApiKey: !!LLM_API_KEY
    });
    
    const response = await axios.post('https://telkom-ai-dag.api.apilogy.id/LLama3Summarize/0.0.4/telkomllm/summarize', {
      text_input: textInput,
      summary_detail: 0.8, // High detail for better SQL generation
      additional_instruction: additionalInstruction
    }, {
      headers: {
        'x-api-key': LLM_API_KEY,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      }
    });
    
    console.log('Telkom LLM API response:', response.data);
    return response.data;
  } catch (error) {
    console.error('Telkom LLM API error, trying OpenAI fallback:', {
      status: error.response?.status,
      statusText: error.response?.statusText,
      message: error.message
    });
    
    // Try OpenAI as fallback
    try {
      console.log('Attempting OpenAI fallback...');
      return await callOpenAI(textInput, additionalInstruction);
    } catch (openaiError) {
      console.error('Both Telkom LLM and OpenAI failed:', openaiError.message);
      throw error; // Throw original error
    }
  }
}

// Extract SQL query from LLM response
function extractSQLFromResponse(response) {
  if (typeof response !== 'string') {
    response = JSON.stringify(response);
  }
  
  // Try to find SQL between ```sql and ``` markers
  const sqlBlockMatch = response.match(/```sql\s*([\s\S]*?)\s*```/i);
  if (sqlBlockMatch) {
    return sqlBlockMatch[1].trim();
  }
  
  // Try to find SQL between ``` and ``` markers
  const codeBlockMatch = response.match(/```\s*([\s\S]*?)\s*```/i);
  if (codeBlockMatch) {
    return codeBlockMatch[1].trim();
  }
  
  // Try to find SQL starting with SELECT, INSERT, UPDATE, DELETE
  const sqlMatch = response.match(/(SELECT|INSERT|UPDATE|DELETE|WITH)\s+[\s\S]*?;/i);
  if (sqlMatch) {
    return sqlMatch[0].trim();
  }
  
  // If no SQL found, return the original response (fallback)
  return response.trim();
}

// Robust agentic query with modular schema system
export async function agenticQuery(prompt, onStep) {
  try {
    console.log('Processing agentic query:', prompt);
    console.log('LLM API Key:', LLM_API_KEY ? 'Set' : 'Not set');
    
    // Step 1: Get database schema using modular system
    console.log('Getting database schema...');
    const schema = await getDatabaseSchema();
    
    if (!schema) {
      throw new Error('Failed to get database schema');
    }
    
    if (onStep) onStep({ type: 'schema_analysis', tables: Object.keys(schema).length });
    
    // Step 2: Extract intent and entities
    console.log('Extracting intent and entities...');
    const intent = extractIntent(prompt);
    const entities = extractEntities(prompt, schema);
    
    if (onStep) onStep({ type: 'intent_extraction', intent: intent.intent });
    if (onStep) onStep({ type: 'entity_extraction', entities: Object.keys(entities) });
    
    console.log('Intent:', intent);
    console.log('Entities:', entities);
    
    // Step 3: Find relevant tables and columns
    const tableMapping = findRelevantTableAndColumns(intent, entities, schema);
    console.log('Table mapping:', tableMapping);
    
    if (onStep) onStep({ type: 'table_mapping', relevantTables: tableMapping.relevantTables });
    
    // Step 4: Generate SQL query using LLM with rich context
    let sqlQuery;
    try {
      const schemaSummary = buildSchemaSummary(schema);
      const synonymMapping = buildSynonymMapping();
      
      const sqlPrompt = `You are a SQL expert. Given this database schema and user question, generate a SQL query.

${schemaSummary}

${synonymMapping}

INTENT: ${intent.intent} (${intent.description})
ENTITIES: ${JSON.stringify(entities, null, 2)}
RELEVANT TABLES: ${tableMapping.relevantTables.join(', ')}
TABLE-COLUMN MAPPING: ${JSON.stringify(tableMapping.tableColumnMapping, null, 2)}

USER QUESTION: ${prompt}

IMPORTANT INSTRUCTIONS:
- Use the most relevant table(s) from the mapping above
- For regional filtering, use regional_bill = 'REG-X' (not witel_bill)
- For witel filtering, use UPPER(witel_bill) LIKE '%WITEL_NAME%'
- For customer filtering, use UPPER(cust_name) LIKE '%CUSTOMER_NAME%'
- For Q1/Q2/Q3/Q4, use periode_revenue BETWEEN 'YYYYMM' AND 'YYYYMM'
- For "seluruh" or "semua", don't filter by specific witel
- Use appropriate JOINs if data is needed from multiple tables
- Always use proper GROUP BY and ORDER BY clauses

Generate only the SQL query, nothing else:`;

      console.log('Calling Telkom LLM for SQL generation with rich context...');
      const sqlResponse = await callTelkomLLM(sqlPrompt, "Generate only the SQL query, nothing else. Use proper table and column names from the schema.");
      let rawResponse = sqlResponse.response || sqlResponse.summary || sqlResponse.text || sqlResponse.content || sqlResponse;
      
      // Extract SQL query from the response
      sqlQuery = extractSQLFromResponse(rawResponse);
      console.log('Generated SQL via LLM with rich context:', sqlQuery);
    } catch (llmError) {
      console.log('LLM failed, using fallback SQL generation:', llmError.message);
      sqlQuery = generateFallbackSQL(prompt, intent, entities, tableMapping);
      console.log('Generated SQL via fallback:', sqlQuery);
    }
    
    if (onStep) onStep({ type: 'sql_generation', query: sqlQuery });
    
    // Step 5: Execute the SQL query
    console.log('Executing SQL query...');
    const connection = getPool();
    const [rows] = await connection.execute(sqlQuery);
    console.log('Query results:', rows.length, 'rows');
    
    if (onStep) onStep({ type: 'data_retrieval', rowCount: rows.length });
    
    // Step 6: Generate insights from the results
    let insight;
    try {
      const insightPrompt = `You are a business analyst. Based on this SQL query result, provide resume  based on ${intent.intent}

QUERY EXECUTED: ${sqlQuery}
RESULTS: ${JSON.stringify(rows, null, 2)}
ORIGINAL QUESTION: ${prompt}
INTENT: ${intent.intent}
ENTITIES: ${JSON.stringify(entities, null, 2)}

`;

      console.log('Calling Telkom LLM for insight generation...');
      const insightResponse = await callTelkomLLM(insightPrompt, "Provide a clear, actionable business insight in Indonesian with key metrics, trends, and recommendations.");
      insight = insightResponse.response || insightResponse.summary || insightResponse.text || insightResponse.content || insightResponse;
      console.log('Generated insight via LLM');
    } catch (llmError) {
      console.log('LLM failed for insight, using fallback:', llmError.message);
      insight = generateFallbackInsight(prompt, sqlQuery, rows, intent, entities);
      console.log('Generated insight via fallback');
    }
    
    if (onStep) onStep({ type: 'insight_generation', insight });
    
    return {
      success: true,
      output: insight,
      data: rows,
      analysis: {
        intent: intent,
        entities: entities,
        relevantTables: tableMapping.relevantTables,
        schemaTables: Object.keys(schema).length
      },
      intermediateSteps: [
        { type: 'schema_analysis', tables: Object.keys(schema).length },
        { type: 'intent_extraction', intent: intent.intent },
        { type: 'entity_extraction', entities: Object.keys(entities) },
        { type: 'table_mapping', relevantTables: tableMapping.relevantTables },
        { type: 'sql_generation', query: sqlQuery },
        { type: 'data_retrieval', rowCount: rows.length },
        { type: 'insight_generation', insight: insight }
      ]
    };
  } catch (error) {
    console.error('Agentic query error:', error);
    return {
      success: false,
      error: error.message,
      output: null
    };
  }
}

// Fallback SQL generation with intent-based logic
function generateFallbackSQL(prompt, intent, entities, tableMapping) {
  const lowerPrompt = prompt.toLowerCase();
  let sqlQuery = '';
  
  // Choose the most relevant table
  const primaryTable = tableMapping.relevantTables[0] || 'mart_revenue_resume';
  
  // Build WHERE clause based on entities
  let whereClause = [];
  
  if (entities.regional) {
    whereClause.push(`regional_bill = '${entities.regional}'`);
  }
  
  if (entities.witel && !lowerPrompt.includes('seluruh') && !lowerPrompt.includes('semua')) {
    whereClause.push(`UPPER(witel_bill) LIKE '%${entities.witel.toUpperCase()}%'`);
  }
  
  if (entities.customer) {
    whereClause.push(`UPPER(cust_name) LIKE '%${entities.customer.toUpperCase()}%'`);
  }
  
  if (entities.quarter) {
    whereClause.push(`periode_revenue BETWEEN '${entities.quarter.startPeriod}' AND '${entities.quarter.endPeriod}'`);
  }
  
  const whereSQL = whereClause.length > 0 ? `WHERE ${whereClause.join(' AND ')}` : '';
  
  // Generate SQL based on intent
  switch (intent.intent) {
    case 'top':
      sqlQuery = `
        SELECT 
          cust_name,
          witel_bill,
          regional_bill,
          SUM(total_revenue) as total_revenue,
          COUNT(*) as record_count
        FROM ${primaryTable}
        ${whereSQL}
        GROUP BY cust_name, witel_bill, regional_bill
        ORDER BY total_revenue DESC
        LIMIT 10
      `;
      break;
      
    case 'trend':
      sqlQuery = `
        SELECT 
          periode_revenue,
          witel_bill,
          regional_bill,
          SUM(total_revenue) as total_revenue,
          COUNT(*) as record_count
        FROM ${primaryTable}
        ${whereSQL}
        GROUP BY periode_revenue, witel_bill, regional_bill
        ORDER BY periode_revenue
        LIMIT 50
      `;
      break;
      
    case 'comparison':
      sqlQuery = `
        SELECT 
          periode_revenue,
          witel_bill,
          regional_bill,
          segmen_bill,
          SUM(total_revenue) as total_revenue,
          COUNT(*) as record_count
        FROM ${primaryTable}
        ${whereSQL}
        GROUP BY periode_revenue, witel_bill, regional_bill, segmen_bill
        ORDER BY periode_revenue, total_revenue DESC
        LIMIT 100
      `;
      break;
      
    default:
      sqlQuery = `
        SELECT 
          periode_revenue,
          witel_bill,
          regional_bill,
          segmen_bill,
          SUM(total_revenue) as total_revenue,
          COUNT(*) as record_count
        FROM ${primaryTable}
        ${whereSQL}
        GROUP BY periode_revenue, witel_bill, regional_bill, segmen_bill
        ORDER BY periode_revenue, total_revenue DESC
        LIMIT 50
      `;
  }
  
  return sqlQuery.trim();
}

// Fallback insight generation
function generateFallbackInsight(prompt, sqlQuery, rows, intent, entities) {
  if (rows.length === 0) {
    return "Tidak ada data yang ditemukan untuk query yang diberikan. Silakan periksa parameter pencarian Anda.";
  }
  
  const totalRevenue = rows.reduce((sum, row) => sum + (parseFloat(row.total_revenue) || 0), 0);
  const totalRecords = rows.reduce((sum, row) => sum + (parseInt(row.record_count) || 0), 0);
  
  let insight = `📊 **Analisis ${intent.intent.toUpperCase()}**\n\n`;
  insight += `💰 **Total Revenue**: Rp ${totalRevenue.toLocaleString('id-ID')}\n`;
  insight += `📈 **Total Records**: ${totalRecords.toLocaleString('id-ID')}\n`;
  insight += `🔍 **Data Points**: ${rows.length} kategori\n\n`;
  
  if (rows.length > 0) {
    const topRevenue = rows[0];
    const bottomRevenue = rows[rows.length - 1];
    
    insight += `🏆 **Revenue Tertinggi**: ${topRevenue.cust_name || topRevenue.witel_bill || 'N/A'} - Rp ${(parseFloat(topRevenue.total_revenue) || 0).toLocaleString('id-ID')}\n`;
    insight += `📉 **Revenue Terendah**: ${bottomRevenue.cust_name || bottomRevenue.witel_bill || 'N/A'} - Rp ${(parseFloat(bottomRevenue.total_revenue) || 0).toLocaleString('id-ID')}\n\n`;
    
    // Intent-specific insights
    if (intent.intent === 'trend') {
      insight += `📈 **Analisis Trend**: Data menunjukkan perkembangan revenue yang dapat dianalisis lebih lanjut.\n`;
    } else if (intent.intent === 'top') {
      insight += `🏆 **Top Performers**: Identifikasi pelanggan/witel dengan performa terbaik untuk strategi bisnis.\n`;
    } else if (intent.intent === 'comparison') {
      insight += `📊 **Perbandingan**: Analisis perbandingan menunjukkan distribusi revenue yang dapat dioptimalkan.\n`;
    }
  }
  
  // Entity-specific insights
  if (entities.regional) {
    insight += `🌍 **Regional ${entities.regional}**: Fokus pada regional ini menunjukkan potensi pengembangan.\n`;
  }
  
  if (entities.witel) {
    insight += `🏢 **Witel ${entities.witel}**: Performa revenue menunjukkan strategi yang efektif.\n`;
  }
  
  insight += `\n💡 **Rekomendasi**: Pertimbangkan untuk melakukan analisis mendalam untuk strategi bisnis yang lebih efektif.`;
  
  return insight;
}

export async function testDatabaseConnection() {
  try {
    console.log('Testing database connection with config:', {
      host: config.DB_HOST,
      user: config.DB_USER,
      database: config.DB_NAME,
      port: config.DB_PORT
    });
    
    // Test direct MySQL connection first
    const connection = getPool();
    const [rows] = await connection.execute('SELECT 1 as test');
    
    return {
      success: true,
      message: 'Database connection successful',
      testResult: rows[0],
      config: {
        host: config.DB_HOST,
        user: config.DB_USER,
        database: config.DB_NAME,
        port: config.DB_PORT
      }
    };
  } catch (error) {
    console.error('Database connection test error:', error);
    return {
      success: false,
      error: error.message,
      config: {
        host: config.DB_HOST,
        user: config.DB_USER,
        database: config.DB_NAME,
        port: config.DB_PORT
      }
    };
  }
}