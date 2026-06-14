import { jsonrepair } from 'jsonrepair';
import { z } from 'zod';

/**
 * Robustly extracts, repairs, and parses JSON from an LLM response.
 * 
 * @param content The raw string output from the LLM
 * @param schema Optional Zod schema to validate the parsed JSON
 * @returns The parsed and validated JSON object
 * @throws Error if extraction, repair, parsing, or validation fails
 */
export function extractAndRepairJson<T>(content: string, schema?: z.ZodType<T>): T {
  // 1. Remove <think>...</think> tags
  let cleaned = content.replace(/<think>[\s\S]*?<\/think>/g, '');

  // 2. Remove markdown code fences
  cleaned = cleaned.replace(/```json/gi, '').replace(/```/g, '').trim();

  // 3. Extract the first { to the last }
  const startIdx = cleaned.indexOf('{');
  const endIdx = cleaned.lastIndexOf('}');
  
  if (startIdx !== -1 && endIdx !== -1 && startIdx <= endIdx) {
    cleaned = cleaned.substring(startIdx, endIdx + 1);
  } else {
    throw new Error('No JSON object found in the response.');
  }

  // 4. Repair and Parse
  let parsed: unknown;
  try {
    // Attempt standard parse first for speed
    parsed = JSON.parse(cleaned);
  } catch {
    // If it fails, attempt to repair (fixes missing quotes, trailing commas, truncated JSON, etc.)
    try {
      const repaired = jsonrepair(cleaned);
      parsed = JSON.parse(repaired);
      console.warn('JSON was automatically repaired:', { original: cleaned, repaired });
    } catch (repairErr: unknown) {
      if (repairErr instanceof Error) {
        throw new Error(`Failed to parse and repair JSON: ${repairErr.message}. Content was: ${cleaned.substring(0, 200)}...`, { cause: repairErr });
      }
      throw new Error(`Failed to parse and repair JSON: ${String(repairErr)}. Content was: ${cleaned.substring(0, 200)}...`, { cause: repairErr });
    }
  }

  // 5. Validate with Zod (if provided)
  if (schema) {
    const result = schema.safeParse(parsed);
    if (!result.success) {
      throw new Error(`JSON schema validation failed: ${result.error.message}. Parsed object: ${JSON.stringify(parsed).substring(0, 200)}...`);
    }
    return result.data;
  }

  return parsed as T;
}
