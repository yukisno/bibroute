/* eslint-disable @typescript-eslint/no-explicit-any */
// src/stores/projectStore.ts
import { create } from 'zustand';
import { db } from '../db/db';
import { Work } from '../models/Work';
import { CitationEdge } from '../models/CitationEdge';
import { parseBibtex } from '../services/bibtex/parser';

interface ProjectState {
  works: Work[];
  edges: CitationEdge[];
  isLoading: boolean;
  error: string | null;

  // Actions
  loadProjectData: (projectId: string) => Promise<void>;
  addSeedWorksFromBibtex: (projectId: string, bibtexText: string) => Promise<{ successCount: number; errors: string[] }>;
  updateWork: (projectId: string, workId: string, updates: Partial<Work>) => Promise<void>;
  batchUpdateWorks: (projectId: string, updatesList: {workId: string; updates: Partial<Work>}[]) => Promise<void>;
  deleteWork: (projectId: string, workId: string) => Promise<void>;
  clearProjectData: (projectId: string) => Promise<void>;
  importProjectDataFromJson: (projectId: string, jsonText: string) => Promise<{ success: boolean; errors: string[] }>;
  updateDynamicTaxonomy: (projectId: string, taxonomy: { domains: string[]; tasks: string[]; methods: string[] }) => Promise<void>;
  updateGlossary: (projectId: string, glossary: { domains: Record<string, string[]>; tasks: Record<string, string[]>; methods: Record<string, string[]> }) => Promise<void>;
  consolidateTaxonomy: (projectId: string, mappings: { domains: Record<string, string>; tasks: Record<string, string>; methods: Record<string, string> }) => Promise<void>;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  works: [],
  edges: [],
  isLoading: false,
  error: null,

  loadProjectData: async (projectId) => {
    if (!projectId) {
      set({ works: [], edges: [], error: null });
      return;
    }

    set({ isLoading: true, error: null });
    try {
      // Query works and edges by projectId index from composite store
      const projectWorks = await db.works.where('projectId').equals(projectId).toArray();
      const projectEdges = await db.edges.where('projectId').equals(projectId).toArray();

      set({
        works: projectWorks.map(w => ({ ...w })), // Dereference
        edges: projectEdges.map(e => ({ ...e })), // Dereference
        isLoading: false,
      });
    } catch (err: any) {
      console.error('Failed to load project data:', err);
      set({ isLoading: false, error: err.message || 'データ読み込みに失敗しました' });
    }
  },

  addSeedWorksFromBibtex: async (projectId, bibtexText) => {
    if (!projectId) {
      return { successCount: 0, errors: ['アクティブなプロジェクトがありません。'] };
    }

    set({ isLoading: true, error: null });

    try {
      // Parse BibTeX
      const { works: parsedWorks, errors } = parseBibtex(bibtexText);
      
      if (parsedWorks.length === 0) {
        set({ isLoading: false });
        return { successCount: 0, errors: [...errors, '有効な文献が読み込めませんでした。'] };
      }

      // Add project key to each work and save to Dexie
      const worksToInsert = parsedWorks.map(work => ({
        ...work,
        projectId,
      }));

      // Store in DB (put overwrites existing key matches)
      await db.transaction('rw', db.works, db.projects, async () => {
        for (const w of worksToInsert) {
          await db.works.put(w);
        }
        
        // Save original BibTeX input in project metadata
        const project = await db.projects.get(projectId);
        if (project) {
          await db.projects.put({
            ...project,
            bibtexInput: (project.bibtexInput || '') + '\n\n' + bibtexText,
            updatedAt: Date.now(),
          });
        }
      });

      // Reload project state
      await get().loadProjectData(projectId);
      
      set({ isLoading: false });
      return { successCount: parsedWorks.length, errors };
    } catch (err: any) {
      console.error('Failed to save seed works:', err);
      set({ isLoading: false, error: err.message });
      return { successCount: 0, errors: [err.message] };
    }
  },

