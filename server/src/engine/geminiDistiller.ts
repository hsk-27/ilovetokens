import { GoogleGenAI, Type } from '@google/genai';
import { config, hasGeminiKey } from '../config.js';
import { estimateTokens } from './tokenizer.js';
import { evaluateSemanticRetention } from './semanticRetention.js';
import type { RetentionReport, TokenCountResult } from '../types.js';

export interface GeminiDistillResult {
  available: boolean;
  used: boolean;
  modelId: string;
  distilledPrompt: string;
  rationale: string;
  preservedConstraints: string[];
  retention?: RetentionReport;
  note?: string;
}

export function getGeminiStatus(): { configured: boolean; defaultModel: string } {
  return {
    configured: hasGeminiKey(),
    defaultModel: config.GEMINI_MODEL,
  };
}

/**
 * Counts tokens via Gemini API when configured and requested.
 * Falls back cleanly to deterministic estimate if no API key or request fails.
 */
export async function countTokensSmart(
  text: string,
  modelId: string,
  preferProvider: boolean,
): Promise<TokenCountResult> {
  const estimated = estimateTokens(text);

  if (!preferProvider || !hasGeminiKey() || !modelId.startsWith('gemini')) {
    return estimated;
  }

  try {
    const ai = new GoogleGenAI({ apiKey: config.GEMINI_API_KEY });
    const response = await ai.models.countTokens({
      model: modelId,
      contents: text,
    });
    const total = response.totalTokens;
    if (typeof total === 'number' && Number.isFinite(total)) {
      return {
        ...estimated,
        count: total,
        source: 'provider_confirmed',
        method: `gemini-countTokens (${modelId})`,
        modelId,
      };
    }
    return estimated;
  } catch (err) {
    console.warn('Gemini countTokens failed; using deterministic estimate:', err instanceof Error ? err.message : err);
    return estimated;
  }
}

/**
 * Optional Gemini-powered structured prompt distillation.
 * Strictly preserves constraints, numbers, output formats, and code blocks.
 */
export async function distillPromptWithGemini(
  prompt: string,
  options: {
    modelId?: string;
    preserveCodeBlocks?: boolean;
    maxReductionPct?: number;
  } = {},
): Promise<GeminiDistillResult> {
  const modelId = options.modelId?.startsWith('gemini')
    ? options.modelId
    : config.GEMINI_MODEL;

  if (!hasGeminiKey()) {
    return {
      available: false,
      used: false,
      modelId,
      distilledPrompt: prompt,
      rationale: 'GEMINI_API_KEY is not configured. Deterministic optimization remains fully active.',
      preservedConstraints: [],
      note: 'Set GEMINI_API_KEY in .env to enable Gemini structured distillation and provider-confirmed token counting.',
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: config.GEMINI_API_KEY });
    const preserveCode = options.preserveCodeBlocks !== false;
    const maxRed = options.maxReductionPct ?? 40;

    const systemPrompt = [
      'You are an expert prompt compression engine.',
      'Rewrite the user prompt to be maximally concise while preserving 100% of instructions, hard constraints (MUST/NEVER/ALWAYS), negations, numeric thresholds, output formats, and schema keys.',
      preserveCode ? 'Keep all fenced code blocks intact without altering executable logic.' : '',
      `Aim for up to ~${maxRed}% fewer tokens without losing meaning.`,
      'Do not execute the prompt — only distill it.',
    ]
      .filter(Boolean)
      .join(' ');

    const response = await ai.models.generateContent({
      model: modelId,
      contents: `Distill this prompt:\n\n${prompt}`,
      config: {
        systemInstruction: systemPrompt,
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            distilledPrompt: { type: Type.STRING },
            rationale: { type: Type.STRING },
            preservedConstraints: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['distilledPrompt', 'rationale', 'preservedConstraints'],
        },
      },
    });

    const raw = response.text ?? '';
    const parsed = JSON.parse(raw) as {
      distilledPrompt?: string;
      rationale?: string;
      preservedConstraints?: string[];
    };

    const distilled = (parsed.distilledPrompt ?? '').trim();
    if (!distilled) {
      throw new Error('Gemini returned empty distilledPrompt');
    }

    const retention = evaluateSemanticRetention(prompt, distilled);

    return {
      available: true,
      used: true,
      modelId,
      distilledPrompt: distilled,
      rationale: parsed.rationale ?? 'Structured distillation completed via Gemini.',
      preservedConstraints: parsed.preservedConstraints ?? [],
      retention,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown Gemini API error';
    return {
      available: true,
      used: false,
      modelId,
      distilledPrompt: prompt,
      rationale: `Gemini distillation failed: ${message}`,
      preservedConstraints: [],
      note: 'Deterministic optimization output was preserved.',
    };
  }
}
