// agents.js

import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { HumanMessage } from "@langchain/core/messages";
import axios from "axios";
// import SalesTax from "sales-tax";
import { currencyRetriever } from "./retriever.js"; // Import our new retriever

const model = new ChatGoogleGenerativeAI({
  model: "gemini-2.5-pro",
  temperature: 0,
  apiKey: process.env.GOOGLE_API_KEY,
});


// Agent 1: Input Parser (UPDATED WITH FEW-SHOT PROMPTING)
export async function parseUserInput(state) {
  // This new prompt includes instructions and examples to guide the LLM.
  const anaylzePrompt = `You are an expert at extracting structured data from user queries.
Please extract the base price, source currency, destination currency, and tax percentage from the user prompt.

Follow these rules:
- The 'sourceCurrency' is the currency the price is originally in. It's usually associated directly with the number.
- The 'destinationCurrency' is the currency the user wants to convert TO or find the price IN.

Here are some examples:

User Prompt: "What is the price of a product that costs 250 USD in EUR with a 20% tax?"
Result: { "price": 250, "sourceCurrency": "USD", "destinationCurrency": "EUR", "tax": 20 }

User Prompt: "I need to know the price of 100 bucks in rupees with a 50% tax"
Result: { "price": 100, "sourceCurrency": "bucks", "destinationCurrency": "rupees", "tax": 50 }

User Prompt: "A product from Japan costs 15000 JPY, what is that in British pounds with 20% tax?"
Result: { "price": 15000, "sourceCurrency": "JPY", "destinationCurrency": "British pounds", "tax": 20 }

Now, extract the data from this user prompt:
User Prompt: "${state.userInput}"`;

  const extractionSchema = {
    type: "object",
    properties: {
      price: {
        type: "number",
        description: "The base price of the product.",
      },
      sourceCurrency: {
        type: "string",
        description: "The three-letter ISO currency code OR common name for the source currency.",
      },
      destinationCurrency: {
        type: "string",
        description: "The three-letter ISO currency code OR common name for the destination currency.",
      },
      tax: {
        type: "number",
        description: "The tax percentage to be applied.",
      },
    },
    required: ["price", "sourceCurrency", "destinationCurrency", "tax"],
  };

  const structuredOutput = model.withStructuredOutput(extractionSchema);
  const response = await structuredOutput.invoke(anaylzePrompt);
  return { parsedInput: response };
}
// Agent 2: Currency Conversion (UPDATED)
export async function convertCurrency(state) {
  const { price, sourceCurrency, destinationCurrency } = state.parsedInput;
  // Read the new API key from environment variables
  const apiKey = process.env.EXCHANGERATE_API_KEY;

  // Construct the new URL for ExchangeRate-API's pair conversion endpoint
  const url = `https://v6.exchangerate-api.com/v6/${apiKey}/pair/${sourceCurrency.toUpperCase()}/${destinationCurrency.toUpperCase()}`;

  try {
    const response = await axios.get(url);

    // Defensive check for a successful API response
    if (!response.data || response.data.result !== "success") {
      throw new Error("API call was not successful or returned invalid data.");
    }
    
    // Extract the conversion rate from the new response structure
    const rate = response.data.conversion_rate;
    
    if (!rate) {
      throw new Error(`Could not find a conversion rate for the pair ${sourceCurrency}-${destinationCurrency}`);
    }
    
    const convertedPrice = price * rate;
    return { convertedPrice };
  } catch (error) {
    console.error("Error converting currency:", error.message);
    return { convertedPrice: -1, result: "Sorry, I could not perform the currency conversion. Please check the currency codes." };
  }
}

// Agent 3: Tax Calculation
export async function calculateTax(state) {
  if (state.convertedPrice === -1) return {};
  const { tax } = state.parsedInput;
  const { convertedPrice } = state;
  const finalPrice = convertedPrice * (1 + tax / 100);
  return { finalPrice };
}

// Agent 4: Result Presenter
export async function presentResult(state) {
  if (state.result) return {};
  
  const { price, sourceCurrency, destinationCurrency, tax } = state.parsedInput;
  const { convertedPrice, finalPrice } = state;
  const result = `The price of a product costing ${price} ${sourceCurrency.toUpperCase()} in ${destinationCurrency.toUpperCase()} with a ${tax}% tax is approximately ${finalPrice.toFixed(2)} ${destinationCurrency.toUpperCase()}. The converted price before tax is ${convertedPrice.toFixed(2)} ${destinationCurrency.toUpperCase()}.`;
  return { result };
}



// Create a simple in-memory cache at the top level of the module.
// This object will persist as long as the server is running.
const currencyResolutionCache = new Map();

// NEW AGENT: Currency Resolver with RAG (FINAL Caching Version)
export async function resolveCurrencies(state) {
  let { sourceCurrency, destinationCurrency } = state.parsedInput;
  const isIsoCode = /^[A-Z]{3}$/;

  // --- Resolve Source Currency with Cache ---
  if (!isIsoCode.test(sourceCurrency.toUpperCase())) {
    // 1. Check the cache first
    if (currencyResolutionCache.has(sourceCurrency.toLowerCase())) {
      const cachedCode = currencyResolutionCache.get(sourceCurrency.toLowerCase());
      console.log(`Resolved "${sourceCurrency}" from cache -> "${cachedCode}"`);
      sourceCurrency = cachedCode;
    } else {
      // 2. If not in cache, perform the RAG lookup
      console.log(`Resolving non-ISO source currency via RAG: "${sourceCurrency}"`);
      try {
        const relevantDocs = await currencyRetriever.invoke(sourceCurrency);
        if (relevantDocs && relevantDocs.length > 0) {
          const resolvedCode = relevantDocs[0].metadata.iso_code;
          console.log(`Resolved "${sourceCurrency}" to "${resolvedCode}"`);
          // 3. Store the result in the cache for next time
          currencyResolutionCache.set(sourceCurrency.toLowerCase(), resolvedCode);
          sourceCurrency = resolvedCode;
        }
      } catch (e) {
        console.error("Error during source currency retrieval:", e.message); // Log only the message
      }
    }
  }

  // --- Resolve Destination Currency with Cache ---
  if (!isIsoCode.test(destinationCurrency.toUpperCase())) {
    if (currencyResolutionCache.has(destinationCurrency.toLowerCase())) {
      const cachedCode = currencyResolutionCache.get(destinationCurrency.toLowerCase());
      console.log(`Resolved "${destinationCurrency}" from cache -> "${cachedCode}"`);
      destinationCurrency = cachedCode;
    } else {
      console.log(`Resolving non-ISO destination currency via RAG: "${destinationCurrency}"`);
      try {
        const relevantDocs = await currencyRetriever.invoke(destinationCurrency);
        if (relevantDocs && relevantDocs.length > 0) {
          const resolvedCode = relevantDocs[0].metadata.iso_code;
          console.log(`Resolved "${destinationCurrency}" to "${resolvedCode}"`);
          currencyResolutionCache.set(destinationCurrency.toLowerCase(), resolvedCode);
          destinationCurrency = resolvedCode;
        }
      } catch (e) {
        console.error("Error during destination currency retrieval:", e.message);
      }
    }
  }

  const updatedParsedInput = {
    ...state.parsedInput,
    sourceCurrency: sourceCurrency,
    destinationCurrency: destinationCurrency,
  };

  return { parsedInput: updatedParsedInput };
}