  importProjectDataFromJson: async (projectId, jsonText) => {
    if (!projectId) {
      return { success: false, errors: ['アクティブなプロジェクトがありません。'] };
    }
    set({ isLoading: true, error: null });

    try {
      const data = JSON.parse(jsonText);
      if (!data || !Array.isArray(data.works) || !Array.isArray(data.edges)) {
        throw new Error('無効なバックアップファイル形式です。worksとedgesの配列が必要です。');
      }

      // Add projectId to all items
      const worksToInsert = data.works.map((w: any) => ({ ...w, projectId }));
      const edgesToInsert = data.edges.map((e: any) => ({ ...e, projectId }));

      // Find existing keys to delete
      const worksToDelete = await db.works.where('projectId').equals(projectId).primaryKeys();
      const edgesToDelete = await db.edges.where('projectId').equals(projectId).primaryKeys();

      // Transaction to clear old and insert new
      await db.transaction('rw', db.works, db.edges, async () => {
        for (const key of worksToDelete) await db.works.delete(key);
        for (const key of edgesToDelete) await db.edges.delete(key);

        for (const w of worksToInsert) await db.works.put(w);
        for (const e of edgesToInsert) await db.edges.put(e);
      });

      // Reload state
      await get().loadProjectData(projectId);
      set({ isLoading: false });
      return { success: true, errors: [] };
    } catch (err: any) {
      console.error('Failed to import JSON project data:', err);
      set({ isLoading: false, error: err.message });
      return { success: false, errors: [err.message] };
    }
  },

  updateWork: async (projectId, workId, updates) => {
    try {
      const workKey: [string, string] = [projectId, workId];
      const existing = await db.works.get(workKey);
      
      if (!existing) {
        throw new Error(`Work not found: ${workId}`);
      }

      const updated = {
        ...existing,
        ...updates,
      };

      await db.works.put(updated);
      
      // Update state
      set({
        works: get().works.map(w => (w.id === workId ? updated : w)),
      });
    } catch (err: any) {
      console.error('Failed to update work:', err);
      set({ error: err.message });
    }
  },

  batchUpdateWorks: async (projectId, updatesList) => {
    try {
      await db.transaction('rw', db.works, async () => {
        const works = get().works;
        const newWorks = [...works];
        
        for (const {workId, updates} of updatesList) {
          const workKey: [string, string] = [projectId, workId];
          const existing = await db.works.get(workKey);
          if (existing) {
            const updated = { ...existing, ...updates };
            await db.works.put(updated);
            
            const index = newWorks.findIndex(w => w.id === workId);
            if (index !== -1) {
              newWorks[index] = updated;
            }
          }
        }
        
        set({ works: newWorks });
      });
    } catch (err: any) {
      console.error('Failed to batch update works:', err);
      set({ error: err.message });
    }
  },

  deleteWork: async (projectId, workId) => {
    try {
      const workKey: [string, string] = [projectId, workId];
      
      // Remove work
      await db.works.delete(workKey);
      
      // Remove connected citation edges
      const edgesToDelete = await db.edges
        .where('projectId')
        .equals(projectId)
        .filter(edge => edge.citingWorkId === workId || edge.citedWorkId === workId)
        .toArray();

      if (edgesToDelete.length > 0) {
        await db.transaction('rw', db.edges, async () => {
          for (const edge of edgesToDelete) {
            await db.edges.delete([projectId, edge.id]);
          }
        });
      }

      // Reload project state
      await get().loadProjectData(projectId);
    } catch (err: any) {
      console.error('Failed to delete work:', err);
      set({ error: err.message });
    }
  },

