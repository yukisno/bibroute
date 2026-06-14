import { Work, LlmAnalysisResult } from '../../models/Work';
import { LlmAdapter, LlmConfig, TaxonomyConfig } from './types';
import { OpenAiAdapter } from './openai';
import { GeminiAdapter } from './gemini';
import { OllamaAdapter } from './ollama';
import { getEmbeddingsBatch, initEmbeddingModel } from '../nlp/embedding';
import { clusterDocuments, findClusterRepresentatives } from '../nlp/clustering';
import { matchGlossaryField } from '../nlp/keywordMatcher';

export interface ProgressCallback {
  (current: number, total: number, message: string): void;
}

export interface AnalysisAssignment {
  workId: string;
  analysis: LlmAnalysisResult;
}

export interface ItemCompleteCallback {
  (assignment: AnalysisAssignment, currentTaxonomy: { domains: string[]; tasks: string[]; methods: string[] }): void | Promise<void>;
}

async function processWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T, idx: number) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let currentIndex = 0;
  
  const worker = async () => {
    while (currentIndex < items.length) {
      const idx = currentIndex++;
      results[idx] = await fn(items[idx], idx);
    }
  };
  
  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

export class LabelGenerator {
  private static getAdapter(provider: 'openai' | 'gemini' | 'ollama' | 'azure' | 'custom'): LlmAdapter {
    if (provider === 'openai' || provider === 'azure' || provider === 'custom') return new OpenAiAdapter(provider);
    if (provider === 'gemini') return new GeminiAdapter();
    if (provider === 'ollama') return new OllamaAdapter();
    throw new Error(`Unsupported LLM provider: ${provider}`);
  }

