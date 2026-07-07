#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { loadConfig } from './config.js';
import { SynologyClient } from './synology/client.js';
import { registerAllTools } from './tools/index.js';

async function main() {
  const config = loadConfig();
  const client = new SynologyClient(config);

  const server = new McpServer({ name: 'nas-mcp-server', version: '0.1.0' });
  registerAllTools(server, client, config.maxInlineDownloadBytes);

  const shutdown = async () => {
    await client.logout();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Synology NAS MCP server running on stdio');
}

main().catch((err) => {
  console.error('Fatal error starting Synology NAS MCP server:', err);
  process.exit(1);
});
