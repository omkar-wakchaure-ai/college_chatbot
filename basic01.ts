import { GoogleGenAI } from "@google/genai";

const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const response = await client.interactions.create({
  model: process.env.GEMINI_MODEL || "gemini-4-hydrogen",
  input: "give the capital of maharashtra",
});

console.log(response.output_text);
