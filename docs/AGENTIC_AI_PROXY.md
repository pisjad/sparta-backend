# Agentic AI Proxy Endpoints

Endpoint ini berfungsi sebagai proxy untuk service agentic AI yang berjalan di port 4000.

## Base URL
```
/api/agentic-ai
```

## Endpoints

### 1. Streaming Query
**GET** `/api/agentic-ai/stream-query`

Mengirim query ke agentic AI dengan response streaming (Server-Sent Events).

**Query Parameters:**
- `prompt` (required): Pertanyaan atau prompt untuk AI

**Headers:**
- `Content-Type: text/event-stream`
- `Cache-Control: no-cache`
- `Connection: keep-alive`

**Example:**
```javascript
// Frontend usage
const eventSource = new EventSource('/api/agentic-ai/stream-query?prompt=Bagaimana performa penjualan bulan ini?');

eventSource.onmessage = function(event) {
  const data = JSON.parse(event.data);
  console.log('AI Response:', data);
  
  if (data.type === 'done') {
    eventSource.close();
  }
};
```

### 2. Regular Query
**POST** `/api/agentic-ai/query`

Mengirim query ke agentic AI dengan response biasa (non-streaming).

**Request Body:**
```json
{
  "prompt": "Bagaimana performa penjualan bulan ini?"
}
```

**Response:**
```json
{
  "result": "Berdasarkan data yang tersedia...",
  "metadata": {
    "processingTime": 2.5,
    "tokensUsed": 150
  }
}
```

### 3. Health Check
**GET** `/api/agentic-ai/health`

Memeriksa status koneksi ke agentic AI service.

**Response:**
```json
{
  "status": "success",
  "message": "Agentic AI service is healthy",
  "agenticAiStatus": {
    "status": "success",
    "message": "Agentic AI service is running",
    "timestamp": "2024-01-15T10:30:00.000Z",
    "environment": "development"
  }
}
```

## Environment Variables

Tambahkan variabel berikut ke file `.env`:

```env
# URL untuk agentic AI service
AGENTIC_AI_BASE_URL=http://localhost:4000
```

## Error Handling

Jika agentic AI service tidak tersedia, endpoint akan mengembalikan error:

```json
{
  "status": "error",
  "message": "Agentic AI service is not available",
  "error": "connect ECONNREFUSED 127.0.0.1:4000"
}
```

## Authentication

Semua endpoint menggunakan `optionalAuth` middleware, yang berarti:
- Jika token JWT tersedia, akan divalidasi
- Jika tidak ada token, request tetap diproses (untuk testing)

## Rate Limiting

Semua endpoint menggunakan rate limiting yang sama dengan endpoint lainnya di aplikasi.

## Usage Examples

### Frontend Integration

```javascript
// Streaming query
async function askAIStreaming(prompt) {
  const eventSource = new EventSource(`/api/agentic-ai/stream-query?prompt=${encodeURIComponent(prompt)}`);
  
  return new Promise((resolve, reject) => {
    let result = '';
    
    eventSource.onmessage = function(event) {
      const data = JSON.parse(event.data);
      
      if (data.type === 'done') {
        eventSource.close();
        resolve(data.result);
      } else {
        // Handle streaming data
        result += data.content || '';
      }
    };
    
    eventSource.onerror = function(error) {
      eventSource.close();
      reject(error);
    };
  });
}

// Regular query
async function askAI(prompt) {
  const response = await fetch('/api/agentic-ai/query', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ prompt })
  });
  
  return response.json();
}
```

### Testing with curl

```bash
# Health check
curl http://localhost:3000/api/agentic-ai/health

# Regular query
curl -X POST http://localhost:3000/api/agentic-ai/query \
  -H "Content-Type: application/json" \
  -d '{"prompt": "Bagaimana performa penjualan bulan ini?"}'

# Streaming query
curl "http://localhost:3000/api/agentic-ai/stream-query?prompt=Bagaimana%20performa%20penjualan%20bulan%20ini?"
``` 