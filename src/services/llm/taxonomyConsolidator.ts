import ky from 'ky';
import { OpenAI, AzureOpenAI } from 'openai';
import { GoogleGenAI } from '@google/genai';
import { LlmConfig } from './types';
import { extractAndRepairJson } from './jsonUtils';
import { z } from 'zod';

export interface ConsolidationMapping {
  [oldLabel: string]: string;
}

export class TaxonomyConsolidator {
  /**
   * Hierarchical consolidation: iteratively reduces unique categories
   * across multiple rounds until the count is within maxCategories.
   *
   * Round 0: raw labels → batched consolidation → intermediate categories
   * Round 1+: intermediate categories → further consolidation → fewer categories
   * Each round, the transitive mapping (original label → current category) is updated.
   */
  static async consolidateLabels(
    labels: string[],
    categoryName: string,
    maxCategories: number,
    provider: 'openai' | 'gemini' | 'ollama' | 'azure' | 'custom',
    config: LlmConfig,
    progressCb?: (current: number, total: number, message: string) => void
  ): Promise<ConsolidationMapping> {
    if (labels.length === 0) return {};

    if (provider !== 'ollama' && !config.apiKey) {
      throw new Error(`API key is not configured (provider: ${provider})`);
    }

    const BATCH_SIZE = 40;
    const MAX_ROUNDS = 5;

    // Transitive mapping: original label → current category
    const transitiveMap: Record<string, string> = {};
    for (const label of labels) {
      transitiveMap[label] = label;
    }

    for (let round = 0; round < MAX_ROUNDS; round++) {
      // Collect current unique categories
      const uniqueCategories = [...new Set(Object.values(transitiveMap))];

      // Done if already within limit
      if (uniqueCategories.length <= maxCategories) break;

      console.log(
        `[Consolidation "${categoryName}"] Round ${round + 1}: ` +
        `${uniqueCategories.length} categories → target ≤${maxCategories}`
      );

      // Run one round of batch consolidation
      const roundMapping = await this.runConsolidationRound(
        uniqueCategories, categoryName, maxCategories,
        provider, config, BATCH_SIZE, round, progressCb
      );

      // Check convergence: if no reduction, stop
      const newUniqueCount = new Set(Object.values(roundMapping)).size;
      if (newUniqueCount >= uniqueCategories.length) {
        console.log(
          `[Consolidation "${categoryName}"] Round ${round + 1}: ` +
          `No further reduction (${newUniqueCount}). Stopping.`
        );
        break;
      }

      console.log(
        `[Consolidation "${categoryName}"] Round ${round + 1}: ` +
        `Reduced to ${newUniqueCount} categories.`
      );

      // Update transitive mapping: original → previous → new
      for (const originalLabel of labels) {
        const currentCategory = transitiveMap[originalLabel];
        transitiveMap[originalLabel] = roundMapping[currentCategory] || currentCategory;
      }
    }

    // Build final result, ensuring every original label is mapped
    const finalMapping: ConsolidationMapping = {};
    for (const label of labels) {
      finalMapping[label] = transitiveMap[label] || label;
    }
    return finalMapping;
  }

  /**
   * Execute one consolidation round: process categories in batches,
   * carrying forward known standardized names for cross-batch consistency.
   */
  private static async runConsolidationRound(
    categories: string[],
    categoryName: string,
    maxCategories: number,
    provider: 'openai' | 'gemini' | 'ollama' | 'azure' | 'custom',
    config: LlmConfig,
    batchSize: number,
    round: number,
    progressCb?: (current: number, total: number, message: string) => void
  ): Promise<Record<string, string>> {
    const roundMapping: Record<string, string> = {};
    const knownStandardized = new Set<string>();

    const totalBatches = Math.ceil(categories.length / batchSize);

    for (let i = 0; i < categories.length; i += batchSize) {
      const currentBatch = Math.floor(i / batchSize) + 1;
      if (progressCb) {
        progressCb(
          currentBatch,
          totalBatches,
          `[Round ${round + 1}] Consolidating ${categoryName}... (Batch ${currentBatch}/${totalBatches}, Remaining labels: ${categories.length})`
        );
      }

      const batch = categories.slice(i, i + batchSize);

      const contextLine = round === 0
        ? `I will provide you with a list of ${batch.length} raw keywords extracted from academic papers for the category: "${categoryName}".`
        : `I will provide you with a list of ${batch.length} partially consolidated categories for: "${categoryName}". These were produced by a previous consolidation pass and may still contain synonyms or near-duplicates that should be merged.`;

      const prompt = `You are an expert academic taxonomist.
${contextLine}
Your task is to consolidate, merge, and rephrase these into a standardized taxonomy of NO MORE THAN ${maxCategories} distinct categories.

Instructions:
1. Merge synonymous labels (e.g., "NLP" and "Natural Language Processing").
2. Standardize formatting (e.g., Use Title Case, fix typos).
3. Keep the most descriptive or common variant.
4. IMPORTANT: Try to reuse the "Existing Standardized Categories" listed below if they fit. Only create new categories if necessary.
5. If a label is already standard, map it to itself.

Existing Standardized Categories (try to reuse these):
${knownStandardized.size > 0 ? JSON.stringify(Array.from(knownStandardized)) : 'None yet (you are creating the initial categories)'}

Output ONLY a valid JSON object mapping original labels to standardized labels. Do not include any markdown formatting, code blocks, or conversational text.

Original Keywords:
${JSON.stringify(batch)}

Output JSON format example:
{
  "Original Label 1": "Standardized Label",
  "Original Label 2": "Standardized Label"
}`;

      const content = await this.callLlm(prompt, provider, config);

      try {
        const schema = z.record(z.string());
        const parsed = extractAndRepairJson(content, schema);
        
        for (const label of batch) {
          const standardized = parsed[label] || label;
          roundMapping[label] = standardized;
          knownStandardized.add(standardized);
        }
      } catch (err: unknown) {
        console.error(`[Consolidation] Error parsing/repairing JSON for batch. Falling back to original labels. Error:`, err);
        // Graceful fallback: map labels to themselves
        for (const label of batch) {
          roundMapping[label] = label;
        }
      }
    }

    return roundMapping;
  }

