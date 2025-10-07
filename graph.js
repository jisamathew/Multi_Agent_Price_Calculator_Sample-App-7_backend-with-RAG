// graph.js (Correct and Verified)

import { StateGraph } from "@langchain/langgraph";
import { agentState } from "./graphState.js";
import {
  parseUserInput,
  resolveCurrencies,
  convertCurrency,
  calculateTax,
  presentResult,
} from "./agents.js";

// 1. Initialize the state graph
const workflow = new StateGraph({
  channels: agentState,
});

// 2. Add all the nodes to the graph
// This is the critical section. Ensure all agent functions are added.
workflow.addNode("parser", parseUserInput);
workflow.addNode("currency_resolver", resolveCurrencies);
workflow.addNode("converter", convertCurrency);
workflow.addNode("calculator", calculateTax);
workflow.addNode("presenter", presentResult);

// 3. Define the connections (edges) between the nodes
// Set the entry point of the graph
workflow.setEntryPoint("parser");

// Create a sequential path from one node to the next
workflow.addEdge("parser", "currency_resolver");
workflow.addEdge("currency_resolver", "converter");
workflow.addEdge("converter", "calculator");
workflow.addEdge("calculator", "presenter");

// Define the final node
workflow.addEdge("presenter", "__end__");


// 4. Compile the graph into a runnable app
export const app = workflow.compile();