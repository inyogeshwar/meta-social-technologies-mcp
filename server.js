/**
 * Meta Social Technologies Local MCP Server v5.1
 * Enterprise Facebook Pages, Instagram Business/Creator, Threads, WhatsApp Cloud API,
 * Meta App/Token Diagnostics, and Offline Official Meta Documentation Suite
 * Supports both stdio (Antigravity, Claude, Cursor, Codex) and Streamable HTTP (Dify, n8n, remote agents).
 */

const readline = require('readline');
const http = require('http');
const https = require('https');
const crypto = require('crypto');

const { resolveMetaError } = require('./src/error-codes');
const { searchMetaDocs, readMetaDoc } = require('./src/docs-service');
const { getMetaMcpServersInfo } = require('./src/meta-mcp-registry');

const SERVER_VERSION = '5.1.0';
const DEFAULT_GRAPH_API_VERSION = 'v27.0';
const THREADS_API_BASE = 'https://graph.threads.net/v1.0';

function getGraphApiVersion() {
  const raw = (process.env.META_GRAPH_API_VERSION || DEFAULT_GRAPH_API_VERSION).trim();
  return raw.startsWith('v') ? raw : `v${raw}`;
}

function getGraphApiBase() {
  return `https://graph.facebook.com/${getGraphApiVersion()}`;
}

function getConfig() {
  return {
    graphApiVersion: getGraphApiVersion(),
    pageAccessToken: process.env.FB_PAGE_ACCESS_TOKEN,
    pageId: process.env.FB_PAGE_ID,
    instagramId: process.env.INSTAGRAM_ID,
    instagramUsername: process.env.INSTAGRAM_USERNAME || 'your_instagram_handle',
    threadsAccessToken: process.env.THREADS_ACCESS_TOKEN,
    threadsUserId: process.env.THREADS_USER_ID,
    metaAppId: process.env.META_APP_ID,
    metaAppSecret: process.env.META_APP_SECRET,
    metaBusinessId: process.env.META_BUSINESS_ID,
    whatsappAccessToken: process.env.WHATSAPP_ACCESS_TOKEN || process.env.FB_PAGE_ACCESS_TOKEN,
    whatsappBusinessAccountId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID,
    whatsappPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID,
    mcpTransport: (process.env.MCP_TRANSPORT || 'stdio').toLowerCase(),
    mcpHost: process.env.MCP_HOST || '127.0.0.1',
    mcpPort: Number(process.env.MCP_PORT || process.env.PORT || 3456),
    mcpHttpToken: process.env.MCP_HTTP_TOKEN || ''
  };
}

function requireEnv(value, name) {
  if (!value) {
    throw new Error(`${name} is not configured. Please set ${name} in your environment or MCP config.`);
  }
  return value;
}

/**
 * Shared HTTPS JSON request helper for Meta Graph API, Threads API, and WhatsApp Cloud API.
 */
async function httpJsonRequest({
  baseUrl,
  token,
  endpoint,
  method = 'GET',
  data = null,
  isJson = false,
  authMode = 'query'
}) {
  return new Promise((resolve, reject) => {
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const urlObj = new URL(`${baseUrl}${cleanEndpoint}`);
    const headers = {};

    if (token) {
      if (authMode === 'bearer') {
        headers.Authorization = `Bearer ${token}`;
      } else {
        urlObj.searchParams.set('access_token', token);
      }
    }

    let postData = '';
    if ((method === 'POST' || method === 'DELETE') && data) {
      if (isJson) {
        postData = JSON.stringify(data);
        headers['Content-Type'] = 'application/json';
      } else {
        const params = new URLSearchParams();
        for (const [key, value] of Object.entries(data)) {
          if (value !== undefined && value !== null) {
            params.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
          }
        }
        postData = params.toString();
        headers['Content-Type'] = 'application/x-www-form-urlencoded';
      }
      headers['Content-Length'] = Buffer.byteLength(postData);
    }

    const options = {
      method,
      hostname: urlObj.hostname,
      path: urlObj.pathname + urlObj.search,
      headers
    };

    const req = https.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        if (!body) {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve({ success: true });
            return;
          }
          reject(new Error(`Empty HTTP ${res.statusCode} response`));
          return;
        }
        try {
          const parsed = JSON.parse(body);
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(parsed);
          } else {
            const errObj = parsed.error || {};
            const codePart = errObj.code ? ` [code=${errObj.code}${errObj.error_subcode ? `, subcode=${errObj.error_subcode}` : ''}]` : '';
            reject(new Error(`${errObj.message || body}${codePart}`));
          }
        } catch (e) {
          reject(new Error(`Failed to parse response (${res.statusCode}): ${body}`));
        }
      });
    });

    req.on('error', (err) => reject(err));
    if ((method === 'POST' || method === 'DELETE') && postData) {
      req.write(postData);
    }
    req.end();
  });
}

async function graphRequest(endpoint, method = 'GET', data = null, isJson = false, tokenOverride = null) {
  const cfg = getConfig();
  const token = tokenOverride !== null ? tokenOverride : requireEnv(cfg.pageAccessToken, 'FB_PAGE_ACCESS_TOKEN');
  return httpJsonRequest({
    baseUrl: getGraphApiBase(),
    token,
    endpoint,
    method,
    data,
    isJson,
    authMode: 'query'
  });
}

async function threadsRequest(endpoint, method = 'GET', data = null, isJson = false) {
  const cfg = getConfig();
  const token = requireEnv(cfg.threadsAccessToken, 'THREADS_ACCESS_TOKEN');
  return httpJsonRequest({
    baseUrl: THREADS_API_BASE,
    token,
    endpoint,
    method,
    data,
    isJson,
    authMode: 'query'
  });
}

async function whatsappRequest(endpoint, method = 'GET', data = null, isJson = true) {
  const cfg = getConfig();
  const token = requireEnv(cfg.whatsappAccessToken, 'WHATSAPP_ACCESS_TOKEN (or FB_PAGE_ACCESS_TOKEN)');
  return httpJsonRequest({
    baseUrl: getGraphApiBase(),
    token,
    endpoint,
    method,
    data,
    isJson,
    authMode: 'bearer'
  });
}

function buildAttachmentObject(attachmentType, attachmentId, attachmentUrl) {
  if (!attachmentType) return null;
  if (attachmentId) {
    return { type: attachmentType, payload: { attachment_id: attachmentId } };
  }
  if (attachmentUrl) {
    return { type: attachmentType, payload: { url: attachmentUrl, is_reusable: true } };
  }
  return null;
}

/**
 * Poll IG Container status until FINISHED (or throw on ERROR/EXPIRED).
 */
async function waitForContainerFinished(containerId, maxAttempts = 12, intervalMs = 2500) {
  let lastStatus = null;
  for (let i = 0; i < maxAttempts; i++) {
    const statusRes = await graphRequest(`/${containerId}?fields=id,status_code,status`);
    lastStatus = statusRes.status_code;
    if (lastStatus === 'FINISHED' || lastStatus === 'PUBLISHED') {
      return statusRes;
    }
    if (lastStatus === 'ERROR' || lastStatus === 'EXPIRED') {
      throw new Error(`Container ${containerId} failed with status ${lastStatus}${statusRes.status ? `: ${statusRes.status}` : ''}`);
    }
    if (i < maxAttempts - 1) {
      await new Promise((r) => setTimeout(r, intervalMs));
    }
  }
  throw new Error(`Container ${containerId} did not finish processing in time (last status: ${lastStatus || 'UNKNOWN'}). Check with get_container_status.`);
}

