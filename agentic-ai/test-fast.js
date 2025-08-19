import { agenticQuery } from './services/langchain.service.js';

console.log('⚡ Fast Test with Simplified Schema\n');

const testQueries = [
  "Top 5 revenue di bekasi karawang",
  "Revenue regional 2",
  "Trend revenue Q1 2025"
];

async function runFastTests() {
  for (let i = 0; i < testQueries.length; i++) {
    const query = testQueries[i];
    console.log(`\n${i + 1}. Testing: "${query}"`);
    
    try {
      const startTime = Date.now();
      const result = await agenticQuery(query);
      const endTime = Date.now();
      
      console.log(`   ✅ Success (${endTime - startTime}ms)`);
      console.log(`   Intent: ${result.analysis?.intent?.intent}`);
      console.log(`   Entities: ${Object.keys(result.analysis?.entities || {}).length}`);
      console.log(`   Data Rows: ${result.data?.length || 0}`);
      console.log(`   SQL Generated: ${result.sqlQuery ? 'Yes' : 'No'}`);
      console.log(`   Output Length: ${result.output?.length || 0} characters`);
      
      if (result.output) {
        console.log(`   Output Preview: ${result.output.substring(0, 200)}...`);
      }
      
    } catch (error) {
      console.log(`   ❌ Error: ${error.message}`);
    }
    
    // Short delay between tests
    if (i < testQueries.length - 1) {
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
  
  console.log('\n🎉 All fast tests completed!');
}

// Run the tests
runFastTests().catch(console.error); 