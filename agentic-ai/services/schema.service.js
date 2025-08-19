import mysql from "mysql2/promise";
import config from '../config/index.js';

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

// Synonym mapping for user terms to database columns
const SYNONYM_MAPPING = {
  // User terms -> possible columns
  'pelanggan': ['cust_name', 'customer_name', 'nama', 'nama_customer'],
  'customer': ['cust_name', 'customer_name', 'nama', 'nama_customer'],
  'witel': ['witel_bill', 'witel_ho', 'witel_instalasi'],
  'regional': ['regional_bill', 'regional_ho', 'regional_instalasi'],
  'revenue': ['total_revenue', 'revenue', 'bill_mny'],
  'pendapatan': ['total_revenue', 'revenue', 'bill_mny'],
  'collection': ['collection_amount', 'amount_collected', 'amount'],
  'layanan': ['product_name', 'service_name', 'layanan_name'],
  'service': ['product_name', 'service_name', 'layanan_name'],
  'periode': ['periode_revenue', 'bill_prd', 'period'],
  'bulan': ['periode_revenue', 'bill_prd', 'period'],
  'segmen': ['segmen_bill', 'segmen_ho', 'segmen_customer'],
  'target': ['target_amount', 'target_revenue', 'target_value'],
  'achievement': ['achievement_amount', 'achievement_revenue', 'achievement_value'],
  'growth': ['growth_amount', 'growth_revenue', 'growth_value'],
  'trend': ['trend_amount', 'trend_revenue', 'trend_value']
};

// Intent mapping for different types of queries
const INTENT_MAPPING = {
  'top': {
    description: 'Top ranking queries',
    keywords: ['top', 'tertinggi', 'terbaik', 'ranking', 'urutan'],
    sql_pattern: 'ORDER BY {metric} DESC LIMIT {limit}'
  },
  'trend': {
    description: 'Trend analysis queries',
    keywords: ['trend', 'tren', 'perkembangan', 'pertumbuhan', 'growth'],
    sql_pattern: 'GROUP BY {time_period} ORDER BY {time_period}'
  },
  'collection': {
    description: 'Collection/payment queries',
    keywords: ['collection', 'pembayaran', 'payment', 'tagihan'],
    sql_pattern: 'WHERE {collection_condition}'
  },
  'layanan': {
    description: 'Service/product queries',
    keywords: ['layanan', 'service', 'produk', 'product'],
    sql_pattern: 'WHERE {service_condition}'
  },
  'achievement': {
    description: 'Achievement/target queries',
    keywords: ['achievement', 'target', 'pencapaian', 'sasaran'],
    sql_pattern: 'WHERE {achievement_condition}'
  },
  'comparison': {
    description: 'Comparison queries',
    keywords: ['perbandingan', 'banding', 'compare', 'seluruh', 'semua'],
    sql_pattern: 'GROUP BY {comparison_field}'
  }
};

// Simple cache for schema
let schemaCache = null;
let schemaCacheTime = 0;
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