// Tool Definitions (63 Enterprise Tools)
const TOOLS = [
  // --- 1. Offline Meta Documentation, Error Codes & Official MCP Registry ---
  {
    name: 'search_meta_docs',
    description: 'Search the local offline mirror of 74+ official Meta Developer Markdown docs (Instagram Platform, Facebook Login, Webhooks, Graph API, and Meta Remote MCP servers). Works without API tokens.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search keywords (e.g. "resumable upload", "webhooks", "devtools_app", "whatsapp template").' },
        category: { type: 'string', description: 'Optional path filter (e.g. "mcp", "instagram-platform/webhooks", "content-publishing").' },
        limit: { type: 'number', description: 'Max search results to return (default: 10, max: 25).' }
      },
      required: ['query']
    }
  },
  {
    name: 'read_meta_doc',
    description: 'Read an official Meta Developer documentation file in clean Markdown from the local offline mirror. Use search_meta_docs first to find doc_path. Supports line-based pagination.',
    inputSchema: {
      type: 'object',
      properties: {
        doc_path: { type: 'string', description: 'Relative path under docs/meta-api-reference/ (e.g. "mcp/devtools-mcp.md", "instagram-platform/content-publishing.md").' },
        start_line: { type: 'number', description: '1-based start line for pagination (default: 1).' },
        max_lines: { type: 'number', description: 'Number of lines to return per call (default: 200, max: 400).' }
      },
      required: ['doc_path']
    }
  },
  {
    name: 'get_error_code_info',
    description: 'Lookup official Meta Graph API, Instagram Platform, Direct Messaging, Audio API, and WhatsApp Cloud API error codes & subcodes to get causes and exact fixes.',
    inputSchema: {
      type: 'object',
      properties: {
        code: { type: 'number', description: 'Meta error code or subcode (e.g. 100, 190, 4, 9, 2207042, 131047).' },
        subcode: { type: 'number', description: 'Optional Meta error subcode (e.g. 2018007, 2207004, 2207028).' }
      },
      required: ['code']
    }
  },
  {
    name: 'get_meta_mcp_servers_info',
    description: 'Get details, endpoints, OAuth scopes, supported clients, tools, and setup commands for Meta Official Remote MCP Servers (Meta Social Technologies MCP, WhatsApp Business Tools MCP, Meta Ads MCP).',
    inputSchema: {
      type: 'object',
      properties: {
        server_filter: {
          type: 'string',
          description: 'Optional filter: "all", "devtools", "whatsapp", or "ads" (default: "all").'
        }
      }
    }
  },

  // --- 2. Discovery, Hashtags & Quotas ---
  {
    name: 'discover_business_profile',
    description: 'Discover details about any public Instagram Business or Creator account (followers, media count, bio, website, and recent public posts) using Meta Business Discovery API.',
    inputSchema: {
      type: 'object',
      properties: {
        username: { type: 'string', description: 'Target Instagram @username to discover (e.g. "natgeo" or "nike").' },
        include_media: { type: 'boolean', description: 'Whether to also fetch their recent 5 public posts (default: true).' }
      },
      required: ['username']
    }
  },
  {
    name: 'search_instagram_hashtag',
    description: 'Search Instagram hashtags to retrieve their official static hashtag ID (max 30 unique hashtags per rolling 7-day window).',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Hashtag string without # (e.g. "reels", "travel", "ai").' }
      },
      required: ['query']
    }
  },
  {
    name: 'get_hashtag_top_media',
    description: 'Fetch the most popular top photo and video media for a specific hashtag ID.',
    inputSchema: {
      type: 'object',
      properties: {
        hashtag_id: { type: 'string', description: 'Hashtag ID obtained from search_instagram_hashtag.' },
        limit: { type: 'number', description: 'Number of media objects (default: 10, max: 50).' }
      },
      required: ['hashtag_id']
    }
  },
  {
    name: 'get_hashtag_recent_media',
    description: 'Fetch recently published media (within 24h) tagged with a specific hashtag ID.',
    inputSchema: {
      type: 'object',
      properties: {
        hashtag_id: { type: 'string', description: 'Hashtag ID obtained from search_instagram_hashtag.' },
        limit: { type: 'number', description: 'Number of media objects (default: 10, max: 50).' }
      },
      required: ['hashtag_id']
    }
  },
  {
    name: 'get_recently_searched_hashtags',
    description: 'List hashtags currently counting against your 30-unique-hashtags-per-7-day query limit.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Max entries to return (default: 30, max: 30).' }
      }
    }
  },
  {
    name: 'get_content_publishing_limit',
    description: 'Query your account real-time Content Publishing API quota usage and config (24-hour rolling window).',
    inputSchema: {
      type: 'object',
      properties: {
        since: { type: 'number', description: 'Optional Unix timestamp within the last 24h. Omit for full 24h usage.' }
      }
    }
  },

  // --- 3. Profile & Account ---
  {
    name: 'get_page_profile',
    description: 'Get profile details, followers, and information for your Facebook Page.',
    inputSchema: { type: 'object', properties: {}, required: [] }
  },
  {
    name: 'get_instagram_profile',
    description: 'Get profile info, followers count, bio, and media count for your Instagram account.',
    inputSchema: { type: 'object', properties: {}, required: [] }
  },
  {
    name: 'get_user_profile',
    description: 'Fetch profile details for an Instagram user by IGSID (username, name, profile pic, follow status).',
    inputSchema: {
      type: 'object',
      properties: {
        user_id: { type: 'string', description: 'Instagram Scoped User ID (IGSID).' }
      },
      required: ['user_id']
    }
  },

  // --- 4. Publishing & Media Inspection ---
  {
    name: 'publish_facebook_post',
    description: 'Publish a status update or text message to your Facebook Page.',
    inputSchema: {
      type: 'object',
      properties: {
        message: { type: 'string', description: 'The text content of the post.' },
        link: { type: 'string', description: 'Optional link URL to attach.' }
      },
      required: ['message']
    }
  },
  {
    name: 'publish_facebook_photo',
    description: 'Publish a photo with caption to your Facebook Page.',
    inputSchema: {
      type: 'object',
      properties: {
        photo_url: { type: 'string', description: 'Publicly accessible URL of the photo.' },
        caption: { type: 'string', description: 'Caption for the photo.' }
      },
      required: ['photo_url']
    }
  },
  {
    name: 'publish_facebook_video',
    description: 'Publish a video (public HTTPS MP4 URL) to your Facebook Page (requires publish_video permission).',
    inputSchema: {
      type: 'object',
      properties: {
        video_url: { type: 'string', description: 'Publicly accessible HTTPS video URL.' },
        title: { type: 'string', description: 'Optional video title.' },
        description: { type: 'string', description: 'Optional video description.' }
      },
      required: ['video_url']
    }
  },
  {
    name: 'delete_facebook_post',
    description: 'Delete a published post from your Facebook Page.',
    inputSchema: {
      type: 'object',
      properties: {
        post_id: { type: 'string', description: 'Facebook Page post ID to delete.' }
      },
      required: ['post_id']
    }
  },
  {
    name: 'create_facebook_live_video',
    description: 'Create a Facebook Page Live Video broadcast and return its RTMPS ingest URL & stream key (requires publish_video permission).',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Optional live stream title.' },
        description: { type: 'string', description: 'Optional live stream description.' },
        status: { type: 'string', enum: ['LIVE_NOW', 'UNPUBLISHED'], description: 'Defaults to LIVE_NOW.' }
      }
    }
  },
  {
    name: 'end_facebook_live_video',
    description: 'End an active Facebook Page Live Video broadcast.',
    inputSchema: {
      type: 'object',
      properties: {
        live_video_id: { type: 'string', description: 'Facebook Live Video ID to end.' }
      },
      required: ['live_video_id']
    }
  },
  {
    name: 'publish_facebook_photo_story',
    description: 'Publish a photo Story to your Facebook Page (uploads unpublished photo then publishes to /photo_stories).',
    inputSchema: {
      type: 'object',
      properties: {
        photo_url: { type: 'string', description: 'Publicly accessible HTTPS photo URL for the Story.' }
      },
      required: ['photo_url']
    }
  },
  {
    name: 'publish_facebook_reel',
    description: 'Publish a Reel to your Facebook Page using Meta video_reels 3-step upload (hosted HTTPS video_url).',
    inputSchema: {
      type: 'object',
      properties: {
        video_url: { type: 'string', description: 'Publicly accessible HTTPS MP4 video URL.' },
        description: { type: 'string', description: 'Optional Reel caption/description.' }
      },
      required: ['video_url']
    }
  },
  {
    name: 'list_ad_accounts',
    description: 'List Meta Ad Accounts accessible to the current token (Ads & Marketing toolset).',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Max ad accounts to return (default 25).' }
      }
    }
  },
  {
    name: 'list_ad_campaigns',
    description: 'List campaigns for a Meta Ad Account (e.g., act_123456789).',
    inputSchema: {
      type: 'object',
      properties: {
        ad_account_id: { type: 'string', description: 'Ad Account ID (with or without act_ prefix).' },
        limit: { type: 'number', description: 'Max campaigns to return (default 25).' }
      },
      required: ['ad_account_id']
    }
  },
  {
    name: 'get_ad_insights',
    description: 'Get performance insights (spend, impressions, clicks, CTR, CPC, actions) for an ad account, campaign, ad set, or ad.',
    inputSchema: {
      type: 'object',
      properties: {
        object_id: { type: 'string', description: 'Ad Account (act_...), Campaign, Ad Set, or Ad ID.' },
        date_preset: { type: 'string', description: 'e.g. last_7d, last_30d, this_month (default last_30d).' }
      },
      required: ['object_id']
    }
  },
  {
    name: 'search_ad_targeting',
    description: 'Search Meta Ads interest targeting options by keyword.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Interest keyword to search (e.g. fitness, ai, fashion).' },
        limit: { type: 'number', description: 'Max results to return (default 15).' }
      },
      required: ['query']
    }
  },
  {
    name: 'send_capi_event',
    description: 'Send a server-side conversion event to Meta Conversions API (CAPI) for a Pixel/Dataset ID.',
    inputSchema: {
      type: 'object',
      properties: {
        pixel_id: { type: 'string', description: 'Meta Pixel or Dataset ID.' },
        event_name: { type: 'string', description: 'e.g. Lead, Purchase, CompleteRegistration, ViewContent.' },
        event_source_url: { type: 'string', description: 'Optional page URL where event occurred.' },
        user_data: { type: 'object', description: 'Optional hashed/structured user_data object per Meta CAPI spec.' },
        custom_data: { type: 'object', description: 'Optional value, currency, content_name, etc.' },
        test_event_code: { type: 'string', description: 'Optional Events Manager test_event_code.' }
      },
      required: ['pixel_id', 'event_name']
    }
  },
  {
    name: 'publish_instagram_photo',
    description: 'Publish a photo post with caption, optional alt_text, and AI self-disclosure to your Instagram account.',
    inputSchema: {
      type: 'object',
      properties: {
        image_url: { type: 'string', description: 'Direct public URL of the image (JPEG).' },
        caption: { type: 'string', description: 'Caption and hashtags for the post.' },
        alt_text: { type: 'string', description: 'Optional accessibility alt text for the image.' },
        is_ai_generated: { type: 'boolean', description: 'Optional AI-generated content self-disclosure flag.' }
      },
      required: ['image_url']
    }
  },
  {
    name: 'publish_instagram_reel',
    description: 'Publish a video reel to Instagram, polling container status until FINISHED. Supports cover_url, thumb_offset, share_to_feed, is_ai_generated, and trial reels.',
    inputSchema: {
      type: 'object',
      properties: {
        video_url: { type: 'string', description: 'Direct public URL of the MP4/MOV video file.' },
        caption: { type: 'string', description: 'Caption and hashtags for the reel.' },
        cover_url: { type: 'string', description: 'Optional public image URL for reel cover.' },
        thumb_offset: { type: 'number', description: 'Optional thumbnail offset in milliseconds.' },
        share_to_feed: { type: 'boolean', description: 'Whether to also share the reel to main feed (default: true).' },
        is_ai_generated: { type: 'boolean', description: 'Optional AI-generated content self-disclosure flag.' },
        trial_graduation_strategy: {
          type: 'string',
          enum: ['MANUAL', 'SS_PERFORMANCE'],
          description: 'Optional Trial Reel graduation strategy (shares to non-followers first).'
        }
      },
      required: ['video_url']
    }
  },
  {
    name: 'publish_instagram_carousel',
    description: 'Create and publish an Instagram carousel album containing 2 to 20 images or videos.',
    inputSchema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              url: { type: 'string', description: 'Public image or video URL.' },
              is_video: { type: 'boolean', description: 'Set true if this child item is a video.' }
            },
            required: ['url']
          },
          description: 'List of 2 to 20 media items.'
        },
        caption: { type: 'string', description: 'Post caption with hashtags.' },
        is_ai_generated: { type: 'boolean', description: 'Self-disclose that media is AI generated.' }
      },
      required: ['items']
    }
  },
  {
    name: 'publish_instagram_story',
    description: 'Publish a photo or video Instagram Story (24h story via media_type=STORIES). Provide either image_url or video_url.',
    inputSchema: {
      type: 'object',
      properties: {
        image_url: { type: 'string', description: 'Public URL of the story image (JPEG).' },
        video_url: { type: 'string', description: 'Public URL of the story video (MP4/MOV).' }
      }
    }
  },
  {
    name: 'get_container_status',
    description: 'Check publishing status (status_code: EXPIRED, ERROR, FINISHED, IN_PROGRESS, PUBLISHED) and copyright_check_status for an IG Media Container ID.',
    inputSchema: {
      type: 'object',
      properties: {
        container_id: { type: 'string', description: 'Instagram Container ID.' }
      },
      required: ['container_id']
    }
  },
  {
    name: 'get_facebook_posts',
    description: 'Fetch recent posts published on your Facebook Page.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Max number of posts to fetch (default: 5).' }
      }
    }
  },
  {
    name: 'get_instagram_media',
    description: 'Fetch recent media (posts/reels) published on your Instagram account.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Max number of media items to fetch (default: 5).' }
      }
    }
  },
  {
    name: 'get_instagram_stories',
    description: 'Fetch active 24-hour stories published on your Instagram account.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Number of stories to fetch (default: 10).' }
      }
    }
  },
  {
    name: 'get_media_children',
    description: 'Retrieve individual child media items (photos/videos) from a carousel post.',
    inputSchema: {
      type: 'object',
      properties: {
        media_id: { type: 'string', description: 'Carousel media ID.' }
      },
      required: ['media_id']
    }
  },
  {
    name: 'update_post_ai_disclosure',
    description: 'Add or remove the AI-generated self-disclosure label (is_ai_generated) on an existing Facebook Page post (Graph API v27.0+).',
    inputSchema: {
      type: 'object',
      properties: {
        post_id: { type: 'string', description: 'Existing Facebook Post ID or Page-Post ID (e.g. "{page_id}_{post_id}").' },
        is_ai_generated: { type: 'boolean', description: 'true to add AI-generated disclosure, false to clear it.' }
      },
      required: ['post_id', 'is_ai_generated']
    }
  },

  // --- 5. Comments, Mentions & Moderation ---
  {
    name: 'get_media_comments',
    description: 'Fetch comments for an Instagram post or reel with commenter details and like counts.',
    inputSchema: {
      type: 'object',
      properties: {
        media_id: { type: 'string', description: 'The ID of the Instagram post or reel.' },
        limit: { type: 'number', description: 'Max comments to retrieve (default: 15).' }
      },
      required: ['media_id']
    }
  },
  {
    name: 'reply_to_comment',
    description: 'Post a public reply to a specific comment on an Instagram post or reel.',
    inputSchema: {
      type: 'object',
      properties: {
        comment_id: { type: 'string', description: 'The ID of the comment to reply to.' },
        message: { type: 'string', description: 'The text of the public reply.' }
      },
      required: ['comment_id', 'message']
    }
  },
  {
    name: 'like_comment',
    description: 'Like an Instagram comment on behalf of your account.',
    inputSchema: {
      type: 'object',
      properties: {
        comment_id: { type: 'string', description: 'The ID of the comment to like.' }
      },
      required: ['comment_id']
    }
  },
  {
    name: 'moderate_comment',
    description: 'Moderate an Instagram comment: hide, unhide, or permanently delete.',
    inputSchema: {
      type: 'object',
      properties: {
        comment_id: { type: 'string', description: 'Instagram Comment ID to moderate.' },
        action: { type: 'string', enum: ['hide', 'unhide', 'delete'], description: 'Action to perform.' }
      },
      required: ['comment_id', 'action']
    }
  },
  {
    name: 'get_instagram_tags_and_mentions',
    description: 'Fetch Instagram media in which your account has been tagged by other users.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Max items to return (default: 10).' },
        media_type: { type: 'string', description: 'Optional filter: comma-separated IMAGE, VIDEO, CAROUSEL_ALBUM.' }
      }
    }
  },
  {
    name: 'reply_to_mention',
    description: 'Reply to an @mention of your Instagram account in another user\'s media caption or comment.',
    inputSchema: {
      type: 'object',
      properties: {
        media_id: { type: 'string', description: 'Media ID where your account was @mentioned.' },
        message: { type: 'string', description: 'Reply comment text.' },
        comment_id: { type: 'string', description: 'Optional comment ID if the @mention was inside a comment.' }
      },
      required: ['media_id', 'message']
    }
  },

  // --- 6. Direct Messaging, Reactions & Growth Funnel ---
  {
    name: 'send_instagram_private_reply',
    description: 'Send a private Direct Message (DM) to an Instagram user in response to their comment.',
    inputSchema: {
      type: 'object',
      properties: {
        comment_id: { type: 'string', description: 'The comment ID of the user to message.' },
        message_text: { type: 'string', description: 'The message text or link to send.' }
      },
      required: ['comment_id', 'message_text']
    }
  },
  {
    name: 'send_instagram_dm',
    description: 'Send a Direct Message (text, image, audio/voice, or PDF/file) to an Instagram user by their IGSID. Supports quoting/replying to an exact message (threaded reply). For audio, supported formats are AAC, M4A, WAV, or MP4 up to 25MB.',
    inputSchema: {
      type: 'object',
      properties: {
        recipient_id: { type: 'string', description: 'Instagram Scoped User ID (IGSID).' },
        message_text: { type: 'string', description: 'Text message to send.' },
        reply_to_message_id: { type: 'string', description: 'Optional Message ID (mid) to quote and reply to.' },
        attachment_type: { type: 'string', enum: ['image', 'audio', 'video', 'file'], description: 'Type of attachment.' },
        attachment_url: { type: 'string', description: 'Public direct URL to the attachment file.' },
        attachment_id: { type: 'string', description: 'Reusable attachment ID. Overrides attachment_url if provided.' }
      },
      required: ['recipient_id']
    }
  },
  {
    name: 'react_to_message',
    description: 'React to a specific Instagram Direct Message with an emoji (e.g. double-tap heart "❤️", "👍", "🔥") or unreact.',
    inputSchema: {
      type: 'object',
      properties: {
        recipient_id: { type: 'string', description: 'Instagram Scoped User ID (IGSID) of the chatter.' },
        message_id: { type: 'string', description: 'Unique Message ID (mid) of the message to react to.' },
        reaction: { type: 'string', description: 'Emoji to react with (default: "❤️").' },
        action: { type: 'string', enum: ['react', 'unreact'], description: 'Action: "react" (default) or "unreact".' }
      },
      required: ['recipient_id', 'message_id']
    }
  },
  {
    name: 'check_user_follows_account',
    description: 'Check whether an Instagram user follows your account (Follower Verification).',
    inputSchema: {
      type: 'object',
      properties: {
        user_id: { type: 'string', description: 'Instagram User ID (IGSID).' }
      },
      required: ['user_id']
    }
  },
  {
    name: 'run_instagram_comment_growth_funnel',
    description: 'ManyChat/Superprofile style automated funnel: scans comments for keywords, likes the comment, replies publicly, and DMs the guide/link with a "User Must Follow" gate.',
    inputSchema: {
      type: 'object',
      properties: {
        media_id: { type: 'string', description: 'Instagram media ID (or "latest" for newest post/reel).' },
        keyword: { type: 'string', description: 'Trigger keyword in comments (case-insensitive).' },
        public_reply_template: { type: 'string', description: 'Public reply under the comment.' },
        like_matching_comments: { type: 'boolean', description: 'Auto-like matching comments (default: true).' },
        require_follow: { type: 'boolean', description: 'Check if user follows your account before unlocking (default: true).' },
        follow_gate_message: { type: 'string', description: 'Message sent if user does NOT follow.' },
        unlocked_content_text: { type: 'string', description: 'Message/link delivered once verified as follower.' },
        attachment_type: { type: 'string', enum: ['file', 'image', 'audio', 'video'], description: 'Optional attachment type.' },
        attachment_url: { type: 'string', description: 'Direct public URL to attachment.' },
        attachment_id: { type: 'string', description: 'Optional reusable attachment ID instead of URL.' }
      },
      required: ['keyword', 'unlocked_content_text']
    }
  },
  {
    name: 'send_sender_action',
    description: 'Trigger sender actions in Instagram chat: typing indicator ("typing_on", "typing_off") or mark as seen ("mark_seen").',
    inputSchema: {
      type: 'object',
      properties: {
        recipient_id: { type: 'string', description: 'Instagram User ID (IGSID).' },
        action: { type: 'string', enum: ['typing_on', 'typing_off', 'mark_seen'], description: 'Sender action.' }
      },
      required: ['recipient_id', 'action']
    }
  },
  {
    name: 'send_quick_replies',
    description: 'Send a message with interactive Quick Reply buttons (up to 13) in Instagram DMs.',
    inputSchema: {
      type: 'object',
      properties: {
        recipient_id: { type: 'string', description: 'Instagram User ID (IGSID).' },
        message_text: { type: 'string', description: 'Question or prompt text.' },
        quick_replies: {
          type: 'array',
          description: 'Array of up to 13 quick replies.',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string', description: 'Button title (up to 20 chars).' },
              payload: { type: 'string', description: 'Developer payload sent back on tap.' }
            },
            required: ['title', 'payload']
          }
        }
      },
      required: ['recipient_id', 'message_text', 'quick_replies']
    }
  },
  {
    name: 'send_button_template',
    description: 'Send a Button Template message (text with up to 3 action buttons: URL links or postback triggers).',
    inputSchema: {
      type: 'object',
      properties: {
        recipient_id: { type: 'string', description: 'Instagram User ID (IGSID).' },
        text: { type: 'string', description: 'Message body text.' },
        buttons: {
          type: 'array',
          description: 'Array of up to 3 buttons.',
          items: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['web_url', 'postback'], description: 'Button type.' },
              title: { type: 'string', description: 'Button label.' },
              url: { type: 'string', description: 'Destination URL (if web_url).' },
              payload: { type: 'string', description: 'Postback payload (if postback).' }
            },
            required: ['type', 'title']
          }
        }
      },
      required: ['recipient_id', 'text', 'buttons']
    }
  },
  {
    name: 'send_generic_template',
    description: 'Send a Generic Template carousel card (image, title, subtitle, and action buttons) to Instagram chat.',
    inputSchema: {
      type: 'object',
      properties: {
        recipient_id: { type: 'string', description: 'Instagram User ID (IGSID).' },
        elements: {
          type: 'array',
          description: 'Carousel items (up to 10 elements).',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string', description: 'Card title (up to 80 chars).' },
              subtitle: { type: 'string', description: 'Card subtitle.' },
              image_url: { type: 'string', description: 'Card image URL.' },
              buttons: {
                type: 'array',
                description: 'Up to 3 buttons on the card.',
                items: {
                  type: 'object',
                  properties: {
                    type: { type: 'string', enum: ['web_url', 'postback'] },
                    title: { type: 'string' },
                    url: { type: 'string' },
                    payload: { type: 'string' }
                  },
                  required: ['type', 'title']
                }
              }
            },
            required: ['title']
          }
        }
      },
      required: ['recipient_id', 'elements']
    }
  },
  {
    name: 'send_human_agent_message',
    description: 'Send a message using the HUMAN_AGENT escalation tag (allows replies up to 7 days outside the 24-hr window).',
    inputSchema: {
      type: 'object',
      properties: {
        recipient_id: { type: 'string', description: 'Instagram User ID (IGSID).' },
        message_text: { type: 'string', description: 'The human agent response text.' }
      },
      required: ['recipient_id', 'message_text']
    }
  },
  {
    name: 'upload_reusable_attachment',
    description: 'Upload an attachment to Meta servers using Attachment Upload API to get a reusable attachment_id.',
    inputSchema: {
      type: 'object',
      properties: {
        attachment_type: { type: 'string', enum: ['file', 'image', 'audio', 'video'], description: 'Type of attachment.' },
        url: { type: 'string', description: 'Direct public URL to the file to upload.' }
      },
      required: ['attachment_type', 'url']
    }
  },

  // --- 7. Conversations & Profile Features ---
  {
    name: 'get_conversations',
    description: 'Fetch active Instagram direct message conversations/threads, participant IDs, and unread counts.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Max number of threads to fetch (default: 10).' }
      }
    }
  },
  {
    name: 'get_conversation_messages',
    description: 'Fetch messages within a specific conversation thread on Instagram.',
    inputSchema: {
      type: 'object',
      properties: {
        conversation_id: { type: 'string', description: 'ID of the conversation thread.' },
        limit: { type: 'number', description: 'Max messages to fetch (default: 10).' }
      },
      required: ['conversation_id']
    }
  },
  {
    name: 'manage_ice_breakers',
    description: 'View, set, or delete Instagram Ice Breakers (frequently asked questions shown to new chatters).',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['get', 'set', 'delete'], description: 'Action: "get", "set", or "delete".' },
        ice_breakers: {
          type: 'array',
          description: 'Required if action is "set": List of up to 4 questions and payloads.',
          items: {
            type: 'object',
            properties: {
              question: { type: 'string', description: 'FAQ prompt text (up to 80 chars).' },
              payload: { type: 'string', description: 'Postback payload string.' }
            },
            required: ['question', 'payload']
          }
        }
      },
      required: ['action']
    }
  },
  {
    name: 'manage_persistent_menu',
    description: 'View, set, or delete the Instagram Persistent Menu (navigation menu in the chat composer).',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['get', 'set', 'delete'], description: 'Action: "get", "set", or "delete".' },
        call_to_actions: {
          type: 'array',
          description: 'Required if action is "set": Menu items (up to 20 items).',
          items: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['web_url', 'postback'] },
              title: { type: 'string', description: 'Menu item title.' },
              url: { type: 'string', description: 'URL for web_url items.' },
              payload: { type: 'string', description: 'Payload for postback items.' }
            },
            required: ['type', 'title']
          }
        }
      },
      required: ['action']
    }
  },
  {
    name: 'generate_ig_me_link',
    description: 'Generate an ig.me short link (https://ig.me/m/your_username?ref=...) that opens Instagram DMs directly with a tracking/referral payload.',
    inputSchema: {
      type: 'object',
      properties: {
        ref_payload: { type: 'string', description: 'Optional referral code/tag.' }
      }
    }
  },

  // --- 8. Analytics & Insights ---
  {
    name: 'get_instagram_account_insights',
    description: 'Fetch account-level metrics (reach, content interactions, accounts engaged) for your account.',
    inputSchema: {
      type: 'object',
      properties: {
        period: { type: 'string', enum: ['day', 'week', 'days_28'], description: 'Time period for insights (default: "day").' }
      }
    }
  },
  {
    name: 'get_instagram_media_insights',
    description: 'Fetch post/reel metrics (reach, saved count, total interactions) for a specific Instagram post.',
    inputSchema: {
      type: 'object',
      properties: {
        media_id: { type: 'string', description: 'Instagram Media ID of the post or reel.' }
      },
      required: ['media_id']
    }
  },

  // --- 9. Threads API Studio ---
  {
    name: 'get_threads_profile',
    description: 'Fetch profile details, username, bio, and picture for your Threads account.',
    inputSchema: {
      type: 'object',
      properties: {
        user_id: { type: 'string', description: 'Optional Threads User ID (defaults to configured THREADS_USER_ID or "me").' }
      }
    }
  },
  {
    name: 'publish_threads_post',
    description: 'Publish a post (text, image, or video) to your Threads account using the official Threads API.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Text content or caption (up to 500 characters).' },
        media_type: { type: 'string', enum: ['TEXT', 'IMAGE', 'VIDEO'], description: 'Type of post (auto-detected if omitted).' },
        image_url: { type: 'string', description: 'Public URL to image.' },
        video_url: { type: 'string', description: 'Public URL to video.' }
      },
      required: ['text']
    }
  },
  {
    name: 'get_threads_posts',
    description: 'Fetch recent published threads and posts for your Threads account.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Number of recent threads to retrieve (default: 5).' }
      }
    }
  },
  {
    name: 'reply_to_threads_post',
    description: 'Publish a reply to a specific post/thread on Threads.',
    inputSchema: {
      type: 'object',
      properties: {
        thread_id: { type: 'string', description: 'The ID of the thread to reply to.' },
        text: { type: 'string', description: 'The reply text.' }
      },
      required: ['thread_id', 'text']
    }
  },
  {
    name: 'get_threads_insights',
    description: 'Fetch insights (views, likes, replies, reposts, quotes) for a specific thread or the Threads profile.',
    inputSchema: {
      type: 'object',
      properties: {
        thread_id: { type: 'string', description: 'Optional Thread ID. If omitted, fetches account-level metrics.' }
      }
    }
  },

  // --- 10. Meta App, Token & Webhook Diagnostics (DevTools Graph API) ---
  {
    name: 'debug_access_token',
    description: 'Inspect an access token via Graph API (/debug_token when META_APP_ID & META_APP_SECRET are set, or /me/permissions fallback) to check validity, expiry, app_id, and granted scopes.',
    inputSchema: {
      type: 'object',
      properties: {
        token: { type: 'string', description: 'Optional access token to inspect (defaults to FB_PAGE_ACCESS_TOKEN).' }
      }
    }
  },
  {
    name: 'get_app_details',
    description: 'Fetch Meta App configuration details (name, category, namespace, domains, privacy policy URL) via Graph API.',
    inputSchema: {
      type: 'object',
      properties: {
        app_id: { type: 'string', description: 'Meta App ID (defaults to META_APP_ID env var).' }
      }
    }
  },
  {
    name: 'manage_page_webhooks',
    description: 'List, subscribe, or unsubscribe your Meta App to Facebook Page webhook fields (/{PAGE_ID}/subscribed_apps), or inspect app subscriptions if META_APP_ID + META_APP_SECRET are set.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['list', 'subscribe', 'unsubscribe', 'app_subscriptions'], description: 'Webhook action to perform.' },
        subscribed_fields: {
          type: 'array',
          items: { type: 'string' },
          description: 'Fields to subscribe (for action="subscribe", e.g. ["feed", "messages", "messaging_postbacks"]).'
        }
      },
      required: ['action']
    }
  },

  // --- 11. WhatsApp Business Cloud API (Mirrors WhatsApp Business Tools MCP) ---
  {
    name: 'whatsapp_list_business_accounts',
    description: 'List WhatsApp Business Accounts (WABAs) owned by a Meta Business Portfolio.',
    inputSchema: {
      type: 'object',
      properties: {
        business_id: { type: 'string', description: 'Meta Business Portfolio ID (defaults to META_BUSINESS_ID env var).' }
      }
    }
  },
  {
    name: 'whatsapp_list_phone_numbers',
    description: 'List WhatsApp phone numbers registered on a WhatsApp Business Account (WABA) with verification & quality status.',
    inputSchema: {
      type: 'object',
      properties: {
        waba_id: { type: 'string', description: 'WhatsApp Business Account ID (defaults to WHATSAPP_BUSINESS_ACCOUNT_ID).' }
      }
    }
  },
  {
    name: 'whatsapp_list_templates',
    description: 'List and filter WhatsApp message templates on a WABA.',
    inputSchema: {
      type: 'object',
      properties: {
        waba_id: { type: 'string', description: 'WhatsApp Business Account ID (defaults to WHATSAPP_BUSINESS_ACCOUNT_ID).' },
        name: { type: 'string', description: 'Optional template name filter.' },
        status: { type: 'string', description: 'Optional status filter (e.g. APPROVED, PENDING, REJECTED).' },
        limit: { type: 'number', description: 'Max templates to return (default: 20).' }
      }
    }
  },
  {
    name: 'whatsapp_create_template',
    description: 'Create a new WhatsApp message template on a WABA.',
    inputSchema: {
      type: 'object',
      properties: {
        waba_id: { type: 'string', description: 'WhatsApp Business Account ID (defaults to WHATSAPP_BUSINESS_ACCOUNT_ID).' },
        name: { type: 'string', description: 'Lowercase alphanumeric/underscore template name (e.g. "order_update").' },
        category: { type: 'string', enum: ['MARKETING', 'UTILITY', 'AUTHENTICATION'], description: 'Template category.' },
        language: { type: 'string', description: 'Locale code (e.g. "en_US", "hi").' },
        components: {
          type: 'array',
          description: 'Meta template component objects (HEADER, BODY, FOOTER, BUTTONS).',
          items: { type: 'object' }
        }
      },
      required: ['name', 'category', 'language', 'components']
    }
  },
  {
    name: 'whatsapp_delete_template',
    description: 'Delete a WhatsApp message template from a WABA by name (and optional hsm_id).',
    inputSchema: {
      type: 'object',
      properties: {
        waba_id: { type: 'string', description: 'WhatsApp Business Account ID (defaults to WHATSAPP_BUSINESS_ACCOUNT_ID).' },
        name: { type: 'string', description: 'Template name to delete.' },
        hsm_id: { type: 'string', description: 'Optional specific template ID.' }
      },
      required: ['name']
    }
  },
  {
    name: 'whatsapp_send_message',
    description: 'Send a WhatsApp Cloud API message (text, template, image, document, audio, or video) from a registered Phone Number ID.',
    inputSchema: {
      type: 'object',
      properties: {
        phone_number_id: { type: 'string', description: 'Sender WhatsApp Phone Number ID (defaults to WHATSAPP_PHONE_NUMBER_ID).' },
        to: { type: 'string', description: 'Recipient phone number in E.164 or digits-only international format (e.g. "919876543210").' },
        type: { type: 'string', enum: ['text', 'template', 'image', 'document', 'audio', 'video'], description: 'Message type.' },
        text: { type: 'string', description: 'Body text (required if type="text").' },
        preview_url: { type: 'boolean', description: 'Enable link preview for text messages.' },
        template_name: { type: 'string', description: 'Approved template name (required if type="template").' },
        template_language: { type: 'string', description: 'Template language code (default: "en_US").' },
        template_components: { type: 'array', description: 'Optional template parameter components.', items: { type: 'object' } },
        media_url: { type: 'string', description: 'Public media URL (required for image/document/audio/video).' },
        caption: { type: 'string', description: 'Optional caption for image/document/video.' },
        filename: { type: 'string', description: 'Optional filename for document.' }
      },
      required: ['to', 'type']
    }
  },
  {
    name: 'whatsapp_manage_webhooks',
    description: 'List, subscribe, or unsubscribe app webhook subscriptions on a WhatsApp Business Account (/{waba_id}/subscribed_apps).',
    inputSchema: {
      type: 'object',
      properties: {
        waba_id: { type: 'string', description: 'WhatsApp Business Account ID (defaults to WHATSAPP_BUSINESS_ACCOUNT_ID).' },
        action: { type: 'string', enum: ['list', 'subscribe', 'unsubscribe'], description: 'Webhook action.' },
        override_callback_uri: { type: 'string', description: 'Optional per-WABA callback URL override when subscribing.' },
        verify_token: { type: 'string', description: 'Optional verify token used with override_callback_uri.' }
      },
      required: ['action']
    }
  }
];

