import { agenticQuery } from './services/langchain.service.js';

console.log('⚡ Quick Test - Bypassing Schema Discovery\n');

// Mock schema for quick testing
const mockSchema = {
  'fact_revenue': {
    columns: [
      { COLUMN_NAME: 'periode_revenue', DATA_TYPE: 'varchar' },
      { COLUMN_NAME: 'witel_bill', DATA_TYPE: 'varchar' },
      { COLUMN_NAME: 'regional_bill', DATA_TYPE: 'varchar' },
      { COLUMN_NAME: 'cust_name', DATA_TYPE: 'varchar' },
      { COLUMN_NAME: 'revenue', DATA_TYPE: 'decimal' }
    ],
    sampleData: [],
    uniqueValues: {
      'witel_bill': ['Telkom BEKASI KARAWANG', 'Telkom BANDUNG'],
      'regional_bill': ['REG-2', 'REG-3']
    }
  },
  'mart_revenue_resume': {
    columns: [
      { COLUMN_NAME: 'periode_revenue', DATA_TYPE: 'varchar' },
      { COLUMN_NAME: 'witel_bill', DATA_TYPE: 'varchar' },
      { COLUMN_NAME: 'regional_bill', DATA_TYPE: 'varchar' },
      { COLUMN_NAME: 'total_revenue', DATA_TYPE: 'decimal' }
    ],
    sampleData: [],
    uniqueValues: {
      'witel_bill': ['Telkom BEKASI KARAWANG', 'Telkom BANDUNG'],
      'regional_bill': ['REG-2', 'REG-3']
    }
  }
};

// Test query
const testQuery = "Top 5 revenue di bekasi karawang";

console.log(`Testing query: "${testQuery}"`);
console.log('Starting...');

try {
  const startTime = Date.now();
  
  // Override the schema service temporarily
  const originalGetSchema = await import('./services/schema.service.js');
  originalGetSchema.getDatabaseSchema = async () => {
    console.log('Using mock schema for quick test');
    return mockSchema;
  };
  
  const result = await agenticQuery(testQuery);
  const endTime = Date.now();
  
  console.log(`✅ Success (${endTime - startTime}ms)`);
  console.log(`Intent: ${result.analysis?.intent?.intent}`);
  console.log(`Entities: ${Object.keys(result.analysis?.entities || {}).length}`);
  console.log(`Data Rows: ${result.data?.length || 0}`);
  console.log(`SQL Generated: ${result.sqlQuery ? 'Yes' : 'No'}`);
  console.log(`Output Length: ${result.output?.length || 0} characters`);
  
  if (result.output) {
    console.log(`\nOutput Preview:\n${result.output.substring(0, 300)}...`);
  }
  
} catch (error) {
  console.error('❌ Error:', error.message);
  console.error('Stack:', error.stack);
}

console.log('\n🎉 Quick test completed!'); 