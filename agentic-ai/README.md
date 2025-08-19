# Agentic AI Service

Service backend terpisah untuk AI agentic (trend revenue, insight, dsb) berbasis prompt user.

## Fitur
- Endpoint REST menerima prompt natural language
- Query ke MariaDB (mart_revenue_resume, fact_revenue)
- Integrasi LLM eksternal (Telkom Llama3 via API)
- Output: table + insight/resume

## Struktur Folder
- app.js (entry point Express)
- routes/agent.routes.js
- controllers/agent.controller.js
- services/db.service.js
- services/llm.service.js
- services/agent.service.js
- utils/promptParser.js
- config/index.js
- package.json

## Cara Menjalankan
1. `npm install`
2. `node app.js`

## Contoh Request
POST /api/agent/query
```json
{
  "prompt": "Tampilkan trend revenue untuk telkom regional 2"
}
```

## Response
```json
{
  "table": [...],
  "summary": "..."
}
``` 