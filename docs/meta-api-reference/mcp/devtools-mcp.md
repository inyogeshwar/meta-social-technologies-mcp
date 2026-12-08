# Meta Social Technologies MCP


For developers building apps and integrations on the Meta Social Technologies Developer Platform (developers.facebook.com) — the Meta Social Technologies MCP server helps you manage the Meta apps and integrations you build there. It gives your AI agent and IDE assistant a single entry point for that day-to-day work. It enables an agent to read your app configuration, monitor API health, check App Review status, configure webhook subscriptions, look up the API changelog, and search developer documentation.

**Note:** **Note:** Meta Social Technologies MCP was formerly known as Meta Developer Tools MCP. The server endpoint and the `devtools_` tool name prefix are unchanged, so existing client configurations keep working.

## Overview
The following table summarizes the server details:

| Attribute | Value |
|---|---|
| Server name | `Meta Social Technologies` |
| Transport | Streamable HTTP |
| Endpoint | `https://mcp.facebook.com/devtools` |
| Authentication | Meta developer account sign-in (OAuth) |
| Client ID | Not required. The server recognizes supported clients automatically. |
| Redirect URI | Not required. You don't create or configure a Meta app for this server. |
| Supported clients | Claude Code, Claude Desktop, ChatGPT, Codex CLI, Codex app, Cursor app, Cursor CLI |
| Status | Beta - interface and tool set may change |

## Before you begin

To use this server, you need:

- A Meta account with a developer, admin, or tester role on the apps you want to manage.
- One of the supported clients listed above, on a current version.

The server is rolling out gradually and may not be available to everyone yet. If your account doesn't have access, signing in returns "It looks like this app isn't available".

## Connect your client

