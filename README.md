<p align="center">
  <img src="assets/icon.png" width="92" height="92" alt="Meta Social Technologies MCP Logo" style="border-radius: 20px;" />
</p>

# Meta Social Technologies MCP Server & Automation Suite v5.1

[![Node.js](https://img.shields.io/badge/Node.js-18%2B-brightgreen.svg)](https://nodejs.org/)
[![MCP](https://img.shields.io/badge/Model_Context_Protocol-1.0-blue.svg)](https://modelcontextprotocol.io/)
[![Meta Graph API](https://img.shields.io/badge/Meta_Graph_API-v27.0-0668E1.svg)](https://developers.facebook.com/)
[![Meta Social Technologies MCP Server MCP server – quality and maintenance score on Glama](https://glama.ai/mcp/servers/inyogeshwar/meta-social-technologies-mcp/badges/score.svg)](https://glama.ai/mcp/servers/inyogeshwar/meta-social-technologies-mcp)
[![TDQS Score](https://img.shields.io/badge/TDQS-Tier_A_(3.5%2F5.0)-fc4c02.svg)](https://tdqs.dev/reports/r7fm926v1b)
[![Tools](https://img.shields.io/badge/Tools-75_Unique-black.svg)](#)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Author](https://img.shields.io/badge/Created_by-Yogeshwar_Kumar-orange.svg)](https://github.com/inyogeshwar)

> An enterprise-grade **Model Context Protocol (MCP)** server (Stdio + Streamable HTTP for **Antigravity, Claude, Cursor, Codex, Dify, n8n**) and AI automation suite for **Facebook Pages**, **Instagram Business/Creator accounts**, **Threads**, **WhatsApp Business Cloud API**, **Meta App/Token Diagnostics**, and **Offline Meta Developer Docs**.
> Powered by **Meta Graph API v27.0** (configurable via `META_GRAPH_API_VERSION`). Zero external npm dependencies — pure Node.js 18+.

<p align="center">
  <a href="https://glama.ai/mcp/servers/inyogeshwar/meta-social-technologies-mcp">
    <img src="https://glama.ai/mcp/servers/inyogeshwar/meta-social-technologies-mcp/badges/card.svg" alt="Meta Social Technologies MCP Server MCP server – quality and maintenance score on Glama" />
  </a>
</p>

---

## 👨‍💻 Author & Attribution

- **Developer**: Yogeshwar Kumar
- **GitHub**: [@inyogeshwar](https://github.com/inyogeshwar)
- **Target Platforms**: Facebook Pages, Instagram Professional Accounts, Threads Profiles & WhatsApp Cloud API
- **Official Docs Mirror**: Complete offline archive of **74 official Meta Markdown guides** (including Meta's Official Remote MCP specs) in [`docs/meta-api-reference/`](./docs/meta-api-reference/)

---

## 🆕 What's New in v5.1 / v5.0

- **75 Enterprise Tools + TDQS Tier A (`3.5/5.0`) & Glama Schema Compliance**: Every tool exposes a human-readable `title`, MCP behavioral `annotations` (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`), `100%` parameter descriptions, and strict `additionalProperties: false` ([TDQS Report](https://tdqs.dev/reports/r7fm926v1b) · [Glama Schema](https://glama.ai/mcp/servers/inyogeshwar/meta-social-technologies-mcp/schema)).
- **`META_TOOLSETS` Filtering**: Set `META_TOOLSETS=instagram,facebook,whatsapp` (or `threads`, `ads`, `docs`) to keep LLM context compact and fast.
- **Facebook Live, Video, Stories, Reels & Post Management**: `create_facebook_live_video`, `end_facebook_live_video`, `publish_facebook_video`, `publish_facebook_photo_story`, `publish_facebook_reel`, and `delete_facebook_post`.
- **Meta Ads & Conversions API (CAPI) Toolset**: `list_ad_accounts`, `list_ad_campaigns`, `get_ad_insights`, `search_ad_targeting`, and `send_capi_event`.
- **Meta Discovery MCP & `meta/agentic-tools` Sync**: Registry includes zero-auth [`https://mcp.meta.com/discovery`](https://mcp.meta.com/discovery), `devtools`, `whatsapp_business_tools`, and `ads`, plus weekly [Meta API Watch CI](.github/workflows/meta-api-watch.yml).
- **Interactive Product Showcase & Custom Logo**: [`docs/index.html`](docs/index.html) ([Live via GitHub Pages](https://inyogeshwar.github.io/meta-social-technologies-mcp/)) + `assets/icon.png`.
- **Meta Graph API v27.0 (Latest)** + `META_GRAPH_API_VERSION` env override + new `update_post_ai_disclosure` tool (`is_ai_generated` toggle on existing Facebook posts).
- **Universal Transport for Dify, n8n & Remote AI Agents**: Run `npm run start:http` (`node server.js --http`) to expose a **Streamable HTTP** MCP endpoint (`http://127.0.0.1:3456/mcp`, `GET /health`, optional `MCP_HTTP_TOKEN` Bearer auth) alongside default **stdio** transport.
- **All 10 Previously Unwired v4.0 Tools Fixed & Implemented**: `discover_business_profile`, `search_instagram_hashtag`, `get_hashtag_top_media`, `get_hashtag_recent_media`, `get_content_publishing_limit`, `moderate_comment`, `get_instagram_stories`, `get_media_children`, `publish_instagram_carousel`, and `get_error_code_info` now execute cleanly end-to-end.
- **Official Meta Remote MCP Docs & Registry**: Mirrored [`mcp.md`](docs/meta-api-reference/mcp/mcp.md), [`devtools-mcp.md`](docs/meta-api-reference/mcp/devtools-mcp.md), [`whatsapp-business-tools-mcp.md`](docs/meta-api-reference/mcp/whatsapp-business-tools-mcp.md), and [`connect-an-mcp-client.md`](docs/meta-api-reference/mcp/connect-an-mcp-client.md), plus new `get_meta_mcp_servers_info` tool and [Official Meta MCP Guide](docs/META_OFFICIAL_MCP_GUIDE.md).
- **Offline Meta Docs Search & Reader**: `search_meta_docs` & `read_meta_doc` index all 74 official Meta Markdown guides locally with zero API tokens required.
- **WhatsApp Business Cloud API Suite (7 Tools)**: List WABAs, list phone numbers, list/create/delete message templates, send text/template/media messages, and manage WABA webhooks.
- **Meta App, Token & Webhook Diagnostics (3 Tools)**: `debug_access_token`, `get_app_details`, and `manage_page_webhooks`.
- **Instagram Publishing Upgrades**: Container status polling (`waitForContainerFinished`, `get_container_status`), Stories (`publish_instagram_story`), Trial Reels (`trial_graduation_strategy`), `alt_text`, `@mentions` & tags (`get_instagram_tags_and_mentions`, `reply_to_mention`), and `get_recently_searched_hashtags`.

---

## ⚡ Core Capabilities (64 Enterprise Tools)

1. 📚 **Offline Meta Docs, Error Resolver & Official MCP Registry (4 Tools)** *(Works offline without tokens)*:
   - `search_meta_docs`, `read_meta_doc`, `get_error_code_info`, `get_meta_mcp_servers_info`
2. 🔍 **Business Discovery, Hashtags & Quotas (6 Tools)**:
   - `discover_business_profile`, `search_instagram_hashtag`, `get_hashtag_top_media`, `get_hashtag_recent_media`, `get_recently_searched_hashtags`, `get_content_publishing_limit`
3. 👤 **Profile & Account (3 Tools)**:
   - `get_page_profile`, `get_instagram_profile`, `get_user_profile`
4. 📢 **Publishing, Containers & Media Inspection (12 Tools)**:
   - `publish_facebook_post`, `publish_facebook_photo`, `publish_instagram_photo`, `publish_instagram_reel`, `publish_instagram_carousel`, `publish_instagram_story`, `get_container_status`, `get_facebook_posts`, `get_instagram_media`, `get_instagram_stories`, `get_media_children`, `update_post_ai_disclosure`
5. 🛡️ **Comments, Mentions & Moderation (6 Tools)**:
   - `get_media_comments`, `reply_to_comment`, `like_comment`, `moderate_comment`, `get_instagram_tags_and_mentions`, `reply_to_mention`
6. 💬 **Direct Messaging, Reactions & Growth Funnel (11 Tools)**:
   - `send_instagram_private_reply`, `send_instagram_dm`, `react_to_message`, `check_user_follows_account`, `run_instagram_comment_growth_funnel`, `send_sender_action`, `send_quick_replies`, `send_button_template`, `send_generic_template`, `send_human_agent_message`, `upload_reusable_attachment`
7. 🗂️ **Conversations & Profile Features (5 Tools)**:
   - `get_conversations`, `get_conversation_messages`, `manage_ice_breakers`, `manage_persistent_menu`, `generate_ig_me_link`
8. 📊 **Analytics & Insights (2 Tools)**:
   - `get_instagram_account_insights`, `get_instagram_media_insights`
9. 🧵 **Threads API Studio (5 Tools)**:
   - `get_threads_profile`, `publish_threads_post`, `get_threads_posts`, `reply_to_threads_post`, `get_threads_insights`
10. 🔧 **Meta App, Token & Webhook Diagnostics (3 Tools)**:
    - `debug_access_token`, `get_app_details`, `manage_page_webhooks`
11. 💚 **WhatsApp Business Cloud API (7 Tools)**:
    - `whatsapp_list_business_accounts`, `whatsapp_list_phone_numbers`, `whatsapp_list_templates`, `whatsapp_create_template`, `whatsapp_delete_template`, `whatsapp_send_message`, `whatsapp_manage_webhooks`

---

## 🚀 Quick Setup

### 1. Configuration (`.env` or MCP Config)
See [`.env.example`](.env.example) and [`config/mcp_config.example.json`](config/mcp_config.example.json) for all supported variables, or run:
```bash
npm run setup
```

### 2. Dify / n8n / Streamable HTTP Mode
Start the HTTP MCP server and connect Dify (or any Streamable HTTP MCP client) to `http://127.0.0.1:3456/mcp` (set `MCP_HOST=0.0.0.0` & `MCP_HTTP_TOKEN` for remote access):
```bash
npm run start:http
```

### 3. Verify Offline Suite & Live Connection
```bash
npm test       # Runs offline MCP protocol, docs search, error DB & schema tests (no tokens needed)
npm run test:live  # Verifies live Facebook Page & Instagram Graph API credentials
```

---

## 📚 Official Meta Documentation Archive

The `docs/meta-api-reference/` directory contains an offline archive of **74 official Meta Markdown guides**:
- [Meta Official Remote MCP Overview](docs/meta-api-reference/mcp/mcp.md)
- [Meta Social Technologies MCP (`devtools_*`)](docs/meta-api-reference/mcp/devtools-mcp.md)
- [WhatsApp Business Tools MCP (`whatsapp_biz_*`)](docs/meta-api-reference/mcp/whatsapp-business-tools-mcp.md)
- [Connect an MCP Client to Meta](docs/meta-api-reference/mcp/connect-an-mcp-client.md)
- [Hybrid Official Meta MCP vs Local MCP Guide](docs/META_OFFICIAL_MCP_GUIDE.md)
- [Full Mirrored Index (74 Docs)](docs/meta-api-reference/INDEX.md)

---

## 🔒 Security & Privacy Notice
This repository contains **zero hardcoded credentials**, tokens, or private IDs. All secrets are loaded dynamically via environment variables.

Licensed under the MIT License. Built by Yogeshwar Kumar.
