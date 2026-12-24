import type {
  LoopIteration,
  OptimizationOptions,
  OverrideAction,
  TraceStep,
} from '../types.js';
import { estimateTokens } from './tokenizer.js';
import { extractProtectedElements } from './protection.js';
import { applyTrieFillerRemoval } from './trie.js';
import { applyCodeCompression } from './codeCompressor.js';
import { applyFewShotPruning } from './fewShotPruner.js';
import { applyTextRankPruning, buildSentenceGraph } from './textRank.js';
import { evaluateSemanticRetention } from './semanticRetention.js';

export interface WhitespaceFoldResult {
  text: string;
  removedBytes: number;
}

/**
 * Safe whitespace & redundancy folding outside fenced code blocks.
 */
export function applyWhitespaceFolding(input: string): WhitespaceFoldResult {
  const parts: string[] = [];
  const fenceRegex = /```[\s\S]*?```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  const foldProse = (s: string) =>
    s
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+$/gm, '')
      .replace(/([^\n])[ \t]{2,}/g, '$1 ')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/^[ \t]+$/gm, '');

  while ((match = fenceRegex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      parts.push(foldProse(input.slice(lastIndex, match.index)));
    }
    parts.push(match[0]);
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < input.length) {
    parts.push(foldProse(input.slice(lastIndex)));
  }

  const folded = parts.join('').trim();
  return {
    text: folded,
    removedBytes: Math.max(0, input.length - folded.length),
  };
}

interface CandidateAction {
  key: TraceStep['technique'];
  label: string;
  planReason: string;
  enabled: boolean;
  execute: (current: string) => {
    text: string;
    description: string;
    highlights: TraceStep['diffHighlights'];
    metadata: Record<string, unknown>;
  };
}

export interface LoopOptimizationOutput {
  optimizedPrompt: string;
  steps: TraceStep[];
  loopHistory: LoopIteration[];
}

export const TECHNIQUE_LABELS: Record<string, string> = {
  trie_filler_removal: 'Trie Filler Phrase Removal',
  code_compression: 'Code-Aware Compression',
  few_shot_pruning: 'Few-Shot Example Pruning',
  textrank_pruning: 'TextRank Sentence Pruning',
  whitespace_folding: 'Whitespace & Structure Folding',
  sentence_override: 'Manual Graph Overrides',
  gemini_distillation: 'Gemini Distillation',
};

/**
 * Bounded Plan → Act → Observe → Reflect optimization loop.
 * Evaluates retention after each step and automatically rolls back harmful transforms.
 */
export function runBoundedLoopOptimizer(
  originalPrompt: string,
  options: OptimizationOptions,
  _manualOverrides: Record<string, OverrideAction>,
  disabledTechniques: Set<string>,
): LoopOptimizationOutput {
  const originalTokens = estimateTokens(originalPrompt).count;
  const targetTokens = Math.max(
    1,
    Math.round(originalTokens * (1 - options.targetReductionPct / 100)),
  );

  let current = originalPrompt;
  let currentTokens = originalTokens;
  const steps: TraceStep[] = [];
  const loopHistory: LoopIteration[] = [];
  const tried = new Set<string>();

  const buildCandidates = (): CandidateAction[] => [
    {
      key: 'trie_filler_removal',
      label: 'Trie Filler Phrase Removal',
      planReason: 'Low-risk lexical pass strips politeness padding, hedges, and verbose transitions.',
      enabled: options.enableTrieFillers && !disabledTechniques.has('trie_filler_removal'),
      execute: (text) => {
        const prot = extractProtectedElements(text);
        const res = applyTrieFillerRemoval(text, prot.protectedForTrie, options.aggressiveness);
        return {
          text: res.text,
          description: `Matched ${res.trieStats.matchesApplied} filler phrase(s) across ${res.trieStats.rulesLoaded} Trie rules (${res.trieStats.nodeCount} nodes).`,
          highlights: res.highlights,
          metadata: { trieStats: res.trieStats },
        };
      },
    },
    {
      key: 'code_compression',
      label: 'Code-Aware Compression',
      planReason: 'Strips redundant comments & blank lines inside code blocks and minifies JSON without altering logic.',
      enabled:
        options.enableCodeCompression &&
        !disabledTechniques.has('code_compression') &&
        /```[\s\S]*?```/.test(current),
      execute: (text) => {
        const res = applyCodeCompression(text, options.aggressiveness);
        return {
          text: res.text,
          description: `Compressed ${res.blocksCompressed}/${res.blocksFound} code block(s) (comments removed: ${res.commentsRemoved}, JSON minified: ${res.jsonMinified}).`,
          highlights: res.highlights,
          metadata: {
            blocksFound: res.blocksFound,
            blocksCompressed: res.blocksCompressed,
            commentsRemoved: res.commentsRemoved,
            jsonMinified: res.jsonMinified,
          },
        };
      },
    },
    {
      key: 'few_shot_pruning',
      label: 'Few-Shot Example Pruning',
      planReason: 'Removes redundant/duplicate examples while keeping diverse, high-density anchors.',
      enabled: options.enableFewShotPruning && !disabledTechniques.has('few_shot_pruning'),
      execute: (text) => {
        const res = applyFewShotPruning(
          text,
          options.maxFewShotExamples,
          options.fewShotSimilarityThreshold,
        );
        return {
          text: res.text,
          description:
            res.prunedExamples > 0
              ? `Kept ${res.keptExamples} of ${res.totalExamples} detected examples (pruned ${res.prunedExamples}).`
              : `Analyzed ${res.totalExamples} detected example(s); none exceeded redundancy threshold.`,
          highlights: res.highlights,
          metadata: {
            totalExamples: res.totalExamples,
            keptExamples: res.keptExamples,
            prunedExamples: res.prunedExamples,
            details: res.details,
          },
        };
      },
    },
    {
      key: 'textrank_pruning',
      label: 'TextRank Sentence Pruning',
      planReason: 'Uses PageRank centrality to prune low-importance non-critical sentences.',
      enabled: options.enableTextRankPruning && !disabledTechniques.has('textrank_pruning'),
      execute: (text) => {
        // Run TextRank on the current intermediate text without original-index overrides;
        // explicit manual overrides are enforced cleanly against originalGraph in pipeline.ts.
        const graph = buildSentenceGraph(text, {}, options.aggressiveness);
        const res = applyTextRankPruning(text, graph, true);
        return {
          text: res.text,
          description:
            res.removedNodes.length > 0
              ? `Pruned ${res.removedNodes.length} low-rank sentence(s) via PageRank (${graph.iterations} iterations).`
              : `All ${graph.nodes.length} sentence(s) were preserved as critical or above threshold.`,
          highlights: res.removedNodes.map((node) => ({
            kind: 'removed' as const,
            original: node.text.slice(0, 140) + (node.text.length > 140 ? '…' : ''),
            replacement: '',
            reason: `TextRank score ${Math.round(node.score * 100)}% (${node.role})`,
          })),
          metadata: {
            iterations: graph.iterations,
            removedCount: res.removedNodes.length,
            keptCount: res.keptNodes.length,
          },
        };
      },
    },
    {
      key: 'whitespace_folding',
      label: 'Whitespace & Structure Folding',
      planReason: 'Folds repeated blank lines, trailing spaces, and extra prose spacing outside code fences.',
      enabled: options.enableWhitespaceFolding && !disabledTechniques.has('whitespace_folding'),
      execute: (text) => {
        const res = applyWhitespaceFolding(text);
        return {
          text: res.text,
          description: `Folded ${res.removedBytes} redundant whitespace character(s) outside code blocks.`,
          highlights:
            res.removedBytes > 0
              ? [
                  {
                    kind: 'removed',
                    original: `${res.removedBytes} whitespace chars`,
                    replacement: '',
                    reason: 'Collapsed repeated spaces/newlines',
                  },
                ]
              : [],
          metadata: { removedBytes: res.removedBytes },
        };
      },
    },
  ];

  const maxIter = options.useLoopOptimizer ? options.maxLoopIterations : 8;

  for (let iter = 1; iter <= maxIter; iter++) {
    const candidates = buildCandidates().filter((c) => c.enabled && !tried.has(c.key));
    if (candidates.length === 0) {
      break;
    }

    // Stop early in loop mode once target is achieved (after running high-signal first pass)
    if (options.useLoopOptimizer && iter > 2 && currentTokens <= targetTokens) {
      loopHistory.push({
        iteration: iter,
        plan: {
          candidate: 'none',
          reason: `Target token budget reached (${currentTokens} ≤ ${targetTokens} tokens).`,
          currentTokens,
          targetTokens,
        },
        act: {
          technique: 'none',
          attempted: false,
          tokensBefore: currentTokens,
          tokensAfter: currentTokens,
          summary: 'No further transformation needed.',
        },
        observe: {
          tokensDelta: 0,
          reductionPct: Math.round(((originalTokens - currentTokens) / Math.max(1, originalTokens)) * 1000) / 10,
          retentionScore: evaluateSemanticRetention(originalPrompt, current).score,
          retentionStatus: evaluateSemanticRetention(originalPrompt, current).status,
        },
        reflect: {
          decision: 'stop',
          reason: 'Optimization target met cleanly.',
        },
      });
      break;
    }

    const chosen = candidates[0];
    tried.add(chosen.key);

    // ACT
    const actResult = chosen.execute(current);
    const nextTokens = estimateTokens(actResult.text).count;
    const delta = currentTokens - nextTokens; // positive = saved tokens

    // OBSERVE
    const retention = evaluateSemanticRetention(originalPrompt, actResult.text);
    const cumulativeReductionPct =
      Math.round(((originalTokens - nextTokens) / Math.max(1, originalTokens)) * 1000) / 10;

    // REFLECT
    let decision: LoopIteration['reflect']['decision'] = 'commit';
    let reflectReason = '';

    if (actResult.text === current || delta < 0) {
      decision = 'rollback';
      reflectReason =
        delta < 0
          ? `Increased token count by ${Math.abs(delta)} tokens — discarded.`
          : 'Produced no change — skipped.';
    } else if (
      options.useLoopOptimizer &&
      retention.score < options.minRetentionScore &&
      chosen.key !== 'trie_filler_removal' &&
      chosen.key !== 'whitespace_folding' &&
      chosen.key !== 'code_compression'
    ) {
      decision = 'rollback';
      reflectReason = `Retention dropped to ${retention.score}/100 (below floor ${options.minRetentionScore}) — rolled back to protect meaning.`;
    } else if (delta === 0 && actResult.text !== current) {
      decision = 'commit';
      reflectReason = `Cleaned formatting with ${retention.score}/100 semantic retention (0 token delta).`;
    } else {
      decision = 'commit';
      reflectReason = `Saved ${delta} token(s) while maintaining ${retention.score}/100 retention.`;
    }

    loopHistory.push({
      iteration: iter,
      plan: {
        candidate: chosen.label,
        reason: chosen.planReason,
        currentTokens,
        targetTokens,
      },
      act: {
        technique: chosen.key,
        attempted: true,
        tokensBefore: currentTokens,
        tokensAfter: nextTokens,
        summary: actResult.description,
      },
      observe: {
        tokensDelta: delta,
        reductionPct: cumulativeReductionPct,
        retentionScore: retention.score,
        retentionStatus: retention.status,
      },
      reflect: {
        decision,
        reason: reflectReason,
      },
    });

    if (decision === 'commit' && (actResult.text !== current || actResult.highlights.length > 0)) {
      steps.push({
        orderIndex: steps.length,
        phase: options.useLoopOptimizer ? 'act' : 'direct',
        technique: chosen.key,
        label: chosen.label,
        description: actResult.description,
        applied: true,
        reversible: true,
        tokensBefore: currentTokens,
        tokensAfter: nextTokens,
        tokensDelta: delta,
        beforeText: current,
        afterText: actResult.text,
        diffHighlights: actResult.highlights,
        metadata: { ...actResult.metadata, retentionScore: retention.score, iteration: iter },
      });
      current = actResult.text;
      currentTokens = nextTokens;
    } else if (decision === 'rollback' && delta > 0) {
      // Record rolled-back step visibly in trace so user sees why the loop protected meaning
      steps.push({
        orderIndex: steps.length,
        phase: 'reflect',
        technique: chosen.key,
        label: `${chosen.label} (Rolled Back)`,
        description: reflectReason,
        applied: false,
        reversible: true,
        tokensBefore: currentTokens,
        tokensAfter: nextTokens,
        tokensDelta: 0,
        beforeText: current,
        afterText: actResult.text,
        diffHighlights: actResult.highlights,
        metadata: { ...actResult.metadata, rolledBack: true, retentionScore: retention.score },
      });
    }
  }

  return {
    optimizedPrompt: current,
    steps,
    loopHistory,
  };
}
