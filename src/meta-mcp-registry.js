/**
 * Official Meta Remote MCP Servers & Client Connection Registry
 * Mirrors specifications from:
 *  - https://developers.facebook.com/documentation/mcp.md
 *  - https://developers.facebook.com/documentation/mcp/devtools-mcp.md
 *  - https://developers.facebook.com/documentation/mcp/whatsapp-business-tools-mcp.md
 *  - https://developers.facebook.com/documentation/mcp/connect-an-mcp-client.md
 */

const OFFICIAL_META_MCP_SERVERS = [
  {
    id: 'meta_social_technologies',
    name: 'Meta Social Technologies',
    former_name: 'Meta Developer Tools MCP',
    endpoint: 'https://mcp.facebook.com/devtools',
    transport: 'Streamable HTTP',
    auth: 'Meta developer account sign-in (OAuth + PKCE)',
    client_id_required: false,
    redirect_uri_required: false,
    status: 'Beta',
    supported_clients: [
      'Claude Code',
      'Claude Desktop',
      'ChatGPT',
      'Codex CLI',
      'Codex app',
      'Cursor app',
      'Cursor CLI'
    ],
    scopes: [
      { scope: 'Read', description: 'Read app config, App Review status, compliance, API usage/health, webhook topics & subscriptions.' },
      { scope: 'Manage', description: 'Read + create/update/delete webhook subscriptions, send test payloads, add permissions to App Review, create apps & add use cases.' },
      { scope: 'business_management (optional)', description: 'List Business Portfolios, link apps to portfolios, and create Business Portfolios.' }
    ],
    verification_tool: 'devtools_app_list',
    tools: [
      'devtools_discovery',
      'devtools_docs',
      'devtools_app_list',
      'devtools_app',
      'devtools_app_review',
      'devtools_app_review_manage',
      'devtools_compliance',
      'devtools_api_usage',
      'devtools_webhook_list',
      'devtools_webhook_manage',
      'devtools_webhook_test',
      'devtools_api_changelog',
      'devtools_skill_invocation',
      'devtools_feedback',
      'devtools_app_create',
      'devtools_app_use_cases',
      'devtools_app_use_cases_manage',
      'devtools_business_list',
      'devtools_business_create',
      'devtools_app_business_manage'
    ],
    docs_url: 'https://developers.facebook.com/documentation/mcp/devtools-mcp',
    local_doc_path: 'mcp/devtools-mcp.md'
  },
  {
    id: 'whatsapp_business_tools',
    name: 'WhatsApp Business Tools',
    endpoint: 'https://mcp.facebook.com/whatsapp_business_tools',
    transport: 'Streamable HTTP',
    auth: 'Meta developer account sign-in (OAuth + PKCE)',
    client_id_required: false,
    redirect_uri_required: false,
    status: 'Beta',
    supported_clients: [
      'Claude Code',
      'Claude Desktop',
      'ChatGPT',
      'Codex CLI',
      'Codex app'
    ],
    scopes: [
      { scope: 'business_management', description: 'Discover and act on businesses you administer selected during consent.' },
      { scope: 'whatsapp_business_management', description: 'Manage WhatsApp Business accounts, phone numbers, message templates, and webhooks.' },
      { scope: 'whatsapp_business_messaging', description: 'Send messages from your registered phone numbers.' }
    ],
    prerequisites: [
      'Admin access (MANAGE role) to the Meta business',
      'Admin access on a WhatsApp-enabled Meta app connected to that business',
      'Accepted WhatsApp Business Cloud API Terms of Service'
    ],
    verification_tool: 'whatsapp_biz_businesses',
    tools: [
      'whatsapp_biz_businesses',
      'whatsapp_biz_accounts',
      'whatsapp_biz_phone_numbers',
      'whatsapp_biz_add_phone_number',
      'whatsapp_biz_send_verification_code',
      'whatsapp_biz_verify_phone_number',
      'whatsapp_biz_register_phone_number',
      'whatsapp_biz_list_templates',
      'whatsapp_biz_get_template',
      'whatsapp_biz_create_template',
      'whatsapp_biz_update_template',
      'whatsapp_biz_delete_template',
      'whatsapp_biz_send_message',
      'whatsapp_biz_configure_webhooks',
      'whatsapp_biz_subscribe_webhook',
      'whatsapp_biz_configure_payments',
      'whatsapp_biz_verify_business',
      'whatsapp_biz_system_user_token'
    ],
    docs_url: 'https://developers.facebook.com/documentation/mcp/whatsapp-business-tools-mcp',
    local_doc_path: 'mcp/whatsapp-business-tools-mcp.md'
  },
  {
    id: 'meta_ads',
    name: 'Meta Ads',
    endpoint: 'https://mcp.facebook.com/ads',
    transport: 'Streamable HTTP',
    auth: 'OAuth (requires developer-provided Meta App ID depending on client setup)',
    client_id_required: true,
    status: 'Available',
    description: 'Manage Meta ads — analyze campaign performance, create/edit ads, campaigns, catalogs, signal health, experiments, and activity logs.',
    docs_url: 'https://developers.facebook.com/documentation/ads-commerce/ads-ai-connectors/ads-mcp-server/ads-mcp-server-overview',
    local_doc_path: 'mcp/mcp.md'
  }
];

const CLIENT_SETUP_SNIPPETS = {
  claude_code: {
    devtools: 'claude mcp add --transport http meta_devtools https://mcp.facebook.com/devtools',
    whatsapp: 'claude mcp add --transport http whatsapp_biz https://mcp.facebook.com/whatsapp_business_tools',
    login: 'claude mcp login <SERVER_ALIAS>',
    verify: 'claude mcp list'
  },
  codex_cli: {
    devtools: 'codex mcp add meta_devtools --url https://mcp.facebook.com/devtools',
    whatsapp: 'codex mcp add whatsapp_biz --url https://mcp.facebook.com/whatsapp_business_tools',
    login: 'codex mcp login <SERVER_ALIAS>',
    verify: 'codex mcp get <SERVER_ALIAS>'
  },
  cursor_mcp_json: {
    mcpServers: {
      meta_devtools: {
        type: 'streamable-http',
        url: 'https://mcp.facebook.com/devtools'
      }
    }
  }
};

function getMetaMcpServersInfo(filter = 'all') {
  const f = (filter || 'all').toLowerCase();
  const servers = f === 'all'
    ? OFFICIAL_META_MCP_SERVERS
    : OFFICIAL_META_MCP_SERVERS.filter((s) => s.id.includes(f) || s.name.toLowerCase().includes(f));

  return {
    overview_doc: 'https://developers.facebook.com/documentation/mcp',
    client_connect_doc: 'https://developers.facebook.com/documentation/mcp/connect-an-mcp-client',
    servers,
    client_setup_snippets: CLIENT_SETUP_SNIPPETS,
    note: 'Official Meta Remote MCP servers handle app/developer lifecycle & WhatsApp admin OAuth workflows remotely, while this local MCP server automates Facebook Pages, Instagram DMs, Growth Funnels, Reels/Carousels/Stories, Threads, and WhatsApp Cloud API directly via Graph API.'
  };
}

module.exports = {
  OFFICIAL_META_MCP_SERVERS,
  CLIENT_SETUP_SNIPPETS,
  getMetaMcpServersInfo
};