// Simplified schema for faster performance
const SIMPLIFIED_SCHEMA = {
  'fact_revenue': {
    columns: [
      { COLUMN_NAME: 'id', DATA_TYPE: 'bigint' },
      { COLUMN_NAME: 'periode_revenue', DATA_TYPE: 'varchar' },
      { COLUMN_NAME: 'segmen_bill', DATA_TYPE: 'varchar' },
      { COLUMN_NAME: 'regional_bill', DATA_TYPE: 'varchar' },
      { COLUMN_NAME: 'witel_bill', DATA_TYPE: 'varchar' },
      { COLUMN_NAME: 'cust_name', DATA_TYPE: 'varchar' },
      { COLUMN_NAME: 'revenue', DATA_TYPE: 'decimal' },
      { COLUMN_NAME: 'bill_mny', DATA_TYPE: 'decimal' },
      { COLUMN_NAME: 'product_group', DATA_TYPE: 'varchar' },
      { COLUMN_NAME: 'product_name', DATA_TYPE: 'varchar' }
    ],
    sampleData: [],
    uniqueValues: {
      'witel_bill': ['Telkom BEKASI KARAWANG', 'Telkom BANDUNG', 'Telkom BANTEN'],
      'regional_bill': ['REG-2', 'REG-3'],
      'cust_name': ['PT. TELEKOMUNIKASI SELULAR', 'PT LONG RICH INDONESIA'],
      'periode_revenue': ['202401', '202402', '202403', '202404', '202405'],
      'segmen_bill': ['ERM RBS', 'ERM RBS']
    }
  },
  'mart_revenue_resume': {
    columns: [
      { COLUMN_NAME: 'id', DATA_TYPE: 'bigint' },
      { COLUMN_NAME: 'periode_revenue', DATA_TYPE: 'varchar' },
      { COLUMN_NAME: 'segmen_bill', DATA_TYPE: 'varchar' },
      { COLUMN_NAME: 'regional_bill', DATA_TYPE: 'varchar' },
      { COLUMN_NAME: 'witel_bill', DATA_TYPE: 'varchar' },
      { COLUMN_NAME: 'total_revenue', DATA_TYPE: 'decimal' },
      { COLUMN_NAME: 'record_count', DATA_TYPE: 'int' }
    ],
    sampleData: [],
    uniqueValues: {
      'witel_bill': ['Telkom BEKASI KARAWANG', 'Telkom BANDUNG', 'Telkom BANTEN'],
      'regional_bill': ['REG-2', 'REG-3'],
      'periode_revenue': ['202401', '202402', '202403', '202404', '202405'],
      'segmen_bill': ['ERM RBS']
    }
  },
  'new_target_operasional': {
    columns: [
      { COLUMN_NAME: 'id', DATA_TYPE: 'int' },
      { COLUMN_NAME: 'year', DATA_TYPE: 'int' },
      { COLUMN_NAME: 'type', DATA_TYPE: 'varchar' },
      { COLUMN_NAME: 'witel', DATA_TYPE: 'varchar' },
      { COLUMN_NAME: 'jan', DATA_TYPE: 'double' },
      { COLUMN_NAME: 'feb', DATA_TYPE: 'double' },
      { COLUMN_NAME: 'mar', DATA_TYPE: 'double' },
      { COLUMN_NAME: 'apr', DATA_TYPE: 'double' },
      { COLUMN_NAME: 'may', DATA_TYPE: 'double' },
      { COLUMN_NAME: 'jun', DATA_TYPE: 'double' },
      { COLUMN_NAME: 'jul', DATA_TYPE: 'double' },
      { COLUMN_NAME: 'aug', DATA_TYPE: 'double' },
      { COLUMN_NAME: 'sep', DATA_TYPE: 'double' },
      { COLUMN_NAME: 'oct', DATA_TYPE: 'double' },
      { COLUMN_NAME: 'nov', DATA_TYPE: 'double' },
      { COLUMN_NAME: 'des', DATA_TYPE: 'double' }
    ],
    sampleData: [],
    uniqueValues: {
      'witel': ['Telkom BEKASI KARAWANG', 'Telkom BANDUNG'],
      'year': [2024, 2025]
    }
  }
};

// Get database schema for the 3 specified tables (simplified version)
export async function getDatabaseSchema() {
  try {
    console.log('Using simplified schema for faster performance');
    return SIMPLIFIED_SCHEMA;
  } catch (error) {
    console.error('Error getting database schema:', error);
    return null;
  }
}

// Extract intent from user prompt
export function extractIntent(prompt) {
  const lowerPrompt = prompt.toLowerCase();
  
  for (const [intent, config] of Object.entries(INTENT_MAPPING)) {
    for (const keyword of config.keywords) {
      if (lowerPrompt.includes(keyword)) {
        return {
          intent: intent,
          description: config.description,
          confidence: 0.8
        };
      }
    }
  }
  
  return {
    intent: 'general',
    description: 'General query',
    confidence: 0.5
  };
}