// Tool Execution Logic
async function callTool(name, args = {}) {
  const cfg = getConfig();

  switch (name) {
    // --- 1. Offline Meta Docs, Errors & Official MCP Registry ---
    case 'search_meta_docs': {
      return JSON.stringify(searchMetaDocs(args || {}), null, 2);
    }
    case 'read_meta_doc': {
      return JSON.stringify(readMetaDoc(args || {}), null, 2);
    }
    case 'get_error_code_info': {
      return JSON.stringify(resolveMetaError(args.code, args.subcode), null, 2);
    }
    case 'get_meta_mcp_servers_info': {
      return JSON.stringify(getMetaMcpServersInfo(args && args.server_filter), null, 2);
    }

    // --- 2. Discovery, Hashtags & Quotas ---
    case 'discover_business_profile': {
      const igId = requireEnv(cfg.instagramId, 'INSTAGRAM_ID');
      const username = String(args.username || '').replace(/^@/, '').trim();
      if (!username) throw new Error('username is required.');
      const includeMedia = args.include_media !== false;
      const mediaField = includeMedia
        ? ',media.limit(5){id,caption,media_type,media_url,permalink,timestamp,like_count,comments_count}'
        : '';
      const fields = `business_discovery.username(${username}){id,username,name,biography,website,followers_count,follows_count,media_count,profile_picture_url${mediaField}}`;
      const res = await graphRequest(`/${igId}?fields=${encodeURIComponent(fields)}`);
      return JSON.stringify(res.business_discovery || res, null, 2);
    }
    case 'search_instagram_hashtag': {
      const igId = requireEnv(cfg.instagramId, 'INSTAGRAM_ID');
      const q = String(args.query || '').replace(/^#/, '').trim();
      if (!q) throw new Error('query is required.');
      const res = await graphRequest(`/ig_hashtag_search?user_id=${encodeURIComponent(igId)}&q=${encodeURIComponent(q)}`);
      return JSON.stringify(res.data || res, null, 2);
    }
    case 'get_hashtag_top_media': {
      const igId = requireEnv(cfg.instagramId, 'INSTAGRAM_ID');
      const limit = Math.min(Math.max(Number(args.limit) || 10, 1), 50);
      const fields = 'id,caption,media_type,media_url,permalink,timestamp,like_count,comments_count';
      const res = await graphRequest(`/${args.hashtag_id}/top_media?user_id=${encodeURIComponent(igId)}&fields=${fields}&limit=${limit}`);
      return JSON.stringify(res.data || res, null, 2);
    }
    case 'get_hashtag_recent_media': {
      const igId = requireEnv(cfg.instagramId, 'INSTAGRAM_ID');
      const limit = Math.min(Math.max(Number(args.limit) || 10, 1), 50);
      const fields = 'id,caption,media_type,media_url,permalink,timestamp,like_count,comments_count';
      const res = await graphRequest(`/${args.hashtag_id}/recent_media?user_id=${encodeURIComponent(igId)}&fields=${fields}&limit=${limit}`);
      return JSON.stringify(res.data || res, null, 2);
    }
    case 'get_recently_searched_hashtags': {
      const igId = requireEnv(cfg.instagramId, 'INSTAGRAM_ID');
      const limit = Math.min(Math.max(Number(args.limit) || 30, 1), 30);
      const res = await graphRequest(`/${igId}/recently_searched_hashtags?limit=${limit}`);
      return JSON.stringify({
        limit_per_7_days: 30,
        used_count: Array.isArray(res.data) ? res.data.length : 0,
        hashtags: res.data || res
      }, null, 2);
    }
    case 'get_content_publishing_limit': {
      const igId = requireEnv(cfg.instagramId, 'INSTAGRAM_ID');
      let endpoint = `/${igId}/content_publishing_limit?fields=config,quota_usage`;
      if (args && args.since) {
        endpoint += `&since=${encodeURIComponent(args.since)}`;
      }
      const res = await graphRequest(endpoint);
      return JSON.stringify(res.data || res, null, 2);
    }

    // --- 3. Profile & Account ---
    case 'get_page_profile': {
      const pageId = requireEnv(cfg.pageId, 'FB_PAGE_ID');
      const res = await graphRequest(`/${pageId}?fields=id,name,fan_count,followers_count,category,link,about`);
      return JSON.stringify(res, null, 2);
    }
    case 'get_instagram_profile': {
      const igId = requireEnv(cfg.instagramId, 'INSTAGRAM_ID');
      const res = await graphRequest(`/${igId}?fields=id,username,name,biography,followers_count,follows_count,media_count,profile_picture_url`);
      return JSON.stringify(res, null, 2);
    }
    case 'get_user_profile': {
      const res = await graphRequest(`/${args.user_id}?fields=name,username,profile_pic,follower_count,is_user_follow_business,is_business_follow_user`);
      return JSON.stringify(res, null, 2);
    }

    // --- 4. Publishing & Media Inspection ---
    case 'publish_facebook_post': {
      const pageId = requireEnv(cfg.pageId, 'FB_PAGE_ID');
      const postData = { message: args.message };
      if (args.link) postData.link = args.link;
      const res = await graphRequest(`/${pageId}/feed`, 'POST', postData);
      return JSON.stringify({ success: true, post_id: res.id, message: 'Facebook post published!' }, null, 2);
    }
    case 'publish_facebook_photo': {
      const pageId = requireEnv(cfg.pageId, 'FB_PAGE_ID');
      const postData = { url: args.photo_url };
      if (args.caption) postData.caption = args.caption;
      const res = await graphRequest(`/${pageId}/photos`, 'POST', postData);
      return JSON.stringify({ success: true, post_id: res.id, message: 'Facebook photo published!' }, null, 2);
    }
    case 'publish_facebook_video': {
      const pageId = requireEnv(cfg.pageId, 'FB_PAGE_ID');
      const postData = { file_url: args.video_url };
      if (args.title) postData.title = args.title;
      if (args.description) postData.description = args.description;
      const res = await graphRequest(`/${pageId}/videos`, 'POST', postData);
      return JSON.stringify({ success: true, video_id: res.id, message: 'Facebook video published!' }, null, 2);
    }
    case 'delete_facebook_post': {
      if (!args.post_id) throw new Error('post_id is required.');
      await graphRequest(`/${args.post_id}`, 'DELETE');
      return JSON.stringify({ success: true, post_id: args.post_id, message: 'Facebook post deleted!' }, null, 2);
    }
    case 'create_facebook_live_video': {
      const pageId = requireEnv(cfg.pageId, 'FB_PAGE_ID');
      const postData = { status: args.status === 'UNPUBLISHED' ? 'UNPUBLISHED' : 'LIVE_NOW' };
      if (args.title) postData.title = args.title;
      if (args.description) postData.description = args.description;
      const res = await graphRequest(`/${pageId}/live_videos`, 'POST', postData);
      return JSON.stringify({
        success: true,
        live_video_id: res.id,
        status: res.status || postData.status,
        secure_stream_url: res.secure_stream_url || res.stream_url || null,
        permalink_url: res.permalink_url || null,
        message: 'Facebook Live Video broadcast created!'
      }, null, 2);
    }
    case 'end_facebook_live_video': {
      if (!args.live_video_id) throw new Error('live_video_id is required.');
      await graphRequest(`/${args.live_video_id}`, 'POST', { end_live_video: 'true' });
      return JSON.stringify({ success: true, live_video_id: args.live_video_id, message: 'Facebook Live Video ended!' }, null, 2);
    }
    case 'publish_facebook_photo_story': {
      const pageId = requireEnv(cfg.pageId, 'FB_PAGE_ID');
      const photo = await graphRequest(`/${pageId}/photos`, 'POST', {
        url: args.photo_url,
        published: 'false'
      });
      const story = await graphRequest(`/${pageId}/photo_stories`, 'POST', {
        photo_id: photo.id
      });
      return JSON.stringify({ success: true, story_id: story.post_id || story.id, photo_id: photo.id, message: 'Facebook Photo Story published!' }, null, 2);
    }
    case 'publish_facebook_reel': {
      const pageId = requireEnv(cfg.pageId, 'FB_PAGE_ID');
      const startRes = await graphRequest(`/${pageId}/video_reels`, 'POST', {
        upload_phase: 'start'
      });
      const videoId = startRes.video_id;
      const uploadUrl = startRes.upload_url;
      if (uploadUrl) {
        const upRes = await fetch(uploadUrl, {
          method: 'POST',
          headers: {
            Authorization: `OAuth ${requireEnv(cfg.pageAccessToken, 'FB_PAGE_ACCESS_TOKEN')}`,
            file_url: args.video_url
          }
        });
        if (!upRes.ok) {
          throw new Error(`Facebook Reel upload failed (HTTP ${upRes.status}): ${await upRes.text()}`);
        }
      }
      const finishPayload = {
        upload_phase: 'finish',
        video_id: videoId,
        video_state: 'PUBLISHED'
      };
      if (args.description) finishPayload.description = args.description;
      const finishRes = await graphRequest(`/${pageId}/video_reels`, 'POST', finishPayload);
      return JSON.stringify({ success: true, video_id: videoId, result: finishRes, message: 'Facebook Reel published!' }, null, 2);
    }
    case 'list_ad_accounts': {
      const limit = Number(args.limit || 25);
      const res = await graphRequest(`/me/adaccounts?fields=id,name,account_id,account_status,currency,amount_spent&limit=${limit}`);
      return JSON.stringify(res, null, 2);
    }
    case 'list_ad_campaigns': {
      if (!args.ad_account_id) throw new Error('ad_account_id is required.');
      const acct = String(args.ad_account_id).startsWith('act_') ? args.ad_account_id : `act_${args.ad_account_id}`;
      const limit = Number(args.limit || 25);
      const res = await graphRequest(`/${acct}/campaigns?fields=id,name,status,objective,daily_budget,lifetime_budget,created_time&limit=${limit}`);
      return JSON.stringify(res, null, 2);
    }
    case 'get_ad_insights': {
      if (!args.object_id) throw new Error('object_id is required.');
      const preset = args.date_preset || 'last_30d';
      const res = await graphRequest(`/${args.object_id}/insights?fields=impressions,reach,clicks,spend,cpc,ctr,actions&date_preset=${encodeURIComponent(preset)}`);
      return JSON.stringify(res, null, 2);
    }
    case 'search_ad_targeting': {
      if (!args.query) throw new Error('query is required.');
      const limit = Number(args.limit || 15);
      const res = await graphRequest(`/search?type=adinterest&q=${encodeURIComponent(args.query)}&limit=${limit}`);
      return JSON.stringify(res, null, 2);
    }
    case 'send_capi_event': {
      if (!args.pixel_id || !args.event_name) throw new Error('pixel_id and event_name are required.');
      const eventObj = {
        event_name: args.event_name,
        event_time: Math.floor(Date.now() / 1000),
        action_source: 'website',
        user_data: args.user_data || {}
      };
      if (args.event_source_url) eventObj.event_source_url = args.event_source_url;
      if (args.custom_data) eventObj.custom_data = args.custom_data;
      const body = { data: [eventObj] };
      if (args.test_event_code) body.test_event_code = args.test_event_code;
      const res = await graphRequest(`/${args.pixel_id}/events`, 'POST', body);
      return JSON.stringify({ success: true, result: res }, null, 2);
    }
    case 'publish_instagram_photo': {
      const igId = requireEnv(cfg.instagramId, 'INSTAGRAM_ID');
      const payload = {
        image_url: args.image_url,
        caption: args.caption || ''
      };
      if (args.alt_text) payload.alt_text = args.alt_text;
      if (args.is_ai_generated !== undefined) payload.is_ai_generated = Boolean(args.is_ai_generated);

      const container = await graphRequest(`/${igId}/media`, 'POST', payload);
      const publish = await graphRequest(`/${igId}/media_publish`, 'POST', {
        creation_id: container.id
      });
      return JSON.stringify({
        success: true,
        instagram_media_id: publish.id,
        creation_id: container.id,
        message: 'Instagram photo published!'
      }, null, 2);
    }
    case 'publish_instagram_reel': {
      const igId = requireEnv(cfg.instagramId, 'INSTAGRAM_ID');
      const payload = {
        media_type: 'REELS',
        video_url: args.video_url,
        caption: args.caption || ''
      };
      if (args.cover_url) payload.cover_url = args.cover_url;
      if (args.thumb_offset !== undefined) payload.thumb_offset = args.thumb_offset;
      if (args.share_to_feed !== undefined) payload.share_to_feed = Boolean(args.share_to_feed);
      if (args.is_ai_generated !== undefined) payload.is_ai_generated = Boolean(args.is_ai_generated);
      if (args.trial_graduation_strategy) {
        payload.trial_params = { graduation_strategy: args.trial_graduation_strategy };
      }

      const container = await graphRequest(`/${igId}/media`, 'POST', payload, true);
      await waitForContainerFinished(container.id);
      const publish = await graphRequest(`/${igId}/media_publish`, 'POST', {
        creation_id: container.id
      });
      return JSON.stringify({
        success: true,
        instagram_reel_id: publish.id,
        creation_id: container.id,
        message: 'Instagram reel published!'
      }, null, 2);
    }
    case 'publish_instagram_carousel': {
      const igId = requireEnv(cfg.instagramId, 'INSTAGRAM_ID');
      const items = args.items || [];
      if (items.length < 2 || items.length > 20) {
        throw new Error('Carousel requires between 2 and 20 items.');
      }

      const childIds = [];
      for (const item of items) {
        const childPayload = { is_carousel_item: true };
        if (item.is_video) {
          childPayload.media_type = 'VIDEO';
          childPayload.video_url = item.url;
        } else {
          childPayload.image_url = item.url;
        }
        const childRes = await graphRequest(`/${igId}/media`, 'POST', childPayload);
        if (item.is_video) {
          await waitForContainerFinished(childRes.id);
        }
        childIds.push(childRes.id);
      }

      const carouselPayload = {
        media_type: 'CAROUSEL',
        children: childIds.join(','),
        caption: args.caption || ''
      };
      if (args.is_ai_generated !== undefined) {
        carouselPayload.is_ai_generated = Boolean(args.is_ai_generated);
      }

      const carouselContainer = await graphRequest(`/${igId}/media`, 'POST', carouselPayload);
      await waitForContainerFinished(carouselContainer.id);
      const publish = await graphRequest(`/${igId}/media_publish`, 'POST', {
        creation_id: carouselContainer.id
      });

      return JSON.stringify({
        success: true,
        instagram_carousel_id: publish.id,
        creation_id: carouselContainer.id,
        children_ids: childIds,
        message: 'Instagram carousel published!'
      }, null, 2);
    }
    case 'publish_instagram_story': {
      const igId = requireEnv(cfg.instagramId, 'INSTAGRAM_ID');
      if (!args.image_url && !args.video_url) {
        throw new Error('Provide either image_url or video_url to publish an Instagram story.');
      }
      const payload = { media_type: 'STORIES' };
      if (args.image_url) payload.image_url = args.image_url;
      if (args.video_url) payload.video_url = args.video_url;

      const container = await graphRequest(`/${igId}/media`, 'POST', payload);
      await waitForContainerFinished(container.id);
      const publish = await graphRequest(`/${igId}/media_publish`, 'POST', {
        creation_id: container.id
      });
      return JSON.stringify({
        success: true,
        story_id: publish.id,
        creation_id: container.id,
        message: 'Instagram story published!'
      }, null, 2);
    }
    case 'get_container_status': {
      const res = await graphRequest(`/${args.container_id}?fields=id,status_code,status,copyright_check_status`);
      return JSON.stringify(res, null, 2);
    }
    case 'get_facebook_posts': {
      const pageId = requireEnv(cfg.pageId, 'FB_PAGE_ID');
      const limit = args && args.limit ? args.limit : 5;
      const res = await graphRequest(`/${pageId}/posts?fields=id,message,created_time,permalink_url&limit=${limit}`);
      return JSON.stringify(res.data || res, null, 2);
    }
    case 'get_instagram_media': {
      const igId = requireEnv(cfg.instagramId, 'INSTAGRAM_ID');
      const limit = args && args.limit ? args.limit : 5;
      const res = await graphRequest(`/${igId}/media?fields=id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count&limit=${limit}`);
      return JSON.stringify(res.data || res, null, 2);
    }
    case 'get_instagram_stories': {
      const igId = requireEnv(cfg.instagramId, 'INSTAGRAM_ID');
      const limit = args && args.limit ? args.limit : 10;
      const res = await graphRequest(`/${igId}/stories?fields=id,caption,media_type,media_product_type,media_url,permalink,timestamp&limit=${limit}`);
      return JSON.stringify(res.data || res, null, 2);
    }
    case 'get_media_children': {
      const res = await graphRequest(`/${args.media_id}/children?fields=id,media_type,media_url,timestamp`);
      return JSON.stringify(res.data || res, null, 2);
    }
    case 'update_post_ai_disclosure': {
      const res = await graphRequest(`/${args.post_id}`, 'POST', {
        is_ai_generated: Boolean(args.is_ai_generated)
      });
      return JSON.stringify({
        success: true,
        post_id: args.post_id,
        is_ai_generated: Boolean(args.is_ai_generated),
        result: res
      }, null, 2);
    }

    // --- 5. Comments, Mentions & Moderation ---
    case 'get_media_comments': {
      const limit = args && args.limit ? args.limit : 15;
      const res = await graphRequest(`/${args.media_id}/comments?fields=id,text,timestamp,username,like_count,from&limit=${limit}`);
      return JSON.stringify(res.data || res, null, 2);
    }
    case 'reply_to_comment': {
      const res = await graphRequest(`/${args.comment_id}/replies`, 'POST', {
        message: args.message
      });
      return JSON.stringify({ success: true, reply_id: res.id, message: 'Replied to comment successfully!' }, null, 2);
    }
    case 'like_comment': {
      const igId = requireEnv(cfg.instagramId, 'INSTAGRAM_ID');
      await graphRequest(`/${igId}/likes`, 'POST', {
        comment_id: args.comment_id
      });
      return JSON.stringify({ success: true, message: 'Comment liked successfully!' }, null, 2);
    }
    case 'moderate_comment': {
      if (args.action === 'hide') {
        const res = await graphRequest(`/${args.comment_id}`, 'POST', { hide: true });
        return JSON.stringify({ success: true, action: 'hide', comment_id: args.comment_id, result: res }, null, 2);
      }
      if (args.action === 'unhide') {
        const res = await graphRequest(`/${args.comment_id}`, 'POST', { hide: false });
        return JSON.stringify({ success: true, action: 'unhide', comment_id: args.comment_id, result: res }, null, 2);
      }
      if (args.action === 'delete') {
        const res = await graphRequest(`/${args.comment_id}`, 'DELETE');
        return JSON.stringify({ success: true, action: 'delete', comment_id: args.comment_id, result: res }, null, 2);
      }
      throw new Error(`Unsupported moderation action: ${args.action}`);
    }
    case 'get_instagram_tags_and_mentions': {
      const igId = requireEnv(cfg.instagramId, 'INSTAGRAM_ID');
      const limit = args && args.limit ? args.limit : 10;
      let endpoint = `/${igId}/tags?fields=id,caption,media_type,media_url,permalink,timestamp,username&limit=${limit}`;
      if (args && args.media_type) {
        endpoint += `&media_type=${encodeURIComponent(args.media_type)}`;
      }
      const res = await graphRequest(endpoint);
      return JSON.stringify(res.data || res, null, 2);
    }
    case 'reply_to_mention': {
      const igId = requireEnv(cfg.instagramId, 'INSTAGRAM_ID');
      const payload = {
        media_id: args.media_id,
        message: args.message
      };
      if (args.comment_id) payload.comment_id = args.comment_id;
      const res = await graphRequest(`/${igId}/mentions`, 'POST', payload);
      return JSON.stringify({ success: true, comment_id: res.id, message: 'Replied to mention!' }, null, 2);
    }

    // --- 6. Direct Messaging, Reactions & Growth Funnel ---
    case 'send_instagram_private_reply': {
      const pageId = requireEnv(cfg.pageId, 'FB_PAGE_ID');
      const payload = {
        recipient: { comment_id: args.comment_id },
        message: { text: args.message_text }
      };
      const res = await graphRequest(`/${pageId}/messages`, 'POST', payload, true);
      return JSON.stringify({ success: true, result: res, message: 'Private reply DM sent to commenter!' }, null, 2);
    }
    case 'send_instagram_dm': {
      const pageId = requireEnv(cfg.pageId, 'FB_PAGE_ID');
      const messageObj = {};
      if (args.message_text) messageObj.text = args.message_text;
      const attachment = buildAttachmentObject(args.attachment_type, args.attachment_id, args.attachment_url);
      if (attachment) messageObj.attachment = attachment;

      const payload = {
        recipient: { id: args.recipient_id },
        message: messageObj
      };
      if (args.reply_to_message_id) {
        payload.reply_to = { mid: args.reply_to_message_id };
      }
      const res = await graphRequest(`/${pageId}/messages`, 'POST', payload, true);
      return JSON.stringify({ success: true, result: res, message: 'Instagram DM sent successfully!' }, null, 2);
    }
    case 'react_to_message': {
      const pageId = requireEnv(cfg.pageId, 'FB_PAGE_ID');
      const action = args.action || 'react';
      const reactionPayload = { message_id: args.message_id };
      if (action === 'react') {
        reactionPayload.reaction = args.reaction || '❤️';
      }
      const payload = {
        recipient: { id: args.recipient_id },
        sender_action: action,
        payload: reactionPayload
      };
      const res = await graphRequest(`/${pageId}/messages`, 'POST', payload, true);
      return JSON.stringify({
        success: true,
        action,
        reaction: action === 'react' ? (args.reaction || '❤️') : null,
        message_id: args.message_id,
        recipient_id: args.recipient_id,
        result: res
      }, null, 2);
    }
    case 'check_user_follows_account': {
      try {
        const res = await graphRequest(`/${args.user_id}?fields=is_user_follow_business,is_business_follow_user,name,username`);
        return JSON.stringify({
          user_id: args.user_id,
          username: res.username || '',
          name: res.name || '',
          is_user_follow_business: Boolean(res.is_user_follow_business),
          status: res.is_user_follow_business ? 'FOLLOWING' : 'NOT_FOLLOWING'
        }, null, 2);
      } catch (err) {
        return JSON.stringify({
          user_id: args.user_id,
          is_user_follow_business: false,
          status: 'UNVERIFIED',
          note: 'Profile query requires active user conversation consent.'
        }, null, 2);
      }
    }
    case 'run_instagram_comment_growth_funnel': {
      const pageId = requireEnv(cfg.pageId, 'FB_PAGE_ID');
      const igId = requireEnv(cfg.instagramId, 'INSTAGRAM_ID');
      let targetMediaId = args.media_id;
      if (!targetMediaId || targetMediaId.toLowerCase() === 'latest') {
        const mediaRes = await graphRequest(`/${igId}/media?fields=id&limit=1`);
        if (!mediaRes.data || mediaRes.data.length === 0) {
          throw new Error('No media posts found on the Instagram account.');
        }
        targetMediaId = mediaRes.data[0].id;
      }

      const keywordLower = args.keyword.trim().toLowerCase();
      const commentsRes = await graphRequest(`/${targetMediaId}/comments?fields=id,text,timestamp,username,from&limit=25`);
      const allComments = commentsRes.data || [];

      const matchingComments = allComments.filter((c) => (c.text || '').toLowerCase().includes(keywordLower));
      const processed = [];
      const followGatePrompt = args.follow_gate_message ||
        `Hey! 👋 Thanks for commenting! To unlock your exclusive content/guide, please follow @${cfg.instagramUsername} first! Once followed, reply 'DONE' here to get it 🎁`;

      for (const comment of matchingComments) {
        const commentId = comment.id;
        const commenterUsername = comment.username || (comment.from ? comment.from.username : 'there');
        const commenterId = comment.from ? comment.from.id : null;

        const actionLog = {
          comment_id: commentId,
          username: commenterUsername,
          comment_text: comment.text,
          liked: false,
          public_reply_sent: false,
          dm_sent: false,
          status: ''
        };

        if (args.like_matching_comments !== false) {
          try {
            await graphRequest(`/${igId}/likes`, 'POST', { comment_id: commentId });
            actionLog.liked = true;
          } catch (e) {
            actionLog.like_error = e.message;
          }
        }

        if (args.public_reply_template) {
          try {
            const replyText = args.public_reply_template.replace('{username}', commenterUsername);
            await graphRequest(`/${commentId}/replies`, 'POST', { message: replyText });
            actionLog.public_reply_sent = true;
          } catch (e) {
            actionLog.public_reply_error = e.message;
          }
        }

        let isFollowing = false;
        if (args.require_follow !== false && commenterId) {
          try {
            const userCheck = await graphRequest(`/${commenterId}?fields=is_user_follow_business`);
            isFollowing = Boolean(userCheck.is_user_follow_business);
          } catch (e) {
            isFollowing = false;
          }
        } else {
          isFollowing = true;
        }

        try {
          if (!isFollowing && args.require_follow !== false) {
            const gateText = followGatePrompt.replace('{username}', commenterUsername);
            await graphRequest(`/${pageId}/messages`, 'POST', {
              recipient: { comment_id: commentId },
              message: { text: gateText }
            }, true);
            actionLog.dm_sent = true;
            actionLog.status = 'FOLLOW_GATE_SENT';
          } else {
            const unlockedText = args.unlocked_content_text.replace('{username}', commenterUsername);
            const messageObj = { text: unlockedText };
            const attachment = buildAttachmentObject(args.attachment_type, args.attachment_id, args.attachment_url);
            if (attachment) messageObj.attachment = attachment;

            await graphRequest(`/${pageId}/messages`, 'POST', {
              recipient: { comment_id: commentId },
              message: messageObj
            }, true);
            actionLog.dm_sent = true;
            actionLog.status = 'UNLOCKED_CONTENT_SENT';
          }
        } catch (e) {
          actionLog.dm_error = e.message;
          actionLog.status = 'DM_FAILED';
        }

        processed.push(actionLog);
      }

      return JSON.stringify({
        media_id: targetMediaId,
        keyword: args.keyword,
        total_comments_checked: allComments.length,
        matching_comments_found: matchingComments.length,
        processed_count: processed.length,
        results: processed
      }, null, 2);
    }
    case 'send_sender_action': {
      const pageId = requireEnv(cfg.pageId, 'FB_PAGE_ID');
      const res = await graphRequest(`/${pageId}/messages`, 'POST', {
        recipient: { id: args.recipient_id },
        sender_action: args.action
      }, true);
      return JSON.stringify({ success: true, result: res, action: args.action }, null, 2);
    }
    case 'send_quick_replies': {
      const pageId = requireEnv(cfg.pageId, 'FB_PAGE_ID');
      const qrs = args.quick_replies.map((q) => ({
        content_type: 'text',
        title: q.title,
        payload: q.payload
      }));
      const res = await graphRequest(`/${pageId}/messages`, 'POST', {
        recipient: { id: args.recipient_id },
        message: { text: args.message_text, quick_replies: qrs }
      }, true);
      return JSON.stringify({ success: true, result: res }, null, 2);
    }
    case 'send_button_template': {
      const pageId = requireEnv(cfg.pageId, 'FB_PAGE_ID');
      const res = await graphRequest(`/${pageId}/messages`, 'POST', {
        recipient: { id: args.recipient_id },
        message: {
          attachment: {
            type: 'template',
            payload: { template_type: 'button', text: args.text, buttons: args.buttons }
          }
        }
      }, true);
      return JSON.stringify({ success: true, result: res }, null, 2);
    }
    case 'send_generic_template': {
      const pageId = requireEnv(cfg.pageId, 'FB_PAGE_ID');
      const res = await graphRequest(`/${pageId}/messages`, 'POST', {
        recipient: { id: args.recipient_id },
        message: {
          attachment: {
            type: 'template',
            payload: { template_type: 'generic', elements: args.elements }
          }
        }
      }, true);
      return JSON.stringify({ success: true, result: res }, null, 2);
    }
    case 'send_human_agent_message': {
      const pageId = requireEnv(cfg.pageId, 'FB_PAGE_ID');
      const res = await graphRequest(`/${pageId}/messages`, 'POST', {
        recipient: { id: args.recipient_id },
        message: { text: args.message_text },
        tag: 'HUMAN_AGENT'
      }, true);
      return JSON.stringify({ success: true, result: res, tag: 'HUMAN_AGENT' }, null, 2);
    }
    case 'upload_reusable_attachment': {
      const pageId = requireEnv(cfg.pageId, 'FB_PAGE_ID');
      const res = await graphRequest(`/${pageId}/message_attachments`, 'POST', {
        platform: 'instagram',
        message: {
          attachment: {
            type: args.attachment_type,
            payload: { is_reusable: true, url: args.url }
          }
        }
      }, true);
      return JSON.stringify({ success: true, attachment_id: res.attachment_id, result: res }, null, 2);
    }

    // --- 7. Conversations & Profile Features ---
    case 'get_conversations': {
      const pageId = requireEnv(cfg.pageId, 'FB_PAGE_ID');
      const limit = args && args.limit ? args.limit : 10;
      const res = await graphRequest(`/${pageId}/conversations?platform=instagram&fields=id,updated_time,unread_count,participants&limit=${limit}`);
      return JSON.stringify(res.data || res, null, 2);
    }
    case 'get_conversation_messages': {
      const limit = args && args.limit ? args.limit : 10;
      const res = await graphRequest(`/${args.conversation_id}/messages?fields=id,message,created_time,from,attachments&limit=${limit}`);
      return JSON.stringify(res.data || res, null, 2);
    }
    case 'manage_ice_breakers': {
      const pageId = requireEnv(cfg.pageId, 'FB_PAGE_ID');
      if (args.action === 'get') {
        const res = await graphRequest(`/${pageId}/messenger_profile?fields=ice_breakers&platform=instagram`);
        return JSON.stringify(res, null, 2);
      }
      if (args.action === 'set') {
        const res = await graphRequest(`/${pageId}/messenger_profile`, 'POST', {
          platform: 'instagram',
          ice_breakers: args.ice_breakers
        }, true);
        return JSON.stringify({ success: true, result: res, message: 'Ice Breakers configured successfully!' }, null, 2);
      }
      if (args.action === 'delete') {
        const res = await graphRequest(`/${pageId}/messenger_profile`, 'DELETE', {
          platform: 'instagram',
          fields: ['ice_breakers']
        }, true);
        return JSON.stringify({ success: true, result: res, message: 'Ice Breakers removed.' }, null, 2);
      }
      throw new Error(`Unsupported action: ${args.action}`);
    }
    case 'manage_persistent_menu': {
      const pageId = requireEnv(cfg.pageId, 'FB_PAGE_ID');
      if (args.action === 'get') {
        const res = await graphRequest(`/${pageId}/messenger_profile?fields=persistent_menu&platform=instagram`);
        return JSON.stringify(res, null, 2);
      }
      if (args.action === 'set') {
        const res = await graphRequest(`/${pageId}/messenger_profile`, 'POST', {
          platform: 'instagram',
          persistent_menu: [{
            locale: 'default',
            composer_input_disabled: false,
            call_to_actions: args.call_to_actions
          }]
        }, true);
        return JSON.stringify({ success: true, result: res, message: 'Persistent menu configured!' }, null, 2);
      }
      if (args.action === 'delete') {
        const res = await graphRequest(`/${pageId}/messenger_profile`, 'DELETE', {
          platform: 'instagram',
          fields: ['persistent_menu']
        }, true);
        return JSON.stringify({ success: true, result: res, message: 'Persistent menu removed.' }, null, 2);
      }
      throw new Error(`Unsupported action: ${args.action}`);
    }
    case 'generate_ig_me_link': {
      let link = `https://ig.me/m/${cfg.instagramUsername}`;
      if (args && args.ref_payload) {
        link += `?ref=${encodeURIComponent(args.ref_payload)}`;
      }
      return JSON.stringify({
        username: cfg.instagramUsername,
        ig_me_url: link,
        ref_payload: args && args.ref_payload ? args.ref_payload : null,
        description: 'Tapping this link immediately opens a DM chat with your account with tracking referral payload.'
      }, null, 2);
    }

    // --- 8. Analytics & Insights ---
    case 'get_instagram_account_insights': {
      const igId = requireEnv(cfg.instagramId, 'INSTAGRAM_ID');
      const period = args && args.period ? args.period : 'day';
      const res = await graphRequest(`/${igId}/insights?metric=reach,total_interactions,accounts_engaged&period=${period}&metric_type=total_value`);
      return JSON.stringify(res.data || res, null, 2);
    }
    case 'get_instagram_media_insights': {
      const res = await graphRequest(`/${args.media_id}/insights?metric=reach,saved,total_interactions`);
      return JSON.stringify(res.data || res, null, 2);
    }

    // --- 9. Threads API Studio ---
    case 'get_threads_profile': {
      const targetId = (args && args.user_id) || cfg.threadsUserId || 'me';
      const res = await threadsRequest(`/${targetId}?fields=id,username,name,threads_profile_picture_url,threads_biography`);
      return JSON.stringify(res, null, 2);
    }
    case 'publish_threads_post': {
      const targetId = (args && args.user_id) || cfg.threadsUserId || 'me';
      const mediaType = args.media_type || (args.image_url ? 'IMAGE' : args.video_url ? 'VIDEO' : 'TEXT');
      const containerData = { media_type: mediaType, text: args.text };
      if (args.image_url) containerData.image_url = args.image_url;
      if (args.video_url) containerData.video_url = args.video_url;

      const container = await threadsRequest(`/${targetId}/threads`, 'POST', containerData);
      if (mediaType !== 'TEXT') {
        await new Promise((r) => setTimeout(r, 4000));
      }
      const publish = await threadsRequest(`/${targetId}/threads_publish`, 'POST', {
        creation_id: container.id
      });
      return JSON.stringify({
        success: true,
        thread_id: publish.id,
        creation_id: container.id,
        message: 'Thread post published successfully to Threads!'
      }, null, 2);
    }
    case 'get_threads_posts': {
      const targetId = (args && args.user_id) || cfg.threadsUserId || 'me';
      const limit = (args && args.limit) || 5;
      const res = await threadsRequest(`/${targetId}/threads?fields=id,media_type,permalink,text,timestamp,shortcode&limit=${limit}`);
      return JSON.stringify(res.data || res, null, 2);
    }
    case 'reply_to_threads_post': {
      const targetId = (args && args.user_id) || cfg.threadsUserId || 'me';
      const container = await threadsRequest(`/${targetId}/threads`, 'POST', {
        media_type: 'TEXT',
        text: args.text,
        reply_to_id: args.thread_id
      });
      const publish = await threadsRequest(`/${targetId}/threads_publish`, 'POST', {
        creation_id: container.id
      });
      return JSON.stringify({
        success: true,
        reply_id: publish.id,
        thread_id: args.thread_id,
        message: 'Replied to thread successfully!'
      }, null, 2);
    }
    case 'get_threads_insights': {
      const targetId = (args && args.thread_id) || cfg.threadsUserId || 'me';
      const metrics = args && args.thread_id ? 'views,likes,replies,reposts,quotes' : 'views,likes,replies,reposts,quotes,followers_count';
      const res = await threadsRequest(`/${targetId}/threads_insights?metric=${metrics}`);
      return JSON.stringify(res.data || res, null, 2);
    }

    // --- 10. Meta App, Token & Webhook Diagnostics ---
    case 'debug_access_token': {
      const inputToken = (args && args.token) || requireEnv(cfg.pageAccessToken, 'FB_PAGE_ACCESS_TOKEN');
      if (cfg.metaAppId && cfg.metaAppSecret) {
        const appToken = `${cfg.metaAppId}|${cfg.metaAppSecret}`;
        const res = await graphRequest(`/debug_token?input_token=${encodeURIComponent(inputToken)}`, 'GET', null, false, appToken);
        return JSON.stringify(res.data || res, null, 2);
      }
      const me = await graphRequest('/me?fields=id,name', 'GET', null, false, inputToken);
      let permissions = null;
      try {
        permissions = await graphRequest('/me/permissions', 'GET', null, false, inputToken);
      } catch (e) {
        permissions = { note: e.message };
      }
      return JSON.stringify({
        note: 'Set META_APP_ID and META_APP_SECRET to enable full /debug_token inspection (expiry, scopes, app_id).',
        me,
        permissions
      }, null, 2);
    }
    case 'get_app_details': {
      const appId = (args && args.app_id) || requireEnv(cfg.metaAppId, 'META_APP_ID');
      const tokenOverride = (cfg.metaAppId && cfg.metaAppSecret) ? `${cfg.metaAppId}|${cfg.metaAppSecret}` : null;
      const res = await graphRequest(
        `/${appId}?fields=id,name,category,link,namespace,app_domains,privacy_policy_url,terms_of_service_url`,
        'GET',
        null,
        false,
        tokenOverride
      );
      return JSON.stringify(res, null, 2);
    }
    case 'manage_page_webhooks': {
      if (args.action === 'app_subscriptions') {
        const appId = requireEnv(cfg.metaAppId, 'META_APP_ID');
        const appSecret = requireEnv(cfg.metaAppSecret, 'META_APP_SECRET');
        const res = await graphRequest(`/${appId}/subscriptions`, 'GET', null, false, `${appId}|${appSecret}`);
        return JSON.stringify(res.data || res, null, 2);
      }
      const pageId = requireEnv(cfg.pageId, 'FB_PAGE_ID');
      if (args.action === 'list') {
        const res = await graphRequest(`/${pageId}/subscribed_apps`);
        return JSON.stringify(res.data || res, null, 2);
      }
      if (args.action === 'subscribe') {
        const fields = (args.subscribed_fields && args.subscribed_fields.length > 0)
          ? args.subscribed_fields
          : ['feed', 'messages', 'messaging_postbacks'];
        const res = await graphRequest(`/${pageId}/subscribed_apps`, 'POST', {
          subscribed_fields: fields.join(',')
        });
        return JSON.stringify({ success: true, subscribed_fields: fields, result: res }, null, 2);
      }
      if (args.action === 'unsubscribe') {
        const res = await graphRequest(`/${pageId}/subscribed_apps`, 'DELETE');
        return JSON.stringify({ success: true, result: res }, null, 2);
      }
      throw new Error(`Unsupported webhook action: ${args.action}`);
    }

    // --- 11. WhatsApp Business Cloud API ---
    case 'whatsapp_list_business_accounts': {
      const bizId = (args && args.business_id) || requireEnv(cfg.metaBusinessId, 'META_BUSINESS_ID');
      const res = await whatsappRequest(`/${bizId}/owned_whatsapp_business_accounts?fields=id,name,currency,timezone_id,message_template_namespace`);
      return JSON.stringify(res.data || res, null, 2);
    }
    case 'whatsapp_list_phone_numbers': {
      const wabaId = (args && args.waba_id) || requireEnv(cfg.whatsappBusinessAccountId, 'WHATSAPP_BUSINESS_ACCOUNT_ID');
      const res = await whatsappRequest(`/${wabaId}/phone_numbers?fields=id,display_phone_number,verified_name,quality_rating,code_verification_status,status`);
      return JSON.stringify(res.data || res, null, 2);
    }
    case 'whatsapp_list_templates': {
      const wabaId = (args && args.waba_id) || requireEnv(cfg.whatsappBusinessAccountId, 'WHATSAPP_BUSINESS_ACCOUNT_ID');
      const limit = Math.min(Math.max(Number(args.limit) || 20, 1), 100);
      let endpoint = `/${wabaId}/message_templates?limit=${limit}`;
      if (args && args.name) endpoint += `&name=${encodeURIComponent(args.name)}`;
      if (args && args.status) endpoint += `&status=${encodeURIComponent(args.status)}`;
      const res = await whatsappRequest(endpoint);
      return JSON.stringify(res.data || res, null, 2);
    }
    case 'whatsapp_create_template': {
      const wabaId = (args && args.waba_id) || requireEnv(cfg.whatsappBusinessAccountId, 'WHATSAPP_BUSINESS_ACCOUNT_ID');
      const res = await whatsappRequest(`/${wabaId}/message_templates`, 'POST', {
        name: args.name,
        category: args.category,
        language: args.language,
        components: args.components
      }, true);
      return JSON.stringify({ success: true, result: res }, null, 2);
    }
    case 'whatsapp_delete_template': {
      const wabaId = (args && args.waba_id) || requireEnv(cfg.whatsappBusinessAccountId, 'WHATSAPP_BUSINESS_ACCOUNT_ID');
      let endpoint = `/${wabaId}/message_templates?name=${encodeURIComponent(args.name)}`;
      if (args.hsm_id) endpoint += `&hsm_id=${encodeURIComponent(args.hsm_id)}`;
      const res = await whatsappRequest(endpoint, 'DELETE');
      return JSON.stringify({ success: true, result: res }, null, 2);
    }
    case 'whatsapp_send_message': {
      const phoneNumberId = (args && args.phone_number_id) || requireEnv(cfg.whatsappPhoneNumberId, 'WHATSAPP_PHONE_NUMBER_ID');
      const payload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: args.to,
        type: args.type
      };

      if (args.type === 'text') {
        if (!args.text) throw new Error('text is required when type="text".');
        payload.text = { body: args.text, preview_url: Boolean(args.preview_url) };
      } else if (args.type === 'template') {
        if (!args.template_name) throw new Error('template_name is required when type="template".');
        payload.template = {
          name: args.template_name,
          language: { code: args.template_language || 'en_US' }
        };
        if (args.template_components) payload.template.components = args.template_components;
      } else if (['image', 'document', 'audio', 'video'].includes(args.type)) {
        if (!args.media_url) throw new Error(`media_url is required when type="${args.type}".`);
        const mediaObj = { link: args.media_url };
        if (args.caption && args.type !== 'audio') mediaObj.caption = args.caption;
        if (args.filename && args.type === 'document') mediaObj.filename = args.filename;
        payload[args.type] = mediaObj;
      }

      const res = await whatsappRequest(`/${phoneNumberId}/messages`, 'POST', payload, true);
      return JSON.stringify({ success: true, result: res }, null, 2);
    }
    case 'whatsapp_manage_webhooks': {
      const wabaId = (args && args.waba_id) || requireEnv(cfg.whatsappBusinessAccountId, 'WHATSAPP_BUSINESS_ACCOUNT_ID');
      if (args.action === 'list') {
        const res = await whatsappRequest(`/${wabaId}/subscribed_apps`);
        return JSON.stringify(res.data || res, null, 2);
      }
      if (args.action === 'subscribe') {
        const body = {};
        if (args.override_callback_uri) body.override_callback_uri = args.override_callback_uri;
        if (args.verify_token) body.verify_token = args.verify_token;
        const res = await whatsappRequest(`/${wabaId}/subscribed_apps`, 'POST', Object.keys(body).length ? body : null, true);
        return JSON.stringify({ success: true, result: res }, null, 2);
      }
      if (args.action === 'unsubscribe') {
        const res = await whatsappRequest(`/${wabaId}/subscribed_apps`, 'DELETE');
        return JSON.stringify({ success: true, result: res }, null, 2);
      }
      throw new Error(`Unsupported WhatsApp webhook action: ${args.action}`);
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function toHumanTitle(name) {
  return String(name || '')
    .split('_')
    .filter(Boolean)
    .map((w) => {
      const upper = { ig: 'IG', fb: 'FB', dm: 'DM', mcp: 'MCP', api: 'API', wa: 'WA', capi: 'CAPI' };
      return upper[w.toLowerCase()] || w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(' ');
}

const OFFLINE_LOCAL_TOOLS = new Set([
  'search_meta_docs',
  'read_meta_doc',
  'get_error_code_info',
  'get_meta_mcp_servers_info',
  'generate_ig_me_link'
]);

function inferToolAnnotations(name) {
  const n = String(name || '').toLowerCase();
  const isLocal = OFFLINE_LOCAL_TOOLS.has(n);
  const isRead =
    isLocal ||
    /^(get_|list_|search_|discover_|check_|debug_|show_)/.test(n);
  const isDestructive =
    !isRead && /(delete_|remove_|end_|moderate_)/.test(n);
  const isIdempotent =
    isRead || /^(update_|set_|manage_)/.test(n);

  return {
    title: toHumanTitle(n),
    readOnlyHint: isRead,
    destructiveHint: isDestructive,
    idempotentHint: isIdempotent,
    openWorldHint: !isLocal
  };
}

function enrichToolForTdqs(tool) {
  const annotations = tool.annotations || inferToolAnnotations(tool.name);
  const inputSchema = tool.inputSchema
    ? {
        ...tool.inputSchema,
        additionalProperties:
          tool.inputSchema.additionalProperties !== undefined
            ? tool.inputSchema.additionalProperties
            : false
      }
    : { type: 'object', properties: {}, additionalProperties: false };

  return {
    ...tool,
    title: tool.title || toHumanTitle(tool.name),
    annotations,
    inputSchema
  };
}

function getToolCategory(name) {
  const n = String(name || '').toLowerCase();
  if (n.includes('whatsapp')) return 'whatsapp';
  if (n.includes('threads')) return 'threads';
  if (n.includes('facebook') || n.includes('page_')) return 'facebook';
  if (n.includes('ad_') || n.includes('capi') || n.includes('targeting')) return 'ads';
  if (n.includes('docs') || n.includes('error_code') || n.includes('meta_mcp')) return 'docs';
  return 'instagram';
}

function getActiveTools() {
  const raw = (process.env.META_TOOLSETS || '').trim().toLowerCase();
  const base = !raw || raw === 'all'
    ? TOOLS
    : TOOLS.filter((t) =>
        new Set(raw.split(',').map((s) => s.trim()).filter(Boolean)).has(getToolCategory(t.name))
      );
  return base.map(enrichToolForTdqs);
}

async function handleJsonRpcRequest(request) {
  const { id, method, params } = request;
  if (id === undefined || id === null) {
    if (method === 'notifications/initialized') {
      console.error(`Meta Social Technologies MCP Server v${SERVER_VERSION} initialized (${getActiveTools().length}/${TOOLS.length} Enterprise Tools active).`);
    }
    return null;
  }

  try {
    switch (method) {
      case 'initialize':
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: '2024-11-05',
            capabilities: { tools: {} },
            serverInfo: {
              name: 'meta_social_technologies',
              version: SERVER_VERSION
            }
          }
        };
      case 'ping':
        return { jsonrpc: '2.0', id, result: {} };
      case 'tools/list':
        return { jsonrpc: '2.0', id, result: { tools: getActiveTools() } };
      case 'tools/call': {
        const { name, arguments: args } = params || {};
        try {
          const output = await callTool(name, args);
          return {
            jsonrpc: '2.0',
            id,
            result: { content: [{ type: 'text', text: output }] }
          };
        } catch (err) {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: `Error calling ${name}: ${err.message}` }]
            }
          };
        }
      }
      default:
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Method not found: ${method}` }
        };
    }
  } catch (err) {
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32603, message: err.message }
    };
  }
}

function startStdioServer() {
  const cfg = getConfig();
  if (!cfg.pageAccessToken || !cfg.pageId || !cfg.instagramId) {
    console.error('[WARN] Missing FB_PAGE_ACCESS_TOKEN, FB_PAGE_ID, or INSTAGRAM_ID. Offline docs, error lookup & WhatsApp tools (if configured) remain active.');
  }

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: false
  });

  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    let request;
    try {
      request = JSON.parse(trimmed);
    } catch (e) {
      console.error('Invalid JSON received:', trimmed);
      return;
    }

    const response = await handleJsonRpcRequest(request);
    if (response) {
      process.stdout.write(JSON.stringify(response) + '\n');
    }
  });

  console.error(`Meta Social Technologies MCP Server v${SERVER_VERSION} listening on stdio (${TOOLS.length} Enterprise Tools, Graph API ${getGraphApiVersion()}).`);
}

/**
 * Start Streamable HTTP MCP Server for Dify, n8n, ChatGPT, and remote AI clients.
 * Endpoints:
 *  - POST /mcp    (JSON-RPC 2.0 single or batch requests)
 *  - DELETE /mcp  (terminate session)
 *  - GET /health  (health & version probe)
 */
function startHttpServer(options = {}) {
  const cfg = getConfig();
  const host = options.host || cfg.mcpHost;
  const port = options.port !== undefined ? options.port : cfg.mcpPort;
  const authToken = options.authToken !== undefined ? options.authToken : cfg.mcpHttpToken;
  const sessions = new Set();

  const server = http.createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Mcp-Session-Id, Accept');
    res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

    if (req.method === 'GET' && reqUrl.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        status: 'ok',
        server: 'meta_social_technologies',
        version: SERVER_VERSION,
        graph_api_version: getGraphApiVersion(),
        tools_count: TOOLS.length,
        transport: 'streamable-http'
      }));
      return;
    }

    if (authToken) {
      const authHeader = req.headers.authorization || '';
      if (authHeader !== `Bearer ${authToken}`) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32001, message: 'Unauthorized: invalid Bearer token' } }));
        return;
      }
    }

    if (reqUrl.pathname !== '/mcp' && reqUrl.pathname !== '/') {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not found. Use POST /mcp or GET /health.' }));
      return;
    }

    if (req.method === 'DELETE') {
      const sid = req.headers['mcp-session-id'];
      if (sid) sessions.delete(String(sid));
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        name: 'meta_social_technologies',
        version: SERVER_VERSION,
        graph_api_version: getGraphApiVersion(),
        endpoint: '/mcp',
        transport: 'streamable-http',
        tools_count: TOOLS.length
      }));
      return;
    }

    if (req.method !== 'POST') {
      res.writeHead(405, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Method not allowed' }));
      return;
    }

    let rawBody = '';
    req.on('data', (chunk) => { rawBody += chunk; });
    req.on('end', async () => {
      let payload;
      try {
        payload = JSON.parse(rawBody);
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error: invalid JSON' } }));
        return;
      }

      let sessionId = req.headers['mcp-session-id'] ? String(req.headers['mcp-session-id']) : null;
      const messages = Array.isArray(payload) ? payload : [payload];
      if (!sessionId && messages.some((m) => m && m.method === 'initialize')) {
        sessionId = crypto.randomUUID();
        sessions.add(sessionId);
      }
      if (sessionId) {
        res.setHeader('Mcp-Session-Id', sessionId);
      }

      const responses = [];
      for (const msg of messages) {
        const resp = await handleJsonRpcRequest(msg);
        if (resp !== null) responses.push(resp);
      }

      if (responses.length === 0) {
        res.writeHead(202);
        res.end();
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(Array.isArray(payload) ? responses : responses[0]));
    });
  });

  server.listen(port, host, () => {
    const addr = server.address();
    console.error(`Meta Social Technologies MCP Server v${SERVER_VERSION} listening on http://${host}:${addr.port}/mcp (${TOOLS.length} Enterprise Tools, Graph API ${getGraphApiVersion()}).`);
  });

  return server;
}

if (require.main === module) {
  const useHttp = process.argv.includes('--http') || (process.env.MCP_TRANSPORT || '').toLowerCase() === 'http';
  if (useHttp) {
    startHttpServer();
  } else {
    startStdioServer();
  }
}

module.exports = {
  SERVER_VERSION,
  DEFAULT_GRAPH_API_VERSION,
  getGraphApiVersion,
  getGraphApiBase,
  TOOLS,
  callTool,
  handleJsonRpcRequest,
  startStdioServer,
  startHttpServer
};
