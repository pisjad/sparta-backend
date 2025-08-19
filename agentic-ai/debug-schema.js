import { getDatabaseSchema } from './services/schema.service.js';

console.log('🔍 Debugging Database Schema Discovery\n');

async function debugSchema() {
  try {
    console.log('1. Starting schema discovery...');
    
    console.log('2. Calling getDatabaseSchema()...');
    const schema = await getDatabaseSchema();
    
    console.log('3. Schema discovery completed!');
    console.log('Schema keys:', Object.keys(schema || {}));
    
    if (schema) {
      for (const [tableName, tableInfo] of Object.entries(schema)) {
        console.log(`\nTable: ${tableName}`);
        console.log(`  Columns: ${tableInfo.columns.length}`);
        console.log(`  Sample Data: ${tableInfo.sampleData.length} rows`);
        console.log(`  Unique Values: ${Object.keys(tableInfo.uniqueValues).length} columns`);
      }
    }
    
  } catch (error) {
    console.error('❌ Error in schema discovery:', error);
    console.error('Error stack:', error.stack);
  }
}

// Run debug
debugSchema().then(() => {
  console.log('\n✅ Debug completed!');
}).catch(console.error); 