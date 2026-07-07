import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';

function toToolResult(data: unknown): CallToolResult {
  return {
    content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
  };
}

function toErrorResult(err: unknown): CallToolResult {
  const message = err instanceof Error ? err.message : String(err);
  return {
    isError: true,
    content: [{ type: 'text', text: message }],
  };
}

/** Runs a tool body, converting its resolved value or thrown error into an MCP CallToolResult. */
export async function handle(fn: () => Promise<unknown>): Promise<CallToolResult> {
  try {
    return toToolResult(await fn());
  } catch (err) {
    return toErrorResult(err);
  }
}
