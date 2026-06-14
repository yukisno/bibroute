/* eslint-disable @typescript-eslint/no-explicit-any */
import { pipeline, env } from '@xenova/transformers';

// Configure environment to serve models from CDN instead of local filesystem
env.allowLocalModels = false;

// We use a singleton pattern to only load the model once
let embeddingPipeline: any = null;
let initPromise: Promise<any> | null = null;

/**
 * Initializes the NLP model (downloading it if necessary).
 */
export async function initEmbeddingModel(
  onProgress?: (progress: any) => void
): Promise<any> {
  if (embeddingPipeline) return embeddingPipeline;
  if (initPromise) return initPromise;

  initPromise = pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
    progress_callback: onProgress,
  }).then(pipe => {
    embeddingPipeline = pipe;
    return pipe;
  });

  return initPromise;
}

/**
 * Computes an embedding vector for a single string.
 */
export async function getEmbedding(text: string): Promise<number[]> {
  const pipe = await initEmbeddingModel();
  
  // Create tensor. The output is typically [batch_size, sequence_length, embedding_dim]
  const output = await pipe(text, { pooling: 'mean', normalize: true });
  
  // Extract the flat array of the embedding vector
  return Array.from(output.data);
}

/**
 * Computes embeddings for a batch of strings.
 */
export async function getEmbeddingsBatch(texts: string[]): Promise<number[][]> {
  const pipe = await initEmbeddingModel();
  
  const results: number[][] = [];
  // For simplicity and avoiding massive memory spikes, process one by one
  for (const text of texts) {
    const output = await pipe(text, { pooling: 'mean', normalize: true });
    results.push(Array.from(output.data));
  }
  
  return results;
}