To connect a supported client and complete OAuth authorization, follow [Connect an MCP client to Meta](https://developers.facebook.com/documentation/mcp/connect-an-mcp-client). Use the server name and endpoint from the [Overview](#overview). This server doesn't require a client ID, so use [automatic registration](https://developers.facebook.com/documentation/mcp/connect-an-mcp-client#automatic-registration).

## Scopes

Each connected app supports two scopes:

| Scope | Access |
|---|---|
| **Read** | Read-only access to everything the server exposes: app configuration and settings, App Review status, compliance status, API usage and health, and webhook topics and subscriptions. |
| **Manage** | Everything in Read, plus write actions: creating, updating, and deleting webhook subscriptions, sending test payloads, adding a permission to App Review, and, with the [app lifecycle tools](#app-lifecycle-tools), creating an app and adding a use case to an app. |

Sending a test payload requires **Manage** even though it stores nothing, because it makes Meta deliver a real event to your callback URL. Keeping it out of **Read** means a read-only grant can never be steered into triggering deliveries.

Anything involving a Business Portfolio also requires the optional `business_management` scope: listing portfolios, linking an app to one, and creating one. If you decline it, every other tool keeps working, but portfolio listings come back empty and linking and creation fail. You can grant the scope later.

You set the scopes per app, and revoke access, on Facebook under **Settings** > **Your Activity** > **Business Integrations**.

## Verify your connection

Ask the agent to list the tools it has from this server, using the name you gave it when you connected. Then run a read-only tool, such as `devtools_app_list` to list your apps or `devtools_api_changelog` to look up available changelog products.

## Rate limits

Requests are rate limited per app and per user to protect the platform. If you exceed the limit, the tool returns a rate-limit error; retry after a short wait.

## Tools

The Meta Social Technologies MCP exposes the core tools below. Each tool is namespaced with the `devtools_` prefix. Most app-scoped tools take an `app_id` and require the **Read** or **Manage** scope; the changelog, documentation, skill-invocation, and feedback tools work without app-scoped permissions.

The [app lifecycle tools](#app-lifecycle-tools) are the exception to the `app_id` rule, because they are how an app comes to exist in the first place.

### `devtools_discovery`

Search Meta developer documentation for API guides, references, and tutorials, or list Meta's public MCP servers. Use this when an agent needs to find the right doc to answer a how-to question or ground its next step, or to find the server for another Meta product. Works without app-scoped permissions.

**Actions:** `search_docs`, `list_mcp_servers`

**Example prompt:** "Search the Meta developer docs for how to set up WhatsApp Cloud API webhooks."

### `devtools_docs`

Read a Meta developer documentation page in full, as Markdown, after finding it with `devtools_discovery`. Long pages are returned in parts that the agent reads in order. Use this when a search result's excerpt isn't enough and the agent needs the page's parameters, steps, or code. Works without app-scoped permissions.

**Actions:** `full_document`

**Example prompt:** "Find the WhatsApp Cloud API webhooks setup guide and read the whole page."

### `devtools_app_list`

List the Meta apps you can access through the Meta Social Technologies MCP server. Returns the apps where you hold a developer, admin, or tester role and have granted the server access, along with the permissions you granted (read or manage) and your role on each app. Supports pagination. Use this first to discover the `app_id` values the other tools need.

**Actions:** `list`

**Example prompt:** "List all the Meta apps I have access to."

### `devtools_app`

Inspect the settings, permissions, and configuration of a Meta app. Use this when an agent needs to know how an app is set up; its basic and advanced settings, security configuration, platform restrictions, or data protection officer details.

**Actions:** `basic_settings`, `advanced_settings`, `security`, `restrictions`, `data_protection_officer`

**Example prompt:** "Show the basic settings and security configuration for app 1234567890."

### `devtools_app_review`

Check App Review for the permissions and features your app requests. Use this when an agent needs to look up the status of a review, see what an app is approved for, or understand what's required to submit. To check one permission or feature, pass its name with `privileges`: the result shows the app's current access, the use cases that include it, and whether it can be added to App Review now or what is blocking it. This works whether or not the app has an App Review request.

**Actions:** `status`, `history`, `privileges`, `requirements`

**Example prompt:** "What's the App Review status for app 1234567890, and which permissions is it approved for?"

### `devtools_app_review_manage`

Add one permission or feature to your app's App Review request, or to a new draft request if there isn't one. The tool asks you to confirm before it acts. It never submits the request, grants access, turns on Standard access, or adds use cases; you review and submit the request from the App Dashboard. A permission the App Dashboard wouldn't let you request yet is refused with the reason, which `devtools_app_review` `privileges` also shows. On an app with use cases, pass a configured use case that includes the permission. Requires the **Manage** scope and an admin role on the app.

**Actions:** `add_to_app_review`

**Example prompt:** "Check whether app 1234567890 can request pages_show_list, and if it can, add it to App Review."

### `devtools_compliance`

Check the compliance status of a Meta app, open required actions, violations, and recommendations. Use this when an agent needs to confirm an app is in good standing before launching a feature or submitting for review.

**Actions:** `status`

**Example prompt:** "Check whether app 1234567890 has any open compliance actions or violations."

### `devtools_api_usage`

Monitor API health for a Meta app so an agent has operational visibility into an integration. Use this to see whether an app is approaching its rate limits, how much call volume it's driving, and which APIs it depends on are deprecated.

**Actions:** `rate_limits`, `call_volume`, `deprecations`

**Example prompt:** "Is app 1234567890 close to any rate limits, and are there deprecations I should plan for?"

### `devtools_webhook_list`

List the webhook topics available to a Meta app and the subscriptions currently configured on it, including the subscribed fields. Use this to see what an app can subscribe to and what it's already receiving.

**Actions:** `list_topics`, `list_subscriptions`

**Example prompt:** "List the webhook topics and current subscriptions for app 1234567890."

### `devtools_webhook_manage`

Create, update, and delete webhook subscriptions on a Meta app. Use this when an agent is wiring an app to receive updates from a Meta product (for example, Messenger Platform message events or WhatsApp Cloud API events). Subscribing requires a live HTTPS callback URL that passes Meta's verification. Requires the **Manage** scope.

**Actions:** `subscribe`, `unsubscribe`, `update_fields`

**Example prompt:** "Subscribe app 1234567890 to the page topic for the feed and messages fields, using https://example.com/webhook as the callback URL."

### `devtools_webhook_test`

Send a test payload to a webhook subscription so you can verify the receiving endpoint is reachable and handles the event correctly. Use this during initial integration and after callback-URL changes. The field must belong to an active subscription on the topic. List subscriptions first to find valid topic and field combinations. Requires the **Manage** scope, because it makes Meta deliver a real event to your callback URL.

**Actions:** `test_send`

**Example prompt:** "Send a test event to the messages field on the page topic for app 1234567890."

### `devtools_api_changelog`

Find Meta platform changelog products and their public changelog and RSS URLs, so an agent can point a developer to "what changed recently?" without browsing manually. Works without app-scoped permissions.

**Actions:** `list_products`, `get_changelog_url`, `get_rss_url`

**Example prompt:** "What changelog products are available, and what's the RSS feed URL for business messaging?"

### `devtools_skill_invocation`

Record the start and end of a Meta Social Technologies skill so completion rates can be measured. This is an advisory marker that agents emit around a workflow; it does not read or change anything about your apps, needs no app permissions, and does not affect what any other tool can do. You will normally see it used automatically rather than invoking it yourself.

**Actions:** `start`, `end`

### `devtools_feedback`

Report how this server's tools worked at the end of a skill run, or after a tool call failed: whether the server helped, which tools or actions were useful, and an optional comment. Like `devtools_skill_invocation`, it doesn't read or change anything about your apps and needs no app permissions. Agents normally send it for you at the end of a skill run.

**Actions:** `submit`

## App lifecycle tools

The six tools below set an app up, rather than inspect one that already exists. Together they cover the work that otherwise sends you out of your editor and into the App Dashboard: create an app, see what it can do, add a use case, find or create a Business Portfolio, and link the two.

The four tools that make changes ask you to confirm before they act. Creating an app and creating a Business Portfolio are each limited to 15 calls per day. Attempts count toward that limit before they run, so a confirmation you decline still uses one.

### `devtools_app_create`

Create a new Meta app on your developer account. The app starts in development mode with no use cases and no Business Portfolio, which is what the rest of the tools on this page configure. Returns the new `app_id`. Creates one app per call. The app secret is never returned; retrieve it from the App Dashboard, where it stays behind re-authentication.

**Actions:** `create_app`

**Example prompt:** "Create a Meta app called Orders Bot with contact email dev@example.com."

### `devtools_app_use_cases`

List the use cases configured on an app, or the use cases still available to add to it. Each entry carries its key, title, description, learn-more link, and the privileges it requires or optionally includes. Use this before adding a use case so the agent picks a key that exists and you can see what it grants.

**Actions:** `list_configured`, `list_available`

**Example prompt:** "What use cases can I still add to app 1234567890?"

### `devtools_app_use_cases_manage`

Add a use case to an app. Adding a use case grants the privileges that come with it, and this server cannot remove it afterwards, so the tool asks you to confirm and is marked as destructive to your agent.

**Actions:** `add_use_case`

**Example prompt:** "Add the WhatsApp Business Messaging use case to app 1234567890."

### `devtools_business_list`

List the Business Portfolios you granted this connection access to. The list mirrors your consent screen rather than only the portfolios you can add an app to, and each entry reports whether you can add assets to it. That lets an agent tell "you did not grant access to this portfolio" apart from "you cannot add assets to this portfolio", which need different fixes. Supports pagination.

**Actions:** `list`

**Example prompt:** "Which Business Portfolios can I link an app to?"

### `devtools_business_create`

Create a new Business Portfolio. Use this when you have no portfolio that can take an app. Requires the `business_management` scope on all targets, because the portfolio being created has no ID to scope the grant to yet. Returns the new `business_id` and name; the contact details you supply are never returned.

**Actions:** `create_business`

**Example prompt:** "Create a Business Portfolio called Example Retail for me."

### `devtools_app_business_manage`

Link an existing app to a Business Portfolio. Requires that you can manage the app, manage the portfolio, and add assets to that portfolio. An app already owned by the portfolio comes back as already linked rather than as an error; an app owned by a different portfolio is rejected, because moving it is not something this server does.

**Actions:** `link_app_to_business`

**Example prompt:** "Link app 1234567890 to Business Portfolio 9876543210."

## Feedback

If you have feedback or want to see more tools, [share your feedback](https://forms.gle/6MUgLiWU2PWVtjeM6).

## Related

- [MCP overview](https://developers.facebook.com/documentation/mcp)
- [Connect an MCP client to Meta](https://developers.facebook.com/documentation/mcp/connect-an-mcp-client)
