// retriever.js (FINAL, MOST ROBUST VERSION)

import { MongoDBAtlasVectorSearch } from "@langchain/mongodb";
import { HuggingFaceTransformersEmbeddings } from "@langchain/community/embeddings/hf_transformers";
import { MongoClient } from "mongodb";
import "dotenv/config";

const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = "price_calculator";
const COLLECTION_NAME = "currency_knowledge";
const VECTOR_INDEX_NAME = "vector_index_currencies";

const client = new MongoClient(MONGODB_URI);

async function createMongoRetriever() {
  try {
    await client.connect(); // Explicitly connect to be sure
    console.log("MongoDB client connected for retriever setup.");
    
    const collection = client.db(DB_NAME).collection(COLLECTION_NAME);
    
    const embeddings = new HuggingFaceTransformersEmbeddings({
      modelName: "Xenova/all-MiniLM-L6-v2",
    });
    
    const vectorStore = new MongoDBAtlasVectorSearch(embeddings, {
      collection: collection,
      indexName: VECTOR_INDEX_NAME,
      textKey: "text",
      embeddingKey: "embedding",
    });
    
    console.log("Connected to MongoDB Atlas Vector Search for currency knowledge (using Hugging Face).");
    
    // Configure the retriever to fetch more results and ensure metadata is included
    return vectorStore.asRetriever({
      k: 5, // Ask for the top 5 results, increasing our chances of a match
      searchType: "similarity",
    });
    
  } catch (err) {
    console.error("Failed to create MongoDB retriever:", err);
    process.exit(1);
  }
}

export const currencyRetriever = await createMongoRetriever();

// Add a graceful shutdown hook for the MongoDB client
process.on('SIGINT', async () => {
    await client.close();
    console.log("MongoDB client disconnected.");
    process.exit(0);
});