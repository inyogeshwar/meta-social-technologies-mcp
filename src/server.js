/**
 * Canonical re-export / entrypoint for src/server.js
 * Keeps legacy paths pointing to src/server.js synchronized with root server.js (v5.0.0).
 */

const server = require('../server.js');

if (require.main === module) {
  server.startStdioServer();
}

module.exports = server;
