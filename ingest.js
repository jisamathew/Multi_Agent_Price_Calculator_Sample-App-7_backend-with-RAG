// ingest.js (Updated for Hugging Face)
import "dotenv/config";
import { MongoClient } from "mongodb";
// 1. Import the Hugging Face Embeddings model
import { HuggingFaceTransformersEmbeddings } from "@langchain/community/embeddings/hf_transformers";

import { promises as fs } from 'fs';

// --- Configuration ---
const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = "price_calculator";
const COLLECTION_NAME = "currency_knowledge";

async function loadCurrencyKnowledge() {
  const fileContent = await fs.readFile('currency_knowledge.json', 'utf8');
  return JSON.parse(fileContent);
}

// ingest.js (Corrected)

async function main() {
  const client = new MongoClient(process.env.MONGODB_URI);
  
  try {
    await client.connect();
    console.log("Connected to MongoDB.");
    
    const db = client.db("price_calculator");
    const collection = db.collection("currency_knowledge");
    
    const currencyData = await loadCurrencyKnowledge();
    console.log(`Loaded ${currencyData.length} currency definitions.`);
    
    const embeddings = new HuggingFaceTransformersEmbeddings({
      modelName: "Xenova/all-MiniLM-L6-v2",
    });

    await collection.deleteMany({});
    console.log("Cleared existing documents in the collection.");

    const documentsToEmbed = [];
    const textsToEmbed = [];
    for (const currency of currencyData) {
      for (const name of currency.common_names) {
        // --- THIS IS THE ONLY LINE THAT CHANGED ---
        const textToEmbed = name; // We now embed the simple term itself.

        textsToEmbed.push(textToEmbed);
        documentsToEmbed.push({
          iso_code: currency.iso_code,
          common_name: name,
          text: textToEmbed, // The 'text' field now stores the simple term.
        });
      }
    }

    console.log(`Embedding ${textsToEmbed.length} simple terms in a single batch using Hugging Face...`);
    const vectors = await embeddings.embedDocuments(textsToEmbed);

    const documentsToInsert = documentsToEmbed.map((doc, index) => ({
      ...doc,
      embedding: vectors[index],
    }));
    
    await collection.insertMany(documentsToInsert);
    console.log(`Successfully ingested ${documentsToInsert.length} vectorized documents into MongoDB.`);
    
  } catch (err) {
    console.error("An error occurred during ingestion:", err);
  } finally {
    await client.close();
    console.log("MongoDB connection closed.");
  }
}

main();