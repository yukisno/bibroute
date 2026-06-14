/* eslint-disable @typescript-eslint/no-explicit-any */
// src/db/db.ts
import Dexie, { Table } from 'dexie';
import { Work } from '../models/Work';
import { Source } from '../models/Source';
import { CitationEdge } from '../models/CitationEdge';

export interface Project {
  id: string;                    // unique project ID
  name: string;                  // User-defined name
  description?: string;          // Optional description
  createdAt: number;             // Timestamp
  updatedAt: number;             // Timestamp
  bibtexInput?: string;          // Original user BibTeX input

  // Label configuration and hierarchy for Sankey and general analysis
  // This will store custom label definitions, ordering, and priorities.
  labelHierarchy?: {
    id: string;
    name: string;
    color?: string;
    parentLabelId?: string;       // For hierarchical categorization
    rules?: any;                  // Criteria for applying this label
  }[];

  // Dynamically generated taxonomy dictionary to assist LLM
  dynamicTaxonomy?: {
    domains: string[];
    tasks: string[];
    methods: string[];
  };

  // User-defined glossary for rule-based pre-extraction
  glossary?: {
    domains: Record<string, string[]>;
    tasks: Record<string, string[]>;
    methods: Record<string, string[]>;
  };
}

export class BibrouteDatabase extends Dexie {
  projects!: Table<Project, string>;
  works!: Table<Work & { projectId: string }, [string, string]>; // Composite key: [projectId, id]
  sources!: Table<Source, string>;                                // Global cache
  edges!: Table<CitationEdge & { projectId: string }, [string, string]>; // Composite key: [projectId, id]

  constructor() {
    super('bibroute');
    this.version(1).stores({
      projects: 'id, name, createdAt, updatedAt',
      works: '[projectId+id], projectId, id, doi, publicationYear, sourceId, collectionDepth, isSeed',
      sources: 'id, displayName, *issn',
      edges: '[projectId+id], projectId, id, citingWorkId, citedWorkId, [projectId+citingWorkId], [projectId+citedWorkId]',
    });
  }
}

export const db = new BibrouteDatabase();
