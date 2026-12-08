---
name: meta-social-automation
description: >-
  Enterprise Meta Social Technologies automation suite v5.1 (Graph API v27.0, Stdio + Streamable HTTP for Antigravity, Dify, Claude, Cursor)
  for Facebook Pages, Instagram Business/Creator accounts, Threads, WhatsApp Business Cloud API, Meta App/Token diagnostics, and offline Meta docs search.
  Use when the user wants to auto-post to Facebook/Instagram (photos, reels, trial reels, carousels, stories, threads),
  auto-reply or moderate comments, send Instagram DMs (text, links, PDFs, M4A/WAV voice notes, images), run ManyChat-style
  Follow-to-Unlock growth funnels, react with ❤️, discover competitor accounts, research hashtags, manage WhatsApp Cloud API
  templates/messages/webhooks, inspect Meta tokens/apps, or search official Meta developer & MCP documentation.
---

# Meta Social Technologies Automation Skill v5.1

Author: **Yogeshwar Kumar** ([GitHub: @inyogeshwar](https://github.com/inyogeshwar))  
Graph API Default: **`v27.0`** (configurable via `META_GRAPH_API_VERSION`)  
Transports: **`stdio`** (Antigravity/Claude/Cursor/Codex) & **`Streamable HTTP`** (`--http` for Dify/n8n)  
Documentation Archive: **`docs/meta-api-reference/`** (74 official Meta Markdown guides including Official Remote MCP specs)

This skill equips the AI agent with complete operational knowledge across all **64 Enterprise Tools** in `meta_social_technologies`.

---

## Capabilities & Tool Mappings (64 Enterprise Tools)

### 1. Offline Meta Docs, Error Resolver & Official Remote MCP Registry *(No tokens needed)*
- `search_meta_docs`: Search all 74 mirrored official Meta Markdown guides by keyword and optional category (`mcp`, `instagram-platform/webhooks`, `content-publishing`, etc.).
- `read_meta_doc`: Read any official guide in clean Markdown with line-based pagination.
- `get_error_code_info`: Resolve Meta Graph API, Instagram Media, Direct Audio (`2018007`), Audio Swap (`9050–9064`), and WhatsApp Cloud API (`131026`, `131047`, `132000`) error codes/subcodes.
- `get_meta_mcp_servers_info`: Inspect endpoints (`https://mcp.facebook.com/devtools`, `https://mcp.facebook.com/whatsapp_business_tools`, `https://mcp.facebook.com/ads`), OAuth scopes, supported clients, and CLI setup commands.

### 2. Market Intelligence, Hashtags & Quotas
- `discover_business_profile`: Lookup any public Instagram Business or Creator account by `@username` (followers, bio, website, and latest 5 posts).
- `search_instagram_hashtag`: Obtain the global static `hashtag_id` for a hashtag.
- `get_hashtag_top_media` & `get_hashtag_recent_media`: Fetch top or recent (24h) posts/reels for a `hashtag_id`.
- `get_recently_searched_hashtags`: Check usage against Meta's 30-unique-hashtags-per-7-day rolling limit.
- `get_content_publishing_limit`: Query real-time 24-hour publishing quota (`quota_usage` & `config`).

### 3. Publishing, Containers & Media Inspection
- `publish_instagram_photo`: Post image with caption, optional `alt_text`, and `is_ai_generated`.
- `publish_instagram_reel`: Publish MP4/MOV reels with automatic container status polling, optional `cover_url`, `thumb_offset`, `share_to_feed`, `is_ai_generated`, and `trial_graduation_strategy` (`MANUAL` / `SS_PERFORMANCE`).
- `publish_instagram_carousel`: Publish 2–20 item carousels (photos & videos) with automatic child/parent container polling.
- `publish_instagram_story`: Publish photo or video 24h Stories (`media_type=STORIES`).
- `get_container_status`: Check `status_code` (`IN_PROGRESS`, `FINISHED`, `ERROR`, `EXPIRED`) and `copyright_check_status`.
- `publish_facebook_post` & `publish_facebook_photo`: Publish status updates, links, and photos to Facebook Page.
- `update_post_ai_disclosure`: Add/remove `is_ai_generated` self-disclosure on an existing Facebook post (Graph API v27.0+).
- `get_facebook_posts`, `get_instagram_media`, `get_instagram_stories`, `get_media_children`.

### 4. Comments, Mentions & Moderation
- `get_media_comments`, `reply_to_comment`, `like_comment`.
- `moderate_comment`: `hide`, `unhide`, or `delete` comments.
- `get_instagram_tags_and_mentions` & `reply_to_mention`: Discover tagged media and reply to `@mentions`.

### 5. Direct Messaging (DMs), Reactions & Follow-to-Unlock Funnels
- `send_instagram_private_reply`: Privately DM a commenter via `comment_id`.
- `send_instagram_dm`: Send text, images, PDFs (`file`), videos, or voice notes (`audio`: `.m4a`/`.aac`/`.wav`/`.mp4` up to 25MB; never `.mp3`/`.ogg`). Supports `reply_to_message_id` and `attachment_id`.
- `react_to_message`: React (`❤️`, `🔥`, `👍`) or `unreact` on a specific message ID.
- `check_user_follows_account` & `run_instagram_comment_growth_funnel`.
- `send_sender_action` (`typing_on`, `typing_off`, `mark_seen`), `send_quick_replies`, `send_button_template`, `send_generic_template`, `send_human_agent_message` (7-day window), `upload_reusable_attachment`.

### 6. Conversations & Profile Features
- `get_conversations`, `get_conversation_messages`, `manage_ice_breakers`, `manage_persistent_menu`, `generate_ig_me_link`.

### 7. Analytics & Threads API Studio
- `get_instagram_account_insights`, `get_instagram_media_insights`.
- `get_threads_profile`, `publish_threads_post`, `get_threads_posts`, `reply_to_threads_post`, `get_threads_insights`.

### 8. Meta App, Token & Webhook Diagnostics
- `debug_access_token`: Inspect token validity, expiry, app ID, and granted scopes (`/debug_token` with `META_APP_ID`+`META_APP_SECRET`, or `/me/permissions` fallback).
- `get_app_details`: Fetch Meta App settings & URLs.
- `manage_page_webhooks`: List/subscribe/unsubscribe Page webhooks (`/{PAGE_ID}/subscribed_apps`) or inspect app-level subscriptions.

### 9. WhatsApp Business Cloud API
- `whatsapp_list_business_accounts`, `whatsapp_list_phone_numbers`.
- `whatsapp_list_templates`, `whatsapp_create_template`, `whatsapp_delete_template`.
- `whatsapp_send_message` (text, approved template, image, document, audio, video).
- `whatsapp_manage_webhooks` (list, subscribe, unsubscribe on WABA).

---

## Best Practices & API Constraints

1. **Always Check Quotas First**: Use `get_content_publishing_limit` before bulk Instagram publishing and `get_recently_searched_hashtags` before bulk hashtag queries (30 unique hashtags / 7 days).
2. **24-Hour Messaging Windows**: Both Instagram DMs and WhatsApp free-form messages require an active 24h customer window; outside 24h use `send_human_agent_message` (IG, up to 7 days) or an approved `template` via `whatsapp_send_message` (WhatsApp).
3. **Audio Voice Notes**: Use `.m4a`, `.aac`, `.wav`, or `.mp4` (<= 25MB) for Instagram Direct (`MP3`/`OGG` triggers Error `100 / 2018007`).
4. **Error Resolution & Grounding**: On any Meta Graph API error, call `get_error_code_info` and `search_meta_docs` to verify exact parameters before retrying.
