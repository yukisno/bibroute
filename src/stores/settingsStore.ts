// src/stores/settingsStore.ts
import { create } from 'zustand';

export type ActivePage = 'project' | 'network' | 'sankey' | 'settings';
export type LlmProvider = 'openai' | 'gemini' | 'ollama' | 'azure' | 'custom';

interface SettingsState {
  // Navigation
  activePage: ActivePage;
  setActivePage: (page: ActivePage) => void;

  // Active Project
  activeProjectId: string | null;
  setActiveProjectId: (id: string | null) => void;

  // OpenAlex Settings
  openAlexEmail: string;
  openAlexApiKey: string;
  setOpenAlexEmail: (email: string) => void;
  setOpenAlexApiKey: (key: string) => void;

  // LLM Settings
  llmProvider: LlmProvider;
  llmApiKey: string;
  llmModelName: string;
  llmEndpoint: string;
  llmAzureEndpoint: string;
  llmAzureDeployment: string;
  llmAzureApiVersion: string;
  llmConcurrency: number;
  llmRequestInterval: number; // in milliseconds
  lastLlmRequestTime: number;

  // Consolidation LLM Settings
  useConsolidationLlm: boolean;
  consolidationLlmProvider: LlmProvider;
  consolidationLlmApiKey: string;
  consolidationLlmModelName: string;
  consolidationLlmEndpoint: string;
  consolidationLlmAzureEndpoint: string;
  consolidationLlmAzureDeployment: string;
  consolidationLlmAzureApiVersion: string;
  
  setLlmProvider: (provider: LlmProvider) => void;
  setLlmApiKey: (key: string) => void;
  setLlmModelName: (model: string) => void;
  setLlmEndpoint: (endpoint: string) => void;
  setLlmAzureEndpoint: (endpoint: string) => void;
  setLlmAzureDeployment: (deployment: string) => void;
  setLlmAzureApiVersion: (version: string) => void;
  setLlmConcurrency: (concurrency: number) => void;
  setLlmRequestInterval: (interval: number) => void;
  updateLastLlmRequestTime: () => void;

  setUseConsolidationLlm: (use: boolean) => void;
  setConsolidationLlmProvider: (provider: LlmProvider) => void;
  setConsolidationLlmApiKey: (key: string) => void;
  setConsolidationLlmModelName: (model: string) => void;
  setConsolidationLlmEndpoint: (endpoint: string) => void;
  setConsolidationLlmAzureEndpoint: (endpoint: string) => void;
  setConsolidationLlmAzureDeployment: (deployment: string) => void;
  setConsolidationLlmAzureApiVersion: (version: string) => void;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  // Navigation & Project
  activePage: 'project',
  setActivePage: (activePage) => set({ activePage }),
  activeProjectId: localStorage.getItem('bibroute_active_project_id'),
  setActiveProjectId: (id) => {
    if (id) {
      localStorage.setItem('bibroute_active_project_id', id);
    } else {
      localStorage.removeItem('bibroute_active_project_id');
    }
    set({ activeProjectId: id });
  },

  // OpenAlex Configuration (loaded directly from localStorage to sync with openAlexClient)
  openAlexEmail: localStorage.getItem('openalex_email') || '',
  openAlexApiKey: localStorage.getItem('openalex_api_key') || '',
  setOpenAlexEmail: (openAlexEmail) => {
    localStorage.setItem('openalex_email', openAlexEmail);
    set({ openAlexEmail });
  },
  setOpenAlexApiKey: (openAlexApiKey) => {
    localStorage.setItem('openalex_api_key', openAlexApiKey);
    set({ openAlexApiKey });
  },

  // LLM Configuration
  llmProvider: (localStorage.getItem('llm_provider') as LlmProvider) || 'openai',
  llmApiKey: localStorage.getItem('llm_api_key') || '',
  llmModelName: localStorage.getItem('llm_model_name') || 'gpt-4o-mini',
  llmEndpoint: localStorage.getItem('llm_endpoint') || 'http://localhost:11434/api/generate',
  llmAzureEndpoint: localStorage.getItem('llm_azure_endpoint') || '',
  llmAzureDeployment: localStorage.getItem('llm_azure_deployment') || '',
  llmAzureApiVersion: localStorage.getItem('llm_azure_api_version') || '2025-04-01-preview',
  llmConcurrency: Number(localStorage.getItem('llm_concurrency')) || 1,
  llmRequestInterval: localStorage.getItem('llm_request_interval') !== null 
    ? Number(localStorage.getItem('llm_request_interval')) 
    : ((localStorage.getItem('llm_provider') as LlmProvider || 'openai') === 'gemini' ? 4000 : 2000),
  lastLlmRequestTime: 0,
  