  static async analyzeWorks(
    provider: 'openai' | 'gemini' | 'ollama' | 'azure' | 'custom', 
    config: LlmConfig, 
    taxonomy: TaxonomyConfig,
    works: Work[],
    onProgress: ProgressCallback,
    onItemComplete?: ItemCompleteCallback
  ): Promise<AnalysisAssignment[]> {
    const adapter = this.getAdapter(provider);
    
    // Concurrency limit: Use user setting if available, otherwise default to 1 for Ollama, 5 for Cloud.
    const concurrencyLimit = config.concurrency || (provider === 'ollama' ? 1 : 5);
    
    let completedCount = 0;
    
    const currentTaxonomy = {
      domains: new Set<string>(taxonomy.dynamicTaxonomy?.domains || []),
      tasks: new Set<string>(taxonomy.dynamicTaxonomy?.tasks || []),
      methods: new Set<string>(taxonomy.dynamicTaxonomy?.methods || [])
    };
    
    const assignments = await processWithConcurrency(works, concurrencyLimit, async (work) => {
      let lastError: unknown;
      
      const textToMatch = `${work.title || ''} ${work.abstract || ''}`;
      const preMatchedDomain = matchGlossaryField(textToMatch, taxonomy.glossary?.domains);
      const preMatchedTask = matchGlossaryField(textToMatch, taxonomy.glossary?.tasks);
      const preMatchedMethod = matchGlossaryField(textToMatch, taxonomy.glossary?.methods);

      // If all three match, skip LLM entirely
      if (preMatchedDomain && preMatchedTask && preMatchedMethod) {
        const analysis = {
          domain: preMatchedDomain,
          task: preMatchedTask,
          method: preMatchedMethod,
          reasoning: 'Extracted via rule-based predefined Glossary matching.'
        };
        completedCount++;
        onProgress(completedCount, works.length, `Analyzing papers (${completedCount}/${works.length})... [Glossary Skip]`);
        const assignment = { workId: work.id, analysis };
        
        currentTaxonomy.domains.add(analysis.domain);
        currentTaxonomy.tasks.add(analysis.task);
        currentTaxonomy.methods.add(analysis.method);

        if (onItemComplete) {
          await onItemComplete(assignment, {
            domains: Array.from(currentTaxonomy.domains),
            tasks: Array.from(currentTaxonomy.tasks),
            methods: Array.from(currentTaxonomy.methods)
          });
        }
        return assignment;
      }

      // Retry up to 2 times (total 3 attempts)
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          // Construct the taxonomy config strictly for this attempt including current set
          const attemptTaxonomy: TaxonomyConfig = {
            ...taxonomy,
            dynamicTaxonomy: {
              domains: Array.from(currentTaxonomy.domains),
              tasks: Array.from(currentTaxonomy.tasks),
              methods: Array.from(currentTaxonomy.methods)
            }
          };

          const rawAnalysis = await adapter.analyzeWork(work, attemptTaxonomy, config);
          
          // Override with glossary matches if available
          const analysis = {
            domain: preMatchedDomain || rawAnalysis.domain,
            task: preMatchedTask || rawAnalysis.task,
            method: preMatchedMethod || rawAnalysis.method,
            reasoning: (preMatchedDomain || preMatchedTask || preMatchedMethod)
              ? `[Partially overridden by Glossary] ${rawAnalysis.reasoning}`
              : rawAnalysis.reasoning
          };

          completedCount++;
          onProgress(completedCount, works.length, `Analyzing papers (${completedCount}/${works.length})...`);
          const assignment = { workId: work.id, analysis };
          
          // Add newly discovered labels to our dynamic set
          if (analysis.domain && analysis.domain !== 'Unknown' && analysis.domain !== 'Error') currentTaxonomy.domains.add(analysis.domain);
          if (analysis.task && analysis.task !== 'Unknown' && analysis.task !== 'Error') currentTaxonomy.tasks.add(analysis.task);
          if (analysis.method && analysis.method !== 'Unknown' && analysis.method !== 'Error') currentTaxonomy.methods.add(analysis.method);

          if (onItemComplete) {
            await onItemComplete(assignment, {
              domains: Array.from(currentTaxonomy.domains),
              tasks: Array.from(currentTaxonomy.tasks),
              methods: Array.from(currentTaxonomy.methods)
            });
          }
          return assignment;
        } catch (err: unknown) {
          lastError = err;
          console.warn(`Attempt ${attempt} failed for work ${work.id}:`, err);
        }
      }

      // If all attempts failed, mark as Error and continue
      const errorMsg = lastError instanceof Error ? lastError.message : String(lastError);
      console.error(`All 3 attempts failed for work ${work.id}:`, lastError);
      completedCount++;
      onProgress(completedCount, works.length, `Error on ${work.id}: ${errorMsg}`);
      
      const errorAssignment = { 
        workId: work.id, 
        analysis: { 
          domain: 'Error', 
          task: 'Error', 
          method: 'Error', 
          reasoning: errorMsg || 'Failed after 3 attempts' 
        } 
      };
      if (onItemComplete) {
        await onItemComplete(errorAssignment, {
          domains: Array.from(currentTaxonomy.domains),
          tasks: Array.from(currentTaxonomy.tasks),
          methods: Array.from(currentTaxonomy.methods)
        });
      }
      return errorAssignment;
    });

    onProgress(works.length, works.length, `Finished analyzing ${works.length} papers.`);
    return assignments;
  }

  /**
   * Fast NLP Hybrid Pipeline:
   * 1. Vectorize all works using local Transformers.js
   * 2. Cluster works using K-Means
   * 3. Send ONLY cluster representatives to the LLM
   * 4. Propagate LLM labels to all cluster members
   */
  static async analyzeByClusters(
    provider: 'openai' | 'gemini' | 'ollama' | 'azure' | 'custom', 
    config: LlmConfig, 
    taxonomy: TaxonomyConfig,
    works: Work[],
    onProgress: ProgressCallback,
    onItemComplete?: ItemCompleteCallback
  ): Promise<AnalysisAssignment[]> {
    if (works.length === 0) return [];

    // Step 1: Pre-warm embedding model
    onProgress(0, works.length, 'Initializing local NLP model...');
    await initEmbeddingModel();

    // Step 2: Vectorize texts
    onProgress(0, works.length, 'Extracting feature vectors (vectorization)...');
    const texts = works.map(w => `${w.title}. ${w.abstract || ''}`);
    const embeddings = await getEmbeddingsBatch(texts);

    // Step 3: Cluster
    onProgress(0, works.length, 'Clustering in feature space...');
    const workIds = works.map(w => w.id);
    const clusters = clusterDocuments(workIds, embeddings);
    const representativesMap = findClusterRepresentatives(clusters, embeddings);
    
    // Find representative Work objects
    const representativeIds = new Set(Object.values(representativesMap));
    const representativeWorks = works.filter(w => representativeIds.has(w.id));
    
    onProgress(0, works.length, `Clustering complete (analyzing ${representativeWorks.length} representative papers)`);

    // Step 4: Analyze representatives with LLM
    // We capture the results in a map
    const repAnalysisMap = new Map<string, LlmAnalysisResult>();
    
    await this.analyzeWorks(
      provider, config, taxonomy, representativeWorks,
      (current, total, msg) => {
        onProgress(Math.floor((current / total) * representativeWorks.length), works.length, `Analyzing representatives: ${msg}`);
      },
      async (assignment) => {
        repAnalysisMap.set(assignment.workId, assignment.analysis);
        // We do NOT fire onItemComplete here, because we want to fire it for all members together later
      }
    );

    // Step 5: Propagate results to all members
    onProgress(representativeWorks.length, works.length, 'Propagating results to all papers...');
    
    const finalAssignments: AnalysisAssignment[] = [];
    const workIdToCluster = new Map(clusters.map(c => [c.workId, c.clusterIndex]));

    // Construct a faux taxonomy set to pass to onItemComplete
    const finalTaxonomy = {
      domains: new Set<string>(taxonomy.dynamicTaxonomy?.domains || []),
      tasks: new Set<string>(taxonomy.dynamicTaxonomy?.tasks || []),
      methods: new Set<string>(taxonomy.dynamicTaxonomy?.methods || [])
    };

    for (const work of works) {
      const cIdx = workIdToCluster.get(work.id)!;
      const repId = representativesMap[cIdx];
      const repAnalysis = repAnalysisMap.get(repId) || { 
        domain: 'Error', task: 'Error', method: 'Error', reasoning: 'Failed to analyze representative' 
      };

      // Individual Work level Glossary Matching (overrides cluster rep)
      const textToMatch = `${work.title || ''} ${work.abstract || ''}`;
      const preMatchedDomain = matchGlossaryField(textToMatch, taxonomy.glossary?.domains);
      const preMatchedTask = matchGlossaryField(textToMatch, taxonomy.glossary?.tasks);
      const preMatchedMethod = matchGlossaryField(textToMatch, taxonomy.glossary?.methods);

      const analysis = {
        domain: preMatchedDomain || repAnalysis.domain,
        task: preMatchedTask || repAnalysis.task,
        method: preMatchedMethod || repAnalysis.method,
        reasoning: (preMatchedDomain || preMatchedTask || preMatchedMethod)
          ? `[Overridden by Glossary] Cluster Rep: ${repAnalysis.reasoning}`
          : `[Cluster Rep] ${repAnalysis.reasoning}`
      };

      const assignment = { workId: work.id, analysis: { ...analysis } };
      finalAssignments.push(assignment);

      // Track dynamic taxonomy
      if (analysis.domain && analysis.domain !== 'Unknown' && analysis.domain !== 'Error') finalTaxonomy.domains.add(analysis.domain);
      if (analysis.task && analysis.task !== 'Unknown' && analysis.task !== 'Error') finalTaxonomy.tasks.add(analysis.task);
      if (analysis.method && analysis.method !== 'Unknown' && analysis.method !== 'Error') finalTaxonomy.methods.add(analysis.method);

      if (onItemComplete) {
        await onItemComplete(assignment, {
          domains: Array.from(finalTaxonomy.domains),
          tasks: Array.from(finalTaxonomy.tasks),
          methods: Array.from(finalTaxonomy.methods)
        });
      }
    }

    onProgress(works.length, works.length, `Finished clustering and analyzing ${works.length} papers.`);
    return finalAssignments;
  }
}
