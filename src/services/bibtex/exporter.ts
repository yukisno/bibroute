import { Work } from '../../models/Work';

/**
 * 簡易的なBibTeXエクスポート
 */
export function exportToBibtex(works: Work[]): string {
  let bibtexStr = '';

  for (const work of works) {
    const type = work.type === 'journal-article' ? 'article' 
               : work.type === 'proceedings-article' ? 'inproceedings' 
               : 'misc';
    
    // Create a fallback key if bibtexKey is missing
    const key = work.bibtexKey || `openalex_${work.id}`;

    let entry = `@${type}{${key},\n`;
    entry += `  title = {${work.title}},\n`;
    
    if (work.authors && work.authors.length > 0) {
      const authorStr = work.authors.map(a => a.author.displayName).join(' and ');
      entry += `  author = {${authorStr}},\n`;
    }

    if (work.publicationYear) {
      entry += `  year = {${work.publicationYear}},\n`;
    }

    if (work.sourceName) {
      if (type === 'article') {
        entry += `  journal = {${work.sourceName}},\n`;
      } else if (type === 'inproceedings') {
        entry += `  booktitle = {${work.sourceName}},\n`;
      }
    }

    if (work.doi) {
      entry += `  doi = {${work.doi}},\n`;
    }

    if (work.abstract) {
      // Escape braces in abstract
      const safeAbstract = work.abstract.replace(/{/g, '\\{').replace(/}/g, '\\}');
      entry += `  abstract = {${safeAbstract}},\n`;
    }

    // Add note for collection metadata if desired
    if (work.collectionDepth !== undefined) {
      entry += `  note = {Bibroute Depth: ${work.collectionDepth}, Cited By: ${work.citedByCount}},\n`;
    }

    entry += `}\n\n`;
    bibtexStr += entry;
  }

  return bibtexStr;
}
