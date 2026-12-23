# Official Meta Remote MCP Servers & Hybrid Architecture Guide

Meta provides **official Remote MCP servers** (Streamable HTTP + OAuth + PKCE) alongside which this local **`meta-social-technologies-mcp` v5.0** server runs. Together, they give your AI agent complete end-to-end coverage of Meta's developer platform.

---

## 1. Official Meta Remote MCP Servers

| Server | Endpoint | Transport & Auth | Primary Capabilities |
| :--- | :--- | :--- | :--- |
| **Meta Discovery MCP** | `https://mcp.meta.com/discovery` | Streamable HTTP, **No auth required** (public read-only) | `meta_discovery` (`search_docs`, `list_mcp_servers`), `meta_docs` (`full_document`). Search public Meta developer docs, discover official MCP servers, and read full Markdown pages without signing in. |
| **Meta Social Technologies MCP** *(formerly Meta Developer Tools MCP)* | `https://mcp.facebook.com/devtools` | Streamable HTTP, Meta OAuth (no Client ID required) | `devtools_*`: List/create apps, inspect settings/security, check App Review & add permissions, check compliance, monitor rate limits & deprecations, configure & test webhooks, manage Business Portfolios, search docs & API changelog. |
| **WhatsApp Business Tools MCP** | `https://mcp.facebook.com/whatsapp_business_tools` | Streamable HTTP, Meta OAuth (no Client ID required) | `whatsapp_biz_*`: Discover businesses & WABAs, onboard/verify/register phone numbers, create/update/delete templates, send messages, configure webhooks, payments, business verification, system user token deep link. |
| **Meta Ads MCP** | `https://mcp.facebook.com/ads` | Streamable HTTP, Meta OAuth (Client ID may be required) | Analyze Meta ad campaigns, create/edit ads, campaigns & catalogs, check signal health, run experiments & activity logs. |