  clearProjectData: async (projectId) => {
    set({ isLoading: true, error: null });
    try {
      // Delete works and edges linked to this project
      const worksToDelete = await db.works.where('projectId').equals(projectId).primaryKeys();
      const edgesToDelete = await db.edges.where('projectId').equals(projectId).primaryKeys();

      await db.transaction('rw', db.works, db.edges, db.projects, async () => {
        for (const wk of worksToDelete) {
          await db.works.delete(wk);
        }
        for (const ek of edgesToDelete) {
          await db.edges.delete(ek);
        }
        
        // Reset project input
        const project = await db.projects.get(projectId);
        if (project) {
          await db.projects.put({
            ...project,
            bibtexInput: '',
            updatedAt: Date.now(),
          });
        }
      });

      set({ works: [], edges: [], isLoading: false });
    } catch (err: any) {
      console.error('Failed to clear project data:', err);
      set({ isLoading: false, error: err.message });
    }
  },

  updateDynamicTaxonomy: async (projectId, taxonomy) => {
    try {
      const project = await db.projects.get(projectId);
      if (project) {
        await db.projects.put({
          ...project,
          dynamicTaxonomy: taxonomy,
          updatedAt: Date.now()
        });
      }
    } catch (err: any) {
      console.error('Failed to update dynamic taxonomy:', err);
    }
  },

  updateGlossary: async (projectId, glossary) => {
    try {
      const project = await db.projects.get(projectId);
      if (project) {
        await db.projects.put({
          ...project,
          glossary,
          updatedAt: Date.now()
        });
      }
    } catch (err: any) {
      console.error('Failed to update glossary:', err);
    }
  },

  consolidateTaxonomy: async (projectId, mappings) => {
    set({ isLoading: true, error: null });
    try {
      await db.transaction('rw', db.works, db.projects, async () => {
        const projectWorks = await db.works.where('projectId').equals(projectId).toArray();
        const updatedWorks = [];

        // Apply mappings to all works
        for (const w of projectWorks) {
          if (w.llmAnalysis) {
            let changed = false;
            const newAnalysis = { ...w.llmAnalysis };
            
            if (mappings.domains[w.llmAnalysis.domain]) {
              newAnalysis.domain = mappings.domains[w.llmAnalysis.domain];
              changed = true;
            }
            if (mappings.tasks[w.llmAnalysis.task]) {
              newAnalysis.task = mappings.tasks[w.llmAnalysis.task];
              changed = true;
            }
            if (mappings.methods[w.llmAnalysis.method]) {
              newAnalysis.method = mappings.methods[w.llmAnalysis.method];
              changed = true;
            }

            if (changed) {
              const updatedW = { ...w, llmAnalysis: newAnalysis };
              await db.works.put(updatedW);
              updatedWorks.push(updatedW);
            }
          }
        }

        // Re-extract unique sets for the dynamic taxonomy
        const allProjectWorks = await db.works.where('projectId').equals(projectId).toArray();
        const dSet = new Set<string>();
        const tSet = new Set<string>();
        const mSet = new Set<string>();
        
        allProjectWorks.forEach(w => {
          if (w.llmAnalysis) {
            if (w.llmAnalysis.domain && w.llmAnalysis.domain !== 'Unknown' && w.llmAnalysis.domain !== 'Error') dSet.add(w.llmAnalysis.domain);
            if (w.llmAnalysis.task && w.llmAnalysis.task !== 'Unknown' && w.llmAnalysis.task !== 'Error') tSet.add(w.llmAnalysis.task);
            if (w.llmAnalysis.method && w.llmAnalysis.method !== 'Unknown' && w.llmAnalysis.method !== 'Error') mSet.add(w.llmAnalysis.method);
          }
        });

        const project = await db.projects.get(projectId);
        if (project) {
          await db.projects.put({
            ...project,
            dynamicTaxonomy: {
              domains: Array.from(dSet),
              tasks: Array.from(tSet),
              methods: Array.from(mSet)
            },
            updatedAt: Date.now()
          });
        }
      });

      await get().loadProjectData(projectId);
      set({ isLoading: false });
    } catch (err: any) {
      console.error('Failed to consolidate taxonomy:', err);
      set({ isLoading: false, error: err.message });
    }
  },
}));
