// src/types/bibtex-parse-js.d.ts

declare module 'bibtex-parse-js' {
  export interface BibtexEntry {
    citationKey: string;
    entryType: string;
    entryTags: {
      [key: string]: string | undefined;
      title?: string;
      author?: string;
      year?: string;
      doi?: string;
      journal?: string;
      booktitle?: string;
      volume?: string;
      number?: string;
      pages?: string;
      publisher?: string;
    };
  }
  
  export function toJSON(text: string): BibtexEntry[];
}