Official Agent Skills & Plugin Marketplace:
- [`github.com/meta/agentic-tools`](https://github.com/meta/agentic-tools) — bundles 3 plugins:
  - `devtools` (15 skills including `app-review-prep`, `debug-webhooks`, `debug-access-token`, `debug-errors`, `compliance-check`, `api-health`, `app-health-check`, `app-setup`, `api-integration`, `webhook-setup`, `whatsapp-business-integration`, `mobile-app-signals-audit`, `search-docs`, `search-code-examples`, `marketing-messages/whatsapp-business-marketing-messages-max-price-setup`)
  - `discovery` (zero-auth `search-docs`, `search-code-examples`)
  - `ads-crossborder` (`account-opening`, `signal-doctor`)

Mirrored official Markdown specs in this repo:
- [`docs/meta-api-reference/mcp/mcp.md`](./meta-api-reference/mcp/mcp.md)
- [`docs/meta-api-reference/mcp/devtools-mcp.md`](./meta-api-reference/mcp/devtools-mcp.md)
- [`docs/meta-api-reference/mcp/whatsapp-business-tools-mcp.md`](./meta-api-reference/mcp/whatsapp-business-tools-mcp.md)
- [`docs/meta-api-reference/mcp/connect-an-mcp-client.md`](./meta-api-reference/mcp/connect-an-mcp-client.md)

---

## 2. Supported Clients & Quick Connection Commands

Meta's remote MCP servers use **OAuth 2.0 + PKCE** (public clients — never pass a client secret).

### Claude Code
```bash
claude mcp add --transport http meta_devtools https://mcp.facebook.com/devtools
claude mcp add --transport http whatsapp_biz https://mcp.facebook.com/whatsapp_business_tools
claude mcp login meta_devtools
claude mcp list
```

### Codex CLI / Codex App
```bash
codex mcp add meta_devtools --url https://mcp.facebook.com/devtools
codex mcp add whatsapp_biz --url https://mcp.facebook.com/whatsapp_business_tools
codex mcp login meta_devtools
codex mcp get meta_devtools
```

### Cursor (`~/.cursor/mcp.json` or `.cursor/mcp.json`)
```json
{
  "mcpServers": {
    "meta_devtools": {
      "type": "streamable-http",
      "url": "https://mcp.facebook.com/devtools"
    }
  }
}
```
*(Note: As of Meta's beta docs, Cursor is supported on Meta Social Technologies MCP; WhatsApp Business Tools MCP supports Claude Code, Claude Desktop, ChatGPT, Codex CLI, and Codex app.)*

### ChatGPT (Developer Mode)
1. **Settings** → **Connectors** → **Advanced settings** → Enable **Developer mode**.
2. Create a connector with Server Name (`Meta Social Technologies` or `WhatsApp Business Tools`), URL, and **OAuth** auth.

---

## 3. Remote Meta MCP vs. Local `meta-social-technologies-mcp` v5.0

| Capability | Official Remote Meta MCP | Local `meta-social-technologies-mcp` (This Repo) |
| :--- | :--- | :--- |
| **App Creation, App Review & Compliance** | ✅ Full (`devtools_app_create`, `devtools_app_review_manage`, `devtools_compliance`) | 🔍 Token/App/Page Webhook inspection (`debug_access_token`, `get_app_details`, `manage_page_webhooks`) |
| **Facebook Page & Instagram Feed/Reels/Stories/Carousels** | ❌ Not included | ✅ Full publishing + container polling + trial reels + AI disclosure |
| **Instagram Direct Messaging, Voice Notes, Reactions & Growth Funnels** | ❌ Not included | ✅ Full ManyChat-style comment-to-DM follow gate, quick replies, carousels, `❤️` reactions |
| **Business Discovery & Hashtag Research** | ❌ Not included | ✅ Full (`discover_business_profile`, hashtag search, top/recent media, 7-day quota check) |
| **Threads API Studio** | ❌ Not included | ✅ Full (`publish_threads_post`, replies, insights) |
| **WhatsApp Cloud API (Templates, Messaging, Phone Numbers, Webhooks)** | ✅ Full (`whatsapp_biz_*`) | ✅ Direct Graph API v26.0 execution (`whatsapp_*` tools) for any client including Antigravity |
| **Offline Meta Documentation & Error Resolver** | 🌐 Online (`devtools_discovery`, `devtools_docs`) | ✅ Instant offline search across 74+ official Markdown docs (`search_meta_docs`, `read_meta_doc`, `get_error_code_info`) |

---

## 4. Connecting Dify, n8n & Remote AI Platforms (Streamable HTTP Mode)

In addition to `stdio` (Antigravity, Claude Desktop, Cursor, Codex), this local server also runs as a **Streamable HTTP** MCP server so **Dify**, **n8n**, and other HTTP-only AI orchestrators can connect directly:

```bash
# Set env vars (FB_PAGE_ACCESS_TOKEN, FB_PAGE_ID, INSTAGRAM_ID, etc.) and optional security token:
set MCP_HTTP_TOKEN=your_strong_secret_token
set MCP_HOST=127.0.0.1
set MCP_PORT=3456
npm run start:http
```

- **MCP Endpoint**: `http://127.0.0.1:3456/mcp` (or your reverse-proxied HTTPS URL for cloud Dify)
- **Health Check**: `GET http://127.0.0.1:3456/health`
- **Auth Header** *(when `MCP_HTTP_TOKEN` is set)*: `Authorization: Bearer <MCP_HTTP_TOKEN>`
- **Graph API Version**: Defaults to **`v27.0`** (override anytime with `META_GRAPH_API_VERSION=v26.0`).

---

## 5. Security Best Practices (from Meta Docs)
- Grant **Read** scope unless **Manage** is required.
- Use separate Meta apps for **dev** and **prod**.
- Review & revoke connected integrations in Facebook **Settings → Your Activity → Business Integrations**.
- Watch for **prompt injection** in untrusted webhook payloads, comments, or DMs before executing write tools.