  setLlmProvider: (llmProvider) => {
    localStorage.setItem('llm_provider', llmProvider);
    // Set reasonable defaults for model when provider changes
    const defaultModel = llmProvider === 'openai' || llmProvider === 'azure' ? 'gpt-4o-mini' : 
                         llmProvider === 'gemini' ? 'gemini-2.5-flash' : 
                         llmProvider === 'custom' ? 'local-model' : 'qwen2.5:7b';
    
    // Set reasonable default request interval: Gemini (Free) is strict (15 RPM -> 4000ms), others 2000ms
    const defaultInterval = llmProvider === 'gemini' ? 4000 : 2000;

    localStorage.setItem('llm_model_name', defaultModel);
    localStorage.setItem('llm_request_interval', defaultInterval.toString());
    
    // Default endpoint for custom
    if (llmProvider === 'custom' && !localStorage.getItem('llm_endpoint')) {
        const defaultCustomEndpoint = 'http://localhost:1234/v1';
        localStorage.setItem('llm_endpoint', defaultCustomEndpoint);
        set({ llmProvider, llmModelName: defaultModel, llmRequestInterval: defaultInterval, llmEndpoint: defaultCustomEndpoint });
        return;
    }

    set({ llmProvider, llmModelName: defaultModel, llmRequestInterval: defaultInterval });
  },
  setLlmApiKey: (llmApiKey) => {
    localStorage.setItem('llm_api_key', llmApiKey);
    set({ llmApiKey });
  },
  setLlmModelName: (llmModelName) => {
    localStorage.setItem('llm_model_name', llmModelName);
    set({ llmModelName });
  },
  setLlmEndpoint: (llmEndpoint) => {
    localStorage.setItem('llm_endpoint', llmEndpoint);
    set({ llmEndpoint });
  },
  setLlmAzureEndpoint: (llmAzureEndpoint) => {
    localStorage.setItem('llm_azure_endpoint', llmAzureEndpoint);
    set({ llmAzureEndpoint });
  },
  setLlmAzureDeployment: (llmAzureDeployment) => {
    localStorage.setItem('llm_azure_deployment', llmAzureDeployment);
    set({ llmAzureDeployment });
  },
  setLlmAzureApiVersion: (llmAzureApiVersion) => {
    localStorage.setItem('llm_azure_api_version', llmAzureApiVersion);
    set({ llmAzureApiVersion });
  },
  setLlmConcurrency: (llmConcurrency) => {
    localStorage.setItem('llm_concurrency', llmConcurrency.toString());
    set({ llmConcurrency });
  },
  setLlmRequestInterval: (llmRequestInterval) => {
    localStorage.setItem('llm_request_interval', llmRequestInterval.toString());
    set({ llmRequestInterval });
  },
  updateLastLlmRequestTime: () => set({ lastLlmRequestTime: Date.now() }),

  // Consolidation LLM Configuration
  useConsolidationLlm: localStorage.getItem('use_consolidation_llm') === 'true',
  consolidationLlmProvider: (localStorage.getItem('consolidation_llm_provider') as LlmProvider) || 'ollama',
  consolidationLlmApiKey: localStorage.getItem('consolidation_llm_api_key') || '',
  consolidationLlmModelName: localStorage.getItem('consolidation_llm_model_name') || 'qwen2.5:7b',
  consolidationLlmEndpoint: localStorage.getItem('consolidation_llm_endpoint') || 'http://localhost:11434/api/generate',
  consolidationLlmAzureEndpoint: localStorage.getItem('consolidation_llm_azure_endpoint') || '',
  consolidationLlmAzureDeployment: localStorage.getItem('consolidation_llm_azure_deployment') || '',
  consolidationLlmAzureApiVersion: localStorage.getItem('consolidation_llm_azure_api_version') || '2025-04-01-preview',

  setUseConsolidationLlm: (useConsolidationLlm) => {
    localStorage.setItem('use_consolidation_llm', useConsolidationLlm.toString());
    set({ useConsolidationLlm });
  },
  setConsolidationLlmProvider: (consolidationLlmProvider) => {
    localStorage.setItem('consolidation_llm_provider', consolidationLlmProvider);
    const defaultModel = consolidationLlmProvider === 'openai' || consolidationLlmProvider === 'azure' ? 'gpt-4o-mini' : 
                         consolidationLlmProvider === 'gemini' ? 'gemini-2.5-flash' : 
                         consolidationLlmProvider === 'custom' ? 'local-model' : 'qwen2.5:7b';
    localStorage.setItem('consolidation_llm_model_name', defaultModel);
    
    let defaultEndpoint = localStorage.getItem('consolidation_llm_endpoint') || 'http://localhost:11434/api/generate';
    if (consolidationLlmProvider === 'ollama') defaultEndpoint = 'http://localhost:11434/api/generate';
    else if (consolidationLlmProvider === 'openai') defaultEndpoint = 'https://api.openai.com/v1/chat/completions';
    else if (consolidationLlmProvider === 'custom') defaultEndpoint = 'http://localhost:1234/v1';
    localStorage.setItem('consolidation_llm_endpoint', defaultEndpoint);

    set({ 
      consolidationLlmProvider, 
      consolidationLlmModelName: defaultModel,
      consolidationLlmEndpoint: defaultEndpoint
    });
  },
  setConsolidationLlmApiKey: (consolidationLlmApiKey) => {
    localStorage.setItem('consolidation_llm_api_key', consolidationLlmApiKey);
    set({ consolidationLlmApiKey });
  },
  setConsolidationLlmModelName: (consolidationLlmModelName) => {
    localStorage.setItem('consolidation_llm_model_name', consolidationLlmModelName);
    set({ consolidationLlmModelName });
  },
  setConsolidationLlmEndpoint: (consolidationLlmEndpoint) => {
    localStorage.setItem('consolidation_llm_endpoint', consolidationLlmEndpoint);
    set({ consolidationLlmEndpoint });
  },
  setConsolidationLlmAzureEndpoint: (consolidationLlmAzureEndpoint) => {
    localStorage.setItem('consolidation_llm_azure_endpoint', consolidationLlmAzureEndpoint);
    set({ consolidationLlmAzureEndpoint });
  },
  setConsolidationLlmAzureDeployment: (consolidationLlmAzureDeployment) => {
    localStorage.setItem('consolidation_llm_azure_deployment', consolidationLlmAzureDeployment);
    set({ consolidationLlmAzureDeployment });
  },
  setConsolidationLlmAzureApiVersion: (consolidationLlmAzureApiVersion) => {
    localStorage.setItem('consolidation_llm_azure_api_version', consolidationLlmAzureApiVersion);
    set({ consolidationLlmAzureApiVersion });
  },
}));
