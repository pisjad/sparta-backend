# Agentic AI Service - Endpoints Documentation

## Base URL
```
http://localhost:4000/api/agent
```

## Available Endpoints

### 1. Database Connection Test
**GET** `/test`

Test database connectivity and configuration.

**Response:**
```json
{
  "success": true,
  "message": "Database connection successful",
  "testResult": {
    "test": 1
  },
  "config": {
    "host": "10.62.160.37",
    "user": "admapp",
    "database": "spartadb",
    "port": "3306"
  }
}
```

### 2. Agentic Query
**POST** `/query`

Process natural language queries and return insights with SQL generation.

**Request Body:**
```json
{
  "prompt": "Top 10 revenue pelanggan di bekasi karawang"
}
```

**Response:**
```json
{
  "success": true,
  "output": "📊 **Analisis TOP**\n\n💰 **Total Revenue**: Rp 208,630,346,318\n📈 **Total Records**: 10\n🔍 **Data Points**: 10 kategori\n\n🏆 **Revenue Tertinggi**: PT. TELEKOMUNIKASI SELULAR (TELKOMSEL) - Rp 8,853,939,762\n📉 **Revenue Terendah**: CHUHATSU INDONESIA - Rp 581,418,000\n\n🏆 **Top Performers**: Identifikasi pelanggan/witel dengan performa terbaik untuk strategi bisnis.\n🏢 **Witel Telkom BEKASI KARAWANG**: Performa revenue menunjukkan strategi yang efektif.\n\n💡 **Rekomendasi**: Pertimbangkan untuk melakukan analisis mendalam untuk strategi bisnis yang lebih efektif.",
  "sqlQuery": "SELECT \n    fr.cust_name AS customer, \n    SUM(fr.revenue) AS total_revenue\nFROM \n    fact_revenue fr\nWHERE \n    UPPER(fr.witel_bill) LIKE '%TELKOM BEKASI KARAWANG%'\nGROUP BY \n    fr.cust_name\nORDER BY \n    total_revenue DESC\nLIMIT 10;",
  "data": [
    {
      "customer": null,
      "total_revenue": "208630346318.00"
    },
    {
      "customer": "PT. TELEKOMUNIKASI SELULAR (TELKOMSEL)",
      "total_revenue": "8853939762.00"
    }
  ],
  "analysis": {
    "intent": {
      "intent": "top",
      "description": "Top ranking queries",
      "confidence": 0.8
    },
    "entities": {
      "witel": "Telkom BEKASI KARAWANG"
    },
    "relevantTables": ["mart_revenue_resume", "fact_revenue"],
    "schemaTables": 3
  },
  "intermediateSteps": [
    {
      "type": "schema_analysis",
      "tables": 3
    },
    {
      "type": "intent_extraction",
      "intent": "top"
    },
    {
      "type": "entity_extraction",
      "entities": ["witel"]
    },
    {
      "type": "table_mapping",
      "relevantTables": ["mart_revenue_resume", "fact_revenue"]
    },
    {
      "type": "sql_generation",
      "query": "SELECT..."
    },
    {
      "type": "data_retrieval",
      "rowCount": 10
    },
    {
      "type": "insight_generation",
      "insight": "📊 **Analisis TOP**..."
    }
  ]
}
```

## Supported Query Types

### 1. Top Queries
- **Keywords**: top, tertinggi, terbaik, ranking, urutan
- **Example**: "Top 10 revenue pelanggan di bekasi karawang"

### 2. Trend Queries
- **Keywords**: trend, tren, perkembangan, pertumbuhan, growth
- **Example**: "Trend revenue regional 2 Q1 2025"

### 3. Comparison Queries
- **Keywords**: perbandingan, banding, compare, seluruh, semua
- **Example**: "Perbandingan revenue seluruh witel"

### 4. Collection Queries
- **Keywords**: collection, pembayaran, payment, tagihan
- **Example**: "Collection data customer A"

### 5. Service Queries
- **Keywords**: layanan, service, produk, product
- **Example**: "Data layanan internet"

### 6. Achievement Queries
- **Keywords**: achievement, target, pencapaian, sasaran
- **Example**: "Achievement target operational"

## Supported Entities

### 1. Regional
- **Format**: REG-X (e.g., REG-2, REG-3)
- **Example**: "Revenue regional 2"

### 2. Witel
- **Supported**: Bekasi Karawang, Bandung, Banten, Bogor, Cirebon, Jakarta Barat, Jakarta Pusat, Jakarta Selatan, Jakarta Timur, Jakarta Utara, Karawang, Sukabumi, Tangerang, Tasikmalaya
- **Example**: "Revenue di bekasi karawang"

### 3. Quarter
- **Format**: Q1 2025, Q2 2025, etc.
- **Example**: "Trend revenue Q1 2025"

### 4. Customer
- **Format**: Customer names
- **Example**: "Data customer PT Telkom"

## Database Tables

The system supports 3 main tables:
1. **fact_revenue** - Detailed revenue data
2. **mart_revenue_resume** - Aggregated revenue data
3. **new_target_operasional** - Target and operational data

## LLM Integration

The system uses a dual LLM approach:
1. **Primary**: Telkom LLM API
2. **Fallback**: OpenAI GPT-4o-mini

## Error Handling

### Common Error Responses

**400 Bad Request:**
```json
{
  "error": "Prompt is required"
}
```

**500 Internal Server Error:**
```json
{
  "error": "Internal server error",
  "detail": "Error message details"
}
```

## Testing

To test the endpoints, run:
```bash
# Start the server
npm start

# Test endpoints
node test-endpoints.js
```

## Configuration

Environment variables required:
- `DB_HOST` - Database host
- `DB_USER` - Database user
- `DB_PASSWORD` - Database password
- `DB_NAME` - Database name
- `DB_PORT` - Database port
- `LLM_API_KEY` - Telkom LLM API key
- `OPENAI_API_KEY` - OpenAI API key (fallback)
- `AGENTIC_AI_PORT` - Service port (default: 4000) 