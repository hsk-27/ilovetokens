export interface SamplePrompt {
  id: string;
  title: string;
  badge: string;
  content: string;
}

export const SAMPLE_PROMPTS: SamplePrompt[] = [
  {
    id: 'ts-review',
    title: 'TypeScript Code Review',
    badge: 'Code + Fillers',
    content: `I would really appreciate it if you could please act as a senior TypeScript code reviewer. It is very important to note that you must carefully inspect the snippet below in order to identify security flaws, race conditions, and type safety bugs.

Please keep in mind that you should NEVER suggest rewriting unrelated files, and you MUST return strictly valid JSON with keys "severity", "line", "issue", and "fix". Maximum 5 findings.

By the way, our engineering team meets every Tuesday morning to celebrate shipping milestones, and everyone really enjoys coffee before standup. Needless to say, quality matters at this point in time!

\`\`\`ts
// Helper function to validate bearer token header
// Returns true if the header looks valid
export function verifyToken(header?: string): boolean {
  // Check if header is missing
  if (!header) {
    return false;
  }

  // Extract the raw token value after Bearer prefix
  const parts = header.split(' ');
  // IMPORTANT: must have exactly 2 parts
  if (parts.length !== 2) return false;

  // Return comparison result
  return parts[0] === 'Bearer' && parts[1].length >= 16;
}
\`\`\`

Thank you so much in advance for your help!`,
  },
  {
    id: 'few-shot-tickets',
    title: 'Few-Shot Ticket Router',
    badge: 'Few-Shot Pruning',
    content: `Could you please kindly extract structured fields from customer support tickets in order to route them accurately? It is important to note that you must ALWAYS output valid JSON matching {"priority": "low|medium|high", "team": string, "sla_hours": number}. Do not include markdown prose outside JSON.

Example 1:
Input: "Production API returns 502 errors for all enterprise customers since 10 minutes ago."
Output: {"priority": "high", "team": "platform", "sla_hours": 1}

Example 2:
Input: "Production API returns 502 errors for all billing customers since 15 minutes ago."
Output: {"priority": "high", "team": "platform", "sla_hours": 1}

Example 3:
Input: "Production API returns 503 errors for all enterprise users since 12 minutes ago."
Output: {"priority": "high", "team": "platform", "sla_hours": 1}

Example 4:
Input: "How do I update my invoice PDF logo in the account settings page?"
Output: {"priority": "low", "team": "billing", "sla_hours": 48}

Please make sure to return only JSON, at most 120 tokens, and thank you in advance!`,
  },
  {
    id: 'sql-audit',
    title: 'SQL Performance Audit',
    badge: 'SQL + Constraints',
    content: `I hope you are doing well! I need you to please analyze the following PostgreSQL query for performance issues due to the fact that our checkout endpoint is exceeding 250ms p95 latency.

You must ALWAYS check for missing composite indexes, sequential scans, and N+1 subquery risks. Never drop existing columns or suggest disabling foreign keys. Format your output as a Markdown table with at least 3 concrete recommendations.

\`\`\`sql
-- Fetch recent paid orders for a customer dashboard
-- Last updated by platform team
SELECT o.id, o.total_cents, o.created_at
FROM orders o
-- Filter only settled orders from last 90 days
WHERE o.customer_id = $1
  AND o.status = 'paid'
  AND o.created_at >= NOW() - INTERVAL '90 days'
ORDER BY o.created_at DESC
LIMIT 50;
\`\`\`

Also, if you would not mind, keep each recommendation under 25 words. Thanks in advance!`,
  },
];
