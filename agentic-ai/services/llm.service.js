const { BaseLLM } = require("langchain/llms/base");
const axios = require("axios");
const { LLM_API_KEY } = require("../config");

class TelkomLLM extends BaseLLM {
  constructor(fields) {
    super(fields);
    this.apiKey = fields.apiKey;
  }
  async _call(prompt, options) {
    const res = await axios.post(
      "https://telkom-ai-dag.api.apilogy.id/LLama3Summarize/0.0.4/telkomllm/summarize",
      {
        text_input: prompt,
        summary_detail: 0,
        additional_instruction: options?.instruction || ""
      },
      {
        headers: {
          "x-api-key": this.apiKey,
          "Content-Type": "application/json"
        }
      }
    );
    return res.data.summary || res.data;
  }
  _llmType() {
    return "telkom-llama3";
  }
}

const llm = new TelkomLLM({ apiKey: LLM_API_KEY });

module.exports = { TelkomLLM, llm }; 