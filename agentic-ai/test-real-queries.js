import { agenticQuery } from './services/langchain.service.js';

// Test queries untuk berbagai skenario
const testQueries = [
  {
    name: "Top Revenue Test",
    query: "Top 10 revenue pelanggan di bekasi karawang",
    expectedIntent: "top"
  },
  {
    name: "Trend Analysis Test", 
    query: "Trend revenue regional 2 Q1 2025",
    expectedIntent: "trend"
  },
  {
    name: "Comparison Test",
    query: "Perbandingan revenue seluruh witel",
    expectedIntent: "comparison"
  },
  {
    name: "Regional Filter Test",
    query: "Revenue regional 3",
    expectedIntent: "general"
  },
  {
    name: "Customer Search Test",
    query: "Data customer A",
    expectedIntent: "general"
  }
];

console.log('🚀 Testing Real Queries with Database\n');

async function runTests() {
  for (let i = 0; i < testQueries.length; i++) {
    const testCase = testQueries[i];
    console.log(`\n${i + 1}. ${testCase.name}`);
    console.log(`   Query: "${testCase.query}"`);
    console.log(`   Expected Intent: ${testCase.expectedIntent}`);
    console.log('   Processing...');
    
    try {
      const startTime = Date.now();
      const result = await agenticQuery(testCase.query);
      const endTime = Date.now();
      const duration = endTime - startTime;
      
      console.log(`   ✅ Success (${duration}ms)`);
      console.log(`   Intent Detected: ${result.analysis?.intent?.intent || 'unknown'}`);
      console.log(`   Entities Found: ${Object.keys(result.analysis?.entities || {}).length}`);
      console.log(`   Tables Used: ${result.analysis?.relevantTables?.join(', ') || 'none'}`);
      console.log(`   Data Rows: ${result.data?.length || 0}`);
      console.log(`   SQL Generated: ${result.sqlQuery ? 'Yes' : 'No'}`);
      
      if (result.data && result.data.length > 0) {
        console.log(`   Sample Data: ${JSON.stringify(result.data[0], null, 2)}`);
      }
      
      console.log(`   Insight Length: ${result.output?.length || 0} characters`);
      
    } catch (error) {
      console.log(`   ❌ Error: ${error.message}`);
    }
    
    // Add delay between tests to avoid overwhelming the system
    if (i < testQueries.length - 1) {
      console.log('   Waiting 2 seconds before next test...');
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
  
  console.log('\n🎉 All tests completed!');
}

// Run the tests
runTests().catch(console.error); 