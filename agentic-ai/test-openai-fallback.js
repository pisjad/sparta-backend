import { agenticQuery } from './services/langchain.service.js';

// Test dengan query yang lebih sederhana
const testQueries = [
  {
    name: "Simple Revenue Test",
    query: "Top 5 revenue di bekasi karawang",
    expectedIntent: "top"
  },
  {
    name: "Regional Test", 
    query: "Revenue regional 2",
    expectedIntent: "general"
  }
];

console.log('🚀 Testing OpenAI Fallback System\n');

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
      console.log(`   Insight Preview: ${result.output?.substring(0, 200)}...`);
      
    } catch (error) {
      console.log(`   ❌ Error: ${error.message}`);
    }
    
    // Add delay between tests
    if (i < testQueries.length - 1) {
      console.log('   Waiting 3 seconds before next test...');
      await new Promise(resolve => setTimeout(resolve, 3000));
    }
  }
  
  console.log('\n🎉 All tests completed!');
}

// Run the tests
runTests().catch(console.error); 