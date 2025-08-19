import axios from 'axios';

const BASE_URL = 'http://localhost:4000/api/agent';

// Test cases
const testCases = [
  {
    name: "Database Connection Test",
    method: 'GET',
    endpoint: '/test',
    data: null
  },
  {
    name: "Simple Query Test",
    method: 'POST',
    endpoint: '/query',
    data: {
      prompt: "Top 5 revenue di bekasi karawang"
    }
  },
  {
    name: "Regional Query Test",
    method: 'POST',
    endpoint: '/query',
    data: {
      prompt: "Revenue regional 2"
    }
  },
  {
    name: "Trend Query Test",
    method: 'POST',
    endpoint: '/query',
    data: {
      prompt: "Trend revenue Q1 2025"
    }
  }
];

console.log('🧪 Testing Agentic AI Endpoints\n');

async function testEndpoint(testCase) {
  try {
    console.log(`\n${testCase.name}`);
    console.log(`   ${testCase.method} ${testCase.endpoint}`);
    
    const startTime = Date.now();
    
    let response;
    if (testCase.method === 'GET') {
      response = await axios.get(`${BASE_URL}${testCase.endpoint}`);
    } else {
      response = await axios.post(`${BASE_URL}${testCase.endpoint}`, testCase.data);
    }
    
    const endTime = Date.now();
    const duration = endTime - startTime;
    
    console.log(`   ✅ Success (${duration}ms)`);
    console.log(`   Status: ${response.status}`);
    
    if (response.data) {
      if (response.data.success !== undefined) {
        console.log(`   Success: ${response.data.success}`);
      }
      
      if (response.data.output) {
        console.log(`   Output Length: ${response.data.output.length} characters`);
        console.log(`   Output Preview: ${response.data.output.substring(0, 150)}...`);
      }
      
      if (response.data.data) {
        console.log(`   Data Rows: ${response.data.data.length}`);
        if (response.data.data.length > 0) {
          console.log(`   Sample Data: ${JSON.stringify(response.data.data[0], null, 2)}`);
        }
      }
      
      if (response.data.sqlQuery) {
        console.log(`   SQL Generated: Yes`);
        console.log(`   SQL Preview: ${response.data.sqlQuery.substring(0, 100)}...`);
      }
    }
    
  } catch (error) {
    console.log(`   ❌ Error: ${error.message}`);
    if (error.response) {
      console.log(`   Status: ${error.response.status}`);
      console.log(`   Data: ${JSON.stringify(error.response.data, null, 2)}`);
    }
  }
}

async function runAllTests() {
  console.log(`Testing against: ${BASE_URL}`);
  console.log('Make sure the server is running on port 4000\n');
  
  for (let i = 0; i < testCases.length; i++) {
    await testEndpoint(testCases[i]);
    
    // Add delay between tests
    if (i < testCases.length - 1) {
      console.log('   Waiting 2 seconds before next test...');
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
  
  console.log('\n🎉 All endpoint tests completed!');
}

// Run the tests
runAllTests().catch(console.error); 