import { Work, LlmAnalysisResult } from '../../models/Work';

export interface LlmConfig {
  apiKey?: string;
  modelName?: string;
  endpoint?: string;
  azureEndpoint?: string;
  azureDeployment?: string;
  azureApiVersion?: string;
  concurrency?: number;
}

export interface TaxonomyConfig {
  domainPrompt?: string;
  taskPrompt?: string;
  methodPrompt?: string;
  dynamicTaxonomy?: {
    domains: string[];
    tasks: string[];
    methods: string[];
  };
  glossary?: {
    domains: Record<string, string[]>;
    tasks: Record<string, string[]>;
    methods: Record<string, string[]>;
  };
}

export interface LlmAdapter {
  analyzeWork(work: Work, taxonomy: TaxonomyConfig, config: LlmConfig): Promise<LlmAnalysisResult>;
}
