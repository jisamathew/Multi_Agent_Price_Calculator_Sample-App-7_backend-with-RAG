# 🤖 Multi-Agent Price Calculator with RAG

[![Node.js](https://img.shields.io/badge/Node.js-18.x-339933?style=for-the-badge&logo=node.js)](https://nodejs.org/)
[![LangGraph.js](https://img.shields.io/badge/LangGraph-JS-orange?style=for-the-badge)](https://langchain.com/)
[![Hugging Face](https://img.shields.io/badge/Hugging%20Face-Embeddings-yellow?style=for-the-badge&logo=huggingface)](https://huggingface.co/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?style=for-the-badge&logo=mongodb)](https://www.mongodb.com/atlas/database)

This repository contains the advanced backend for the Multi-Agent Price Calculator. It enhances the original application by integrating a **Retrieval-Augmented Generation (RAG)** pipeline to intelligently handle ambiguous user input, such as colloquial currency names (e.g., "bucks", "quid", "rupees").

This version uses a self-hosted **Hugging Face** model for embeddings to avoid API rate limits and ensure a cost-free, robust retrieval mechanism.

---

## ✨ Core Features

-   **Multi-Agent Workflow:** A sophisticated chain of AI agents built with LangGraph.js that collaborate to parse input, resolve currencies, convert prices, and calculate taxes.
-   **Intelligent Entity Resolution (RAG):**
    -   When a user enters a non-standard currency name like "bucks," a dedicated agent queries a vector database.
    -   This retrieves the correct ISO code (e.g., "USD"), "augmenting" the data for the downstream agents.
-   **Cost-Effective & Reliable Embeddings:** Utilizes the `@xenova/transformers` library to run the `all-MiniLM-L6-v2` model from Hugging Face directly in Node.js, eliminating external API calls for embeddings.
-   **Scalable Knowledge Base:** The RAG knowledge is stored and indexed in **MongoDB Atlas Vector Search**, allowing the system's knowledge to grow without code changes.
-   **High-Level Reasoning:** Continues to use the powerful Google Gemini model for the initial, complex task of parsing the user's natural language query.

## 🏛️ RAG-Enhanced Architecture

The workflow is extended with a new `currency_resolver` agent that activates when needed.

User Input ("100 bucks to rupees")
|
v
[ Agent 1: Parser (Gemini) ]
Extracts: { sourceCurrency: "bucks", destinationCurrency: "rupees" }
|
v
[ Agent 2: Currency Resolver (RAG) ]
Sees "bucks" -> Searches MongoDB Atlas with a Hugging Face vector.
Retrieves -> { iso_code: "USD" }.
Sees "rupees" -> Searches and retrieves -> { iso_code: "INR" }.
Updates state to: { sourceCurrency: "USD", destinationCurrency: "INR" }
|
v
[ Agent 3: Converter ]
Receives clean, standardized data and proceeds with the API call.
|
v
... [ Calculator ] -> [ Presenter ] -> Final Output

## 🛠️ Technology Stack

-   **Runtime:** Node.js
-   **Agent Framework:** LangGraph.js
-   **Reasoning LLM:** Google Gemini
-   **Embedding Model:** Hugging Face `Xenova/all-MiniLM-L6-v2` (via `@xenova/transformers`)
-   **Vector Database:** MongoDB Atlas Vector Search
-   **Web Server:** Express.js
-   **External APIs:** ExchangeRate-API

---

## 💻 Local Development & Setup

### A. Setup the Knowledge Base

1.  **Create a Vector Search Index in MongoDB Atlas:**
    -   Create an index named `vector_index_currencies` on the `price_calculator.currency_knowledge` collection.
    -   Use the following JSON definition, which is specific to the 384-dimension Hugging Face model:
        ```json
       {
          "mappings": {
            "dynamic": false,
            "fields": {
              "embedding": {
                "dimensions": 384,
                "similarity": "cosine",
                "type": "knnVector"
              }
            }
          }
        }

        ```
2.  **Populate the Database:**
    -   Update the `currency_knowledge.json` file with your desired colloquial terms.
    -   Run the one-time ingestion script to vectorize the data and upload it to MongoDB:
        ```bash
        node ingest.js
        ```

### B. Run the Application

1.  **Clone the repository and install dependencies:**
    ```bash
    npm install
    ```
2.  **Create a `.env` file** and populate it with your credentials:
    ```
    GOOGLE_API_KEY=...
    EXCHANGERATE_API_KEY=...
    MONGODB_URI=...
    ```
3.  **Start the server:**
    ```bash
    node index.js
    ```
    The server will run at `http://localhost:3000`. The first time it runs, it will download the Hugging Face model files.

## 🧪 API Usage

Test the RAG functionality by sending a `POST` request to the `/calculate` endpoint with a colloquial term.

-   **URL:** `http://localhost:3000/calculate`
-   **Method:** `POST`
-   **Body (JSON):**
    ```json
    {
      "userInput": "What is the price of a product that costs 100 bucks in rupees with a 50% tax?",
      "threadId": "rag-test-session"
    }
    ```
-   **Success Response:**
    ```json
    {
      "result": "The price of a product costing 100 USD in INR with a 50% tax is approximately 12510.50 INR..."
    }
    ```