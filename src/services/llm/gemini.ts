import { GoogleGenAI } from '@google/genai';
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

export class GeminiAdapter implements LlmAdapter {
  async analyzeWork(work: Work, taxonomy: TaxonomyConfig, config: LlmConfig): Promise<LlmAnalysisResult> {
    if (!config.apiKey) {
      throw new Error("Gemini API key is missing");
    }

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

Output your response strictly as a JSON object in the following format:
{
  "domain": "Label (from known list or new)",
  "task": "Label (from known list or new)",
  "method": "Label (from known list or new)",
  "paperType": "Survey or Original",
  "reasoning": "Brief 1-sentence reasoning for these choices."
}`;

    try {
      const model = config.modelName || 'gemini-2.5-flash';
      const ai = new GoogleGenAI({ apiKey: config.apiKey });
      
      const response = await ai.models.generateContent({
        model: model,
        contents: prompt,
        config: {
          responseMimeType: "application/json"
        }
      });

      const content = response.text || '';
      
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
      console.error("Gemini API Error:", err);
      if (err instanceof Error) {
        throw new Error(`Gemini API Error: ${err.message}`, { cause: err });
      }
      throw new Error(`Gemini API Error: ${String(err)}`, { cause: err });
    }
  }
}
