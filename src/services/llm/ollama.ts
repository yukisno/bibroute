import ky from 'ky';
import { LlmAdapter, LlmConfig, TaxonomyConfig } from './types';
import { Work, LlmAnalysisResult } from '../../models/Work';
import { extractAndRepairJson } from './jsonUtils';
import { z } from 'zod';

const AnalysisSchema = z.object({
  domain: z.string().optional().default('Unknown'),
  task: z.string().optional().default('Unknown'),
  method: z.string().optional().default('Unknown'),
  paperType: z.enum(['Survey', 'Original', 'Unknown']).optional().default('Unknown'),
  reasoning: z.string().optional().default('No reasoning provided.')
});

export class OllamaAdapter implements LlmAdapter {
  async analyzeWork(work: Work, taxonomy: TaxonomyConfig, config: LlmConfig): Promise<LlmAnalysisResult> {
    const endpoint = config.endpoint || 'http://localhost:11434/api/generate';
    const model = config.modelName || 'qwen2.5:7b';
    
    const knownDomains = taxonomy.dynamicTaxonomy?.domains?.length ? taxonomy.dynamicTaxonomy.domains.join(', ') : 'None yet';
    const knownTasks = taxonomy.dynamicTaxonomy?.tasks?.length ? taxonomy.dynamicTaxonomy.tasks.join(', ') : 'None yet';
    const knownMethods = taxonomy.dynamicTaxonomy?.methods?.length ? taxonomy.dynamicTaxonomy.methods.join(', ') : 'None yet';

    const prompt = `You are an expert academic researcher.
Analyze the following academic paper and classify it into three categories: Domain, Task, and Method.

IMPORTANT RULE: To maintain a standardized taxonomy, please try to select a label from the "Currently Known Labels" list below. If and ONLY IF none of the known labels accurately describe the paper, you may propose a NEW, concise label (Max 2-3 words). Do not create a new label if a synonymous known label exists.

Currently Known Labels:
- Known Domains: [${knownDomains}]
- Known Tasks: [${knownTasks}]
- Known Methods: [${knownMethods}]

Instructions for classification:
- Domain: ${taxonomy.domainPrompt || 'The broad field or application area (e.g., Medicine, Finance, Computer Vision). Max 2-3 words.'}
- Task: ${taxonomy.taskPrompt || 'The specific problem being solved or objective (e.g., Image Classification, Sentiment Analysis). Max 2-3 words.'}
- Method: ${taxonomy.methodPrompt || 'The primary technique, algorithm, or approach used (e.g., Transformer, SVM, Survey). Max 2-3 words.'}
- paperType: "Survey" if the paper is a review, survey, or overview of existing literature. "Original" if it introduces new research, models, or datasets.

Paper Title: ${work.title}
Keywords: ${work.keywords?.join(', ') || 'None'}
Abstract: ${work.abstract ? work.abstract.substring(0, 1000) : 'None'}

Output ONLY a valid JSON object in the following format. Do not include any markdown formatting, code blocks, or conversational text.
{
  "domain": "Label (from known list or new)",
  "task": "Label (from known list or new)",
  "method": "Label (from known list or new)",
  "paperType": "Survey or Original",
  "reasoning": "Brief 1-sentence reasoning for these choices."
}`;

    try {
      let numCtx = 4096;
      if (model.includes('0.8b') || model.includes('1.5b')) {
        numCtx = 32768; // Maximize context length for smaller models as VRAM is sufficient
      } else if (model.includes('4b') || model.includes('3b')) {
        numCtx = 8192;  // Moderate context length for medium models
      } else if (model.includes('7b') || model.includes('9b')) {
        numCtx = 4096;  // Limit context for 7B/9B models to fit within 6GB VRAM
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
      let content = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // Keep the last incomplete line in the buffer
        
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const parsed = JSON.parse(line);
            content += (parsed.response || parsed.thinking || '');
            if (parsed.done_reason === 'length') {
              console.warn(`Ollama: output truncated for "${work.title}" (done_reason=length)`);
            }
          } catch {
            // Ignore parse errors for malformed lines
          }
        }
      }

      if (!content || content.trim() === '') {
        throw new Error('Ollama returned empty response and empty thinking field');
      }

      try {
        const parsed = extractAndRepairJson(content, AnalysisSchema);
        return parsed as LlmAnalysisResult;
      } catch (parseErr: unknown) {
        if (parseErr instanceof Error) {
          throw new Error(`Failed to parse JSON: ${parseErr.message}. Content was: ${content.substring(0, 100)}...`, { cause: parseErr });
        }
        throw new Error(`Failed to parse JSON: ${String(parseErr)}. Content was: ${content.substring(0, 100)}...`, { cause: parseErr });
      }
    } catch (err: unknown) {
      console.error("Ollama API Error Details:", err);
      if (err instanceof Error) {
        if (err.name === 'TimeoutError') {
           throw new Error(`Ollama API Error: Timeout (10 min).`, { cause: err });
        }
        throw new Error(`Ollama API Error: ${err.message}`, { cause: err });
      }
      throw new Error(`Ollama API Error: ${String(err)}`, { cause: err });
    }
  }
}
