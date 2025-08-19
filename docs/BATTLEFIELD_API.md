# Battlefield API Documentation

## Overview

The Battlefield API provides comprehensive geographic and customer analytics for territorial management. All endpoints require authentication and include rate limiting for security.

## Base URL

```
http://localhost:8000/api/battlefield
```

## Authentication

All endpoints require JWT authentication via Authorization header or httpOnly cookies.

```bash
Authorization: Bearer <your-jwt-token>
```

## Rate Limiting

- 100 requests per 15 minutes per IP address
- Includes burst protection for sustained high traffic

---

## Endpoints

### 1. Get Battlefield Filters

**GET** `/filters`

Returns hierarchical filter data for battlefield interface (TREG → WITEL → TELDA → STO).

#### Response

```json
{
  "status": "success",
  "data": [
    {
      "name": "Regional 1",
      "witels": [
        {
          "name": "BEKASI",
          "teldas": [
            {
              "name": "KARAWANG", 
              "stos": ["KRW", "KRG", "TLK"]
            }
          ]
        }
      ]
    }
  ],
  "timestamp": "2025-01-11T13:00:00.000Z"
}
```

#### Example

```bash
curl -H "Authorization: Bearer <token>" \
     http://localhost:8000/api/battlefield/filters
```

---

### 2. Get STO Polygon

**GET** `/sto-polygon/:stoCode`

Retrieves polygon data for a specific STO from external Telkom dashboard.

#### Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| stoCode | string | Yes | STO code to fetch polygon for |

#### Response

```json
{
  "status": "success", 
  "data": {
    "polygon": [...],
    "center": { "lat": -6.123, "lng": 106.456 },
    "bounds": {...}
  },
  "timestamp": "2025-01-11T13:00:00.000Z"
}
```

#### Example

```bash
curl -H "Authorization: Bearer <token>" \
     http://localhost:8000/api/battlefield/sto-polygon/KRW
```

---

### 3. Get ODP Resume

**GET** `/odp-resume`

Returns ODP (Optical Distribution Point) summary statistics based on geographic filters.

#### Query Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| treg | string | Yes | TREG filter (e.g., "Regional 1") |
| witel | string | No | WITEL filter (e.g., "BEKASI") |
| telda | string | No | TELDA filter (e.g., "KARAWANG") |

#### Response

```json
{
  "status": "success",
  "data": {
    "statusCounts": {
      "GREEN": 150,
      "YELLOW": 45,
      "RED": 12
    },
    "totalOdp": 207,
    "totalCapacity": 8280,
    "totalUsed": 6543,
    "occupancy": "79.02"
  },
  "timestamp": "2025-01-11T13:00:00.000Z"
}
```

#### Example

```bash
curl -H "Authorization: Bearer <token>" \
     "http://localhost:8000/api/battlefield/odp-resume?treg=Regional%201&witel=BEKASI"
```

---

### 4. Get Revenue Resume

**GET** `/revenue-resume`

Returns revenue summary data with caching support. Data is cached for performance.

#### Query Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| treg | string | Yes | TREG filter (e.g., "Regional 1") |
| witel | string | No | WITEL filter (e.g., "BEKASI") |
| telda | string | No | TELDA filter (e.g., "KARAWANG") |

#### Response

```json
{
  "status": "success",
  "data": {
    "months": ["Jan 2025", "Feb 2025", "Mar 2025"],
    "data": {
      "Jan 2025": 1500000000,
      "Feb 2025": 1650000000,
      "Mar 2025": 1800000000
    },
    "totalRevenue": 4950000000,
    "timestamp": "2025-01-11T13:00:00.000Z"
  },
  "timestamp": "2025-01-11T13:00:00.000Z"
}
```

#### Example

```bash
curl -H "Authorization: Bearer <token>" \
     "http://localhost:8000/api/battlefield/revenue-resume?treg=Regional%201"
```

---

### 5. Get STO/TELDA Options

