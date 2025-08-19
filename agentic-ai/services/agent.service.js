const langchainService = require('./langchain.service');

exports.processPrompt = async (prompt) => {
  const result = await langchainService.agenticQuery(prompt);
  // result.output: insight, result.intermediateSteps: [SQL, hasil query]
  return {
    insight: result.output,
    steps: result.intermediateSteps
  };
};

exports.testDatabaseConnection = async () => {
  const result = await langchainService.testDatabaseConnection();
  return result;
}; 