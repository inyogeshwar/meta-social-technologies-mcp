/**
 * Offline Unit & MCP Protocol Verification Suite for Meta Social Technologies MCP v5.0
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

  await check('Server version and tool count (63 tools, unique names)', () => {
    assert.strictEqual(server.SERVER_VERSION, '5.0.0');
    assert.strictEqual(server.TOOLS.length, 63);
    const names = new Set(server.TOOLS.map((t) => t.name));
    assert.strictEqual(names.size, server.TOOLS.length, 'Duplicate tool names detected');
    assert.strictEqual(srcServer.TOOLS.length, server.TOOLS.length, 'src/server.js out of sync');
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

  await check('get_meta_mcp_servers_info returns all 3 Meta Remote MCP servers', async () => {
    const info = JSON.parse(await server.callTool('get_meta_mcp_servers_info', {}));
    assert.strictEqual(info.servers.length, 3);
    assert.ok(info.servers.some((s) => s.endpoint === 'https://mcp.facebook.com/devtools'));
    assert.ok(info.servers.some((s) => s.endpoint === 'https://mcp.facebook.com/whatsapp_business_tools'));
    assert.ok(info.servers.some((s) => s.endpoint === 'https://mcp.facebook.com/ads'));
  });

  await check('generate_ig_me_link encodes ref payload cleanly', async () => {
    const res = JSON.parse(await server.callTool('generate_ig_me_link', { ref_payload: 'free guide' }));
    assert.ok(res.ig_me_url.endsWith('?ref=free%20guide'));
  });

  await check('JSON-RPC handleJsonRpcRequest initialize, ping, tools/list, tools/call & errors', async () => {
    const init = await server.handleJsonRpcRequest({ jsonrpc: '2.0', id: 1, method: 'initialize' });
    assert.strictEqual(init.result.serverInfo.version, '5.0.0');

    const ping = await server.handleJsonRpcRequest({ jsonrpc: '2.0', id: 2, method: 'ping' });
    assert.deepStrictEqual(ping.result, {});

    const list = await server.handleJsonRpcRequest({ jsonrpc: '2.0', id: 3, method: 'tools/list' });
    assert.strictEqual(list.result.tools.length, 63);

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
        assert.strictEqual(lines[0].result.serverInfo.version, '5.0.0');
        assert.strictEqual(lines[1].id, 2);
        assert.strictEqual(lines[1].result.tools.length, 63);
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

  console.log(`\n🎉 Unit test summary: ${passed} checks passed.`);
}

runTests();