**GET** `/sto-telda-options`

Returns dropdown options for hierarchical filtering.

#### Response

```json
{
  "status": "success",
  "data": {
    "regionals": ["Regional 1", "Regional 2", "Regional 3"],
    "witels": [
      {"witel": "BEKASI", "regional": "Regional 1"},
      {"witel": "BOGOR", "regional": "Regional 1"}
    ],
    "daerahs": [
      {
        "sto": "KRW",
        "telkom_daerah": "KARAWANG", 
        "witel": "BEKASI",
        "regional": "Regional 1"
      }
    ]
  },
  "timestamp": "2025-01-11T13:00:00.000Z"
}
```

#### Example

```bash
curl -H "Authorization: Bearer <token>" \
     http://localhost:8000/api/battlefield/sto-telda-options
```

---

### 6. Get Top Customers

**GET** `/top-customers`

Returns top customers data with caching and pagination. Requires at least one filter.

#### Query Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| regional | string | No* | Regional filter |
| witel | string | No* | WITEL filter |
| telkom_daerah | string | No* | Telkom Daerah filter |
| page | number | No | Page number (default: 1) |
| limit | number | No | Items per page (default: 10, max: 100) |

*At least one filter is required

#### Response

```json
{
  "status": "success",
  "data": {
    "top10": [
      {
        "standard_name": "PT CUSTOMER BESAR",
        "nip_nas": "12345678",
        "subsegmen_ho": "CORPORATE",
        "total_revenue": 50000000,
        "kategori": "high"
      }
    ],
    "list": [...],
    "total": 1543,
    "filterOptions": {
      "telkom_daerah": ["KARAWANG", "BEKASI"],
      "subsegmen_ho": ["CORPORATE", "SME", "CONSUMER"]
    }
  },
  "timestamp": "2025-01-11T13:00:00.000Z"
}
```

#### Example

```bash
curl -H "Authorization: Bearer <token>" \
     "http://localhost:8000/api/battlefield/top-customers?regional=REG-1&page=1&limit=20"
```

---

### 7. Get ODP Points

**GET** `/odp-points`

Returns detailed ODP point coordinates and status data.

#### Query Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| treg | string | Yes | TREG filter |
| witel | string | No | WITEL filter |
| telda | string | No | TELDA filter |

#### Response

```json
{
  "status": "success",
  "data": [
    {
      "lat": -6.123456,
      "lng": 106.789012,
      "status": "GREEN",
      "capacity": 48,
      "used": 32
    }
  ],
  "timestamp": "2025-01-11T13:00:00.000Z"
}
```

#### Example

```bash
curl -H "Authorization: Bearer <token>" \
     "http://localhost:8000/api/battlefield/odp-points?treg=Regional%201&witel=BEKASI"
```

---

## Error Responses

All endpoints return standardized error responses:

```json
{
  "status": "error",
  "message": "Error description",
  "error": "Detailed error information",
  "timestamp": "2025-01-11T13:00:00.000Z"
}
```

### Common Error Codes

- **400 Bad Request**: Missing required parameters or invalid input
- **401 Unauthorized**: Invalid or missing authentication token
- **403 Forbidden**: Insufficient permissions
- **429 Too Many Requests**: Rate limit exceeded
- **500 Internal Server Error**: Server error
- **502 Bad Gateway**: External service error (e.g., polygon API)

---

## Caching

- Revenue data is cached for improved performance
- Top customers data uses batch caching system
- Cache automatically expires and cleans up old entries
- Cache keys are based on filter combinations

## Security Features

- JWT authentication required for all endpoints
- Input sanitization to prevent XSS attacks
- Rate limiting per IP address
- SQL injection prevention through parameterized queries
- CORS protection and security headers

## Performance

- Database queries are optimized with proper indexing
- Connection pooling for database efficiency
- Caching for expensive operations
- Pagination for large datasets
- Timeout protection for external API calls 