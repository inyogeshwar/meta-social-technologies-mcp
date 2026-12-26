/**
 * Zero-dependency Meta API & Official MCP Watcher
 * Checks Meta's public Discovery MCP server and Graph API docs status.
 * Safe to run in GitHub Actions (no secrets or user tokens required).
 */

async function callDiscovery(args) {
  const res = await fetch('https://mcp.meta.com/discovery', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream'
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'meta_discovery', arguments: args }
    })
  });
  if (!res.ok) {
    throw new Error(`Discovery MCP HTTP ${res.status}`);
  }
  const text = await res.text();
  const dataLine = text.split('\n').find((l) => l.startsWith('data: '));
  const payload = dataLine ? JSON.parse(dataLine.slice(6)) : JSON.parse(text);
  const inner = payload?.result?.content?.[0]?.text;
  return inner ? JSON.parse(inner) : payload;
}

async function main() {
  console.log('[meta-api-watch] Checking Meta Discovery MCP (https://mcp.meta.com/discovery)...');
  const servers = await callDiscovery({ action: 'list_mcp_servers' });
  console.log(
    '[meta-api-watch] Official Meta MCP servers:',
    JSON.stringify(servers?.list_mcp_servers?.servers?.map((s) => s.endpoint_url) || [])
  );

  const changelog = await callDiscovery({
    action: 'search_docs',
    query: 'graph api changelog v27 v28 release',
    max_results: 5
  });
  const titles = (changelog?.search_docs?.results || []).map((r) => `${r.title} -> ${r.url}`);
  console.log('[meta-api-watch] Recent Graph API / Changelog matches:');
  for (const t of titles) console.log('  -', t);
}

main().catch((err) => {
  console.error('[meta-api-watch] Failed:', err.message);
  process.exitCode = 1;
});