  /**
   * Call the configured LLM provider and return cleaned JSON content.
   */
  private static async callLlm(
    prompt: string,
    provider: 'openai' | 'gemini' | 'ollama' | 'azure' | 'custom',
    config: LlmConfig
  ): Promise<string> {
    let content = '';

    if (provider === 'openai' || provider === 'azure' || provider === 'custom') {
      if (provider !== 'custom' && !config.apiKey) {
        throw new Error(`${provider === 'azure' ? 'Azure OpenAI' : 'OpenAI'} API key is missing`);
      }

      let client: OpenAI | AzureOpenAI;

      if (provider === 'azure') {
        if (!config.azureEndpoint) throw new Error("Azure OpenAI endpoint is missing");
        if (!config.azureDeployment) throw new Error("Azure OpenAI deployment name is missing");
        client = new AzureOpenAI({
          endpoint: config.azureEndpoint,
          apiKey: config.apiKey,
          apiVersion: config.azureApiVersion || '2025-04-01-preview',
          deployment: config.azureDeployment,
          dangerouslyAllowBrowser: true,
        });
      } else if (provider === 'custom') {
        client = new OpenAI({
          apiKey: config.apiKey || 'dummy-key',
          baseURL: config.endpoint || 'http://localhost:1234/v1',
          dangerouslyAllowBrowser: true,
        });
      } else {
        client = new OpenAI({
          apiKey: config.apiKey,
          dangerouslyAllowBrowser: true,
        });
      }

      const response = await client.chat.completions.create({
        model: config.modelName || 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: "json_object" }
      });
      content = response.choices[0]?.message?.content || '';
    }
    else if (provider === 'gemini') {
      const model = config.modelName || 'gemini-2.5-flash';
      const ai = new GoogleGenAI({ apiKey: config.apiKey! });

      const response = await ai.models.generateContent({
        model: model,
        contents: prompt,
        config: { responseMimeType: "application/json" }
      });
      content = response.text || '';
    }
    else if (provider === 'ollama') {
      const endpoint = config.endpoint || 'http://localhost:11434/api/generate';
      const model = config.modelName || 'qwen2.5:7b';
      
      let numCtx = 8192;
      if (model.includes('0.8b') || model.includes('1.5b')) {
        numCtx = 32768;
      } else if (model.includes('4b') || model.includes('3b')) {
        numCtx = 16384;
      } else if (model.includes('7b') || model.includes('9b')) {
        numCtx = 8192; // Use slightly larger context for 7B/9B during consolidation due to batch size
      }

      const response = await ky.post(endpoint, {
        json: {
          model: model,
          prompt: prompt,
          stream: true, // Prevent browser 5-minute idle timeout
          options: { 
            num_ctx: numCtx,
            num_gpu: -1
          }
        },
        timeout: false,
      });

      const reader = response.body?.getReader();
      if (!reader) throw new Error("Failed to read response body");
      
      const decoder = new TextDecoder();
      let buffer = '';
      
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // Keep the last incomplete line in the buffer
        
        for (const line of lines) {
          if (!line.trim()) continue;
          let parsed: { response?: string; thinking?: string; done_reason?: string };
          try {
            parsed = JSON.parse(line);
          } catch {
            // Ignore parse errors for malformed lines
            continue;
          }
          if (parsed) {
            content += (parsed.response || parsed.thinking || '');
            if (parsed.done_reason === 'length') {
              throw new Error(`Ollama: Context length limit reached (done_reason=length). Batch size or num_ctx adjustment is required.`);
            }
          }
        }
      }
    }

    if (!content || content.trim() === '') {
      throw new Error('LLM returned empty response during consolidation');
    }

    return content;
  }
}