// Extract entities from user prompt
export function extractEntities(prompt, schema) {
  const lowerPrompt = prompt.toLowerCase();
  const entities = {};
  
  // Extract regional
  const regionalMatch = lowerPrompt.match(/(?:reg|regional)[\s-]*(\d+)/i);
  if (regionalMatch) {
    entities.regional = `REG-${regionalMatch[1]}`;
  }
  
  // Extract witel
  const witelVariations = [
    'bekasi karawang', 'bandung', 'banten', 'priangan barat', 'priangan timur',
    'jakarta inner', 'jakarta centrum', 'jakarta outer'
  ];
  
  for (const variation of witelVariations) {
    if (lowerPrompt.includes(variation)) {
      entities.witel = `Telkom ${variation.toUpperCase()}`;
      break;
    }
  }
  
  // Extract periode (Q1, Q2, Q3, Q4 format)
  const qMatch = lowerPrompt.match(/q(\d)\s*(\d{4})/i);
  if (qMatch) {
    const quarter = parseInt(qMatch[1]);
    const year = qMatch[2];
    const startMonth = ((quarter - 1) * 3 + 1).toString().padStart(2, '0');
    const endMonth = (quarter * 3).toString().padStart(2, '0');
    entities.quarter = {
      quarter: quarter,
      year: year,
      startMonth: startMonth,
      endMonth: endMonth,
      startPeriod: `${year}${startMonth}`,
      endPeriod: `${year}${endMonth}`
    };
  }
  
  // Extract customer name (look for patterns like "pelanggan A", "customer B")
  const customerMatch = lowerPrompt.match(/(?:pelanggan|customer)\s+([a-zA-Z0-9\s]+?)(?:\s|$|,|dan|di)/i);
  if (customerMatch) {
    entities.customer = customerMatch[1].trim();
  }
  
  return entities;
}

// Find relevant table and columns based on intent and entities
export function findRelevantTableAndColumns(intent, entities, schema) {
  const relevantTables = [];
  switch (intent.intent) {
    case 'top':
    case 'trend':
    case 'summary':
    case 'comparison':
    case 'revenue':
      relevantTables.push('mart_revenue_resume');
      break;
    case 'collection':
      relevantTables.push('collection');
      break;
    case 'sales':
      relevantTables.push('sales');
      break;
    case 'achievement':
    case 'target':
      relevantTables.push('new_target_operasional');
      break;
    default:
      relevantTables.push('mart_revenue_resume');
  }
  // For each relevant table, find matching columns
  const tableColumnMapping = {};
  for (const table of relevantTables) {
    if (schema[table]) {
      tableColumnMapping[table] = schema[table].columns.map(col => col.COLUMN_NAME);
    }
  }
  return { relevantTables, tableColumnMapping };
}

// Build schema summary for LLM prompt
export function buildSchemaSummary(schema) {
  let summary = "DATABASE SCHEMA:\n";
  
  for (const [tableName, tableInfo] of Object.entries(schema)) {
    summary += `\nTable: ${tableName}\n`;
    summary += `Columns: ${tableInfo.columns.map(col => `${col.COLUMN_NAME} (${col.DATA_TYPE})`).join(', ')}\n`;
    
    // Add sample unique values
    if (Object.keys(tableInfo.uniqueValues).length > 0) {
      summary += "Sample values:\n";
      for (const [col, values] of Object.entries(tableInfo.uniqueValues)) {
        if (values.length > 0) {
          summary += `  ${col}: ${values.slice(0, 5).join(', ')}${values.length > 5 ? '...' : ''}\n`;
        }
      }
    }
  }
  
  return summary;
}

// Build synonym mapping for LLM prompt
export function buildSynonymMapping() {
  let mapping = "SYNONYM MAPPING:\n";
  
  for (const [userTerm, columns] of Object.entries(SYNONYM_MAPPING)) {
    mapping += `${userTerm} → ${columns.join(', ')}\n`;
  }
  
  return mapping;
} 