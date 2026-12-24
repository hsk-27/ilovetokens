import type { ExportTarget, TokenSource } from '../types.js';

export interface ExportPayload {
  target: ExportTarget;
  optimizedPrompt: string;
  modelId: string;
  systemInstruction?: string;
  originalTokens?: number;
  optimizedTokens?: number;
  tokenSource?: TokenSource;
}

export interface ExportOutput {
  target: ExportTarget;
  filename: string;
  language: string;
  code: string;
}

function escapeTemplateLiteral(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
}

export function generateExportCode(payload: ExportPayload): ExportOutput {
  const {
    target,
    optimizedPrompt,
    modelId,
    systemInstruction,
    originalTokens,
    optimizedTokens,
    tokenSource = 'estimated',
  } = payload;

  const savingsComment =
    originalTokens !== undefined && optimizedTokens !== undefined
      ? `// Optimized by ILoveTokens: ${originalTokens} -> ${optimizedTokens} tokens (${tokenSource === 'provider_confirmed' ? 'provider-confirmed' : 'estimated'})`
      : '// Optimized by ILoveTokens';

  const safePrompt = escapeTemplateLiteral(optimizedPrompt);
  const safeSystem = systemInstruction ? escapeTemplateLiteral(systemInstruction) : '';

  switch (target) {
    case 'gemini-ts': {
      const geminiModel = modelId.startsWith('gemini') ? modelId : 'gemini-2.5-flash';
      return {
        target,
        filename: 'prompt-gemini.ts',
        language: 'typescript',
        code: `${savingsComment}
import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const prompt = \`${safePrompt}\`;

const response = await ai.models.generateContent({
  model: '${geminiModel}',
  contents: prompt,${safeSystem ? `\n  config: {\n    systemInstruction: \`${safeSystem}\`,\n  },` : ''}
});

console.log(response.text);
`,
      };
    }

    case 'openai-ts': {
      const openaiModel = modelId.startsWith('gpt') ? modelId : 'gpt-4.1';
      return {
        target,
        filename: 'prompt-openai.ts',
        language: 'typescript',
        code: `${savingsComment}
import OpenAI from 'openai';

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const response = await client.responses.create({
  model: '${openaiModel}',${safeSystem ? `\n  instructions: \`${safeSystem}\`,` : ''}
  input: \`${safePrompt}\`,
});

console.log(response.output_text);
`,
      };
    }

    case 'anthropic-ts': {
      const claudeModel = modelId.startsWith('claude') ? modelId : 'claude-sonnet-4-20250514';
      return {
        target,
        filename: 'prompt-anthropic.ts',
        language: 'typescript',
        code: `${savingsComment}
import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const message = await client.messages.create({
  model: '${claudeModel}',
  max_tokens: 1024,${safeSystem ? `\n  system: \`${safeSystem}\`,` : ''}
  messages: [
    { role: 'user', content: \`${safePrompt}\` },
  ],
});

console.log(message.content);
`,
      };
    }

    case 'fetch-js': {
      const geminiModel = modelId.startsWith('gemini') ? modelId : 'gemini-2.5-flash';
      return {
        target,
        filename: 'prompt-fetch.js',
        language: 'javascript',
        code: `${savingsComment}
const response = await fetch(
  'https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=' +
    process.env.GEMINI_API_KEY,
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({${safeSystem ? `\n      systemInstruction: { parts: [{ text: \`${safeSystem}\` }] },` : ''}
      contents: [
        { parts: [{ text: \`${safePrompt}\` }] },
      ],
    }),
  },
);

const data = await response.json();
console.log(data.candidates?.[0]?.content?.parts?.[0]?.text);
`,
      };
    }

    case 'curl': {
      const geminiModel = modelId.startsWith('gemini') ? modelId : 'gemini-2.5-flash';
      const bodyObj: Record<string, unknown> = {
        contents: [{ parts: [{ text: optimizedPrompt }] }],
      };
      if (systemInstruction) {
        bodyObj.systemInstruction = { parts: [{ text: systemInstruction }] };
      }
      const jsonBody = JSON.stringify(bodyObj, null, 2).replace(/'/g, "'\\''");
      return {
        target,
        filename: 'prompt-request.sh',
        language: 'bash',
        code: `# ${savingsComment.slice(3)}
curl -X POST "https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent" \\
  -H "Content-Type: application/json" \\
  -H "x-goog-api-key: $GEMINI_API_KEY" \\
  -d '${jsonBody}'
`,
      };
    }
  }
}
