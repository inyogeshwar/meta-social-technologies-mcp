/**
 * Offline Unit, Graph API v27.0 Config, Streamable HTTP & MCP Protocol Verification Suite (v5.1.0)
 * Runs with zero external dependencies or live API tokens required.
 */

const assert = require('assert');
const { spawn } = require('child_process');
const path = require('path');

const server = require('../server');
const srcServer = require('../src/server');
const { listDocFiles } = require('../src/docs-service');

async function runTests() {
  let passed = 0;
  function check(label, fn) {
    return Promise.resolve()
      .then(fn)
      .then(() => {
        passed++;
        console.log(`✅ ${label}`);
      })
      .catch((err) => {
        console.error(`❌ ${label}`);
        console.error(err);
        process.exitCode = 1;
      });
  }

  await check('Server version, Graph API v27.0 default, and tool count (75 unique tools)', () => {
    assert.strictEqual(server.SERVER_VERSION, '5.1.0');
    assert.strictEqual(server.DEFAULT_GRAPH_API_VERSION, 'v27.0');
    assert.strictEqual(server.getGraphApiVersion(), 'v27.0');
    assert.strictEqual(server.getGraphApiBase(), 'https://graph.facebook.com/v27.0');
    assert.strictEqual(server.TOOLS.length, 75);
    const names = new Set(server.TOOLS.map((t) => t.name));
    assert.strictEqual(names.size, server.TOOLS.length, 'Duplicate tool names detected');
    assert.strictEqual(srcServer.TOOLS.length, server.TOOLS.length, 'src/server.js out of sync');

    process.env.META_GRAPH_API_VERSION = '26.0';
    assert.strictEqual(server.getGraphApiVersion(), 'v26.0');
    assert.strictEqual(server.getGraphApiBase(), 'https://graph.facebook.com/v26.0');
    delete process.env.META_GRAPH_API_VERSION;
  });

  await check('Every tool in TOOLS has a handler in callTool (no "Unknown tool" stubs)', async () => {
    // Temporarily unset tokens so Graph/Threads/WhatsApp tools fail on missing env or validation, NEVER "Unknown tool"
    const saved = { ...process.env };
    delete process.env.FB_PAGE_ACCESS_TOKEN;
    delete process.env.FB_PAGE_ID;
    delete process.env.INSTAGRAM_ID;
    delete process.env.THREADS_ACCESS_TOKEN;
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    delete process.env.META_APP_ID;
    delete process.env.META_BUSINESS_ID;

    try {
      for (const tool of server.TOOLS) {
        const sampleArgs =
          tool.name === 'search_meta_docs' ? { query: 'webhooks' } :
          tool.name === 'read_meta_doc' ? { doc_path: 'mcp/mcp.md' } :
          tool.name === 'get_error_code_info' ? { code: 190 } :
          tool.name === 'moderate_comment' ? { comment_id: '1', action: 'hide' } :
          tool.name === 'manage_ice_breakers' ? { action: 'get' } :
          tool.name === 'manage_persistent_menu' ? { action: 'get' } :
          tool.name === 'manage_page_webhooks' ? { action: 'list' } :
          tool.name === 'whatsapp_manage_webhooks' ? { action: 'list' } :
          tool.name === 'whatsapp_send_message' ? { to: '15550101234', type: 'text', text: 'hi' } :
          tool.name === 'publish_instagram_carousel' ? { items: [{ url: 'https://a.com/1.jpg' }, { url: 'https://a.com/2.jpg' }] } :
          tool.name === 'publish_instagram_story' ? { image_url: 'https://a.com/1.jpg' } :
          tool.name === 'run_instagram_comment_growth_funnel' ? { keyword: 'guide', unlocked_content_text: 'hi' } :
          tool.name === 'send_quick_replies' ? { recipient_id: '1', message_text: 'hi', quick_replies: [{ title: 'Yes', payload: 'YES' }] } :
          tool.name === 'update_post_ai_disclosure' ? { post_id: '1_2', is_ai_generated: true } :
          { username: 'test', query: 'ai', hashtag_id: '1', user_id: '1', comment_id: '1', media_id: '1', container_id: '1', recipient_id: '1', message_id: '1', conversation_id: '1', thread_id: '1', text: 'hi', message: 'hi', name: 'tpl', category: 'UTILITY', language: 'en_US', components: [] };

        try {
          await server.callTool(tool.name, sampleArgs);
        } catch (err) {
          assert.ok(!err.message.startsWith('Unknown tool:'), `Tool ${tool.name} is missing a case handler in callTool!`);
        }
      }
    } finally {
      process.env = saved;
    }
  });

  await check('All 74+ mirrored Meta docs indexed (including 4 official MCP docs)', () => {
    const files = listDocFiles();
    assert.ok(files.length >= 74, `Expected >= 74 markdown docs, got ${files.length}`);
    assert.ok(files.includes('mcp/mcp.md'));
    assert.ok(files.includes('mcp/devtools-mcp.md'));
    assert.ok(files.includes('mcp/whatsapp-business-tools-mcp.md'));
    assert.ok(files.includes('mcp/connect-an-mcp-client.md'));
  });

  await check('search_meta_docs finds official MCP & IG docs cleanly', async () => {
    const out = JSON.parse(await server.callTool('search_meta_docs', { query: 'devtools_app_list', category: 'mcp' }));
    assert.ok(out.total_matches >= 1);
    assert.strictEqual(out.results[0].doc_path, 'mcp/devtools-mcp.md');
    assert.ok(!out.results[0].snippet.includes('&quot;'));
  });

  await check('read_meta_doc returns clean decoded Markdown and blocks path traversal', async () => {
    const doc = JSON.parse(await server.callTool('read_meta_doc', { doc_path: 'instagram-platform/instagram-graph-api/reference/error-codes.md', start_line: 1, max_lines: 40 }));
    assert.ok(doc.content.startsWith('# Instagram Platform error codes'));
    assert.ok(!doc.content.includes('<pre'));
    assert.ok(!doc.content.includes('&quot;'));
    await assert.rejects(
      () => server.callTool('read_meta_doc', { doc_path: '../../package.json' }),
      /Access denied/
    );
  });

  await check('get_error_code_info resolves exact, subcode-only, multi-match, and WhatsApp codes', async () => {
    const audioErr = JSON.parse(await server.callTool('get_error_code_info', { code: 100, subcode: 2018007 }));
    assert.strictEqual(audioErr.title, 'Invalid Direct Audio Format');

    const waErr = JSON.parse(await server.callTool('get_error_code_info', { code: 131047 }));
    assert.strictEqual(waErr.category, 'whatsapp');

    const subOnly = JSON.parse(await server.callTool('get_error_code_info', { code: 2207042 }));
    assert.strictEqual(subOnly.code, 9);

    const multi = JSON.parse(await server.callTool('get_error_code_info', { code: 100 }));
    assert.ok(Array.isArray(multi.matches) && multi.matches.length > 5);
  });

  await check('get_meta_mcp_servers_info returns all 4 Meta Remote MCP servers + agentic-tools plugins', async () => {
    const info = JSON.parse(await server.callTool('get_meta_mcp_servers_info', {}));
    assert.strictEqual(info.servers.length, 4);
    assert.ok(info.servers.some((s) => s.endpoint === 'https://mcp.meta.com/discovery'));
    assert.ok(info.servers.some((s) => s.endpoint === 'https://mcp.facebook.com/devtools'));
    assert.ok(info.servers.some((s) => s.endpoint === 'https://mcp.facebook.com/whatsapp_business_tools'));
    assert.ok(info.servers.some((s) => s.endpoint === 'https://mcp.facebook.com/ads'));
    assert.ok(info.agentic_tools_plugins && info.agentic_tools_plugins.plugins.length === 3);
  });

  await check('generate_ig_me_link encodes ref payload cleanly', async () => {
    const res = JSON.parse(await server.callTool('generate_ig_me_link', { ref_payload: 'free guide' }));
    assert.ok(res.ig_me_url.endsWith('?ref=free%20guide'));
  });

  await check('JSON-RPC handleJsonRpcRequest initialize, ping, tools/list, tools/call & errors', async () => {
    const init = await server.handleJsonRpcRequest({ jsonrpc: '2.0', id: 1, method: 'initialize' });
    assert.strictEqual(init.result.serverInfo.version, '5.1.0');

    const ping = await server.handleJsonRpcRequest({ jsonrpc: '2.0', id: 2, method: 'ping' });
    assert.deepStrictEqual(ping.result, {});

    const list = await server.handleJsonRpcRequest({ jsonrpc: '2.0', id: 3, method: 'tools/list' });
    assert.strictEqual(list.result.tools.length, 75);
    // TDQS / Glama schema quality gates: every tool exposes title, annotations, prop descriptions & strict inputSchema
    for (const tool of list.result.tools) {
      assert.ok(tool.title && tool.title.length >= 3, `Missing title on ${tool.name}`);
      assert.ok(tool.annotations && typeof tool.annotations.readOnlyHint === 'boolean', `Missing readOnlyHint on ${tool.name}`);
      assert.ok(typeof tool.annotations.destructiveHint === 'boolean', `Missing destructiveHint on ${tool.name}`);
      assert.ok(typeof tool.annotations.openWorldHint === 'boolean', `Missing openWorldHint on ${tool.name}`);
      assert.strictEqual(tool.inputSchema.additionalProperties, false, `Missing additionalProperties:false on ${tool.name}`);
      assert.ok(tool.description && tool.description.length >= 35, `Short description on ${tool.name}`);
      for (const [pk, pv] of Object.entries(tool.inputSchema.properties || {})) {
        assert.ok(pv.description && pv.description.length > 0, `Missing description on ${tool.name}.${pk}`);
      }
    }

    process.env.META_TOOLSETS = 'ads,facebook';
    const filtered = await server.handleJsonRpcRequest({ jsonrpc: '2.0', id: 33, method: 'tools/list' });
    assert.ok(filtered.result.tools.length > 0 && filtered.result.tools.length < 75, 'META_TOOLSETS should filter tools');
    assert.ok(filtered.result.tools.some((t) => t.name === 'list_ad_campaigns'));
    assert.ok(filtered.result.tools.some((t) => t.name === 'publish_facebook_reel'));
    delete process.env.META_TOOLSETS;

    const callOk = await server.handleJsonRpcRequest({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'get_error_code_info', arguments: { code: 190 } }
    });
    assert.ok(!callOk.result.isError);
    assert.ok(callOk.result.content[0].text.includes('Invalid / Expired Access Token'));

    const callErr = await server.handleJsonRpcRequest({
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: 'nonexistent_tool', arguments: {} }
    });
    assert.strictEqual(callErr.result.isError, true);

    const badMethod = await server.handleJsonRpcRequest({ jsonrpc: '2.0', id: 6, method: 'foo/bar' });
    assert.strictEqual(badMethod.error.code, -32601);
  });

  await check('Live stdio child process responds to initialize & tools/list', () => new Promise((resolve, reject) => {
    const serverPath = path.resolve(__dirname, '..', 'server.js');
    const child = spawn(process.execPath, [serverPath], { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
      const lines = stdout.trim().split('\n').filter(Boolean);
      if (lines.length >= 2) {
        child.kill();
      }
    });
    child.on('close', () => {
      try {
        const lines = stdout.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
        assert.strictEqual(lines[0].id, 1);
        assert.strictEqual(lines[0].result.serverInfo.version, '5.1.0');
        assert.strictEqual(lines[1].id, 2);
        assert.strictEqual(lines[1].result.tools.length, 75);
        resolve();
      } catch (e) {
        reject(e);
      }
    });
    child.on('error', reject);
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize' }) + '\n');
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }) + '\n');
    child.stdin.end();
  }));

  await check('Streamable HTTP transport (/health, /mcp initialize/tools/list/call & Bearer auth) for Dify', async () => {
    const httpServer = server.startHttpServer({ host: '127.0.0.1', port: 0, authToken: 'secret-test-token' });
    await new Promise((resolve) => httpServer.once('listening', resolve));
    const { port } = httpServer.address();
    const base = `http://127.0.0.1:${port}`;

    try {
      const health = await fetch(`${base}/health`).then((r) => r.json());
      assert.strictEqual(health.status, 'ok');
      assert.strictEqual(health.version, '5.1.0');
      assert.strictEqual(health.graph_api_version, 'v27.0');
      assert.strictEqual(health.tools_count, 75);

      const unauth = await fetch(`${base}/mcp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' })
      });
      assert.strictEqual(unauth.status, 401);

      const initRes = await fetch(`${base}/mcp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer secret-test-token' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize' })
      });
      assert.strictEqual(initRes.status, 200);
      const sessionId = initRes.headers.get('mcp-session-id');
      assert.ok(sessionId, 'Expected Mcp-Session-Id header');
      const initJson = await initRes.json();
      assert.strictEqual(initJson.result.serverInfo.version, '5.1.0');

      const listRes = await fetch(`${base}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer secret-test-token',
          'Mcp-Session-Id': sessionId
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
      }).then((r) => r.json());
      assert.strictEqual(listRes.result.tools.length, 75);
    } finally {
      await new Promise((resolve) => httpServer.close(resolve));
    }
  });

  console.log(`\n🎉 Unit test summary: ${passed} checks passed.`);
}

runTests();
