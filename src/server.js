/**
 * Canonical re-export / entrypoint for src/server.js
 * Keeps legacy paths pointing to src/server.js synchronized with root server.js (v5.1.0).
 */

const server = require('../server.js');

if (require.main === module) {
  const useHttp = process.argv.includes('--http') || (process.env.MCP_TRANSPORT || '').toLowerCase() === 'http';
  if (useHttp) {
    server.startHttpServer();
  } else {
    server.startStdioServer();
  }
}

module.exports = server;
