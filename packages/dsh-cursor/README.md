# Cursor subscription for DeepSeek Harness

Use the models included in a Cursor subscription from DeepSeek Harness. The
plugin registers a `cursor` LLM provider and adds a **Cursor** entry to the left
sidebar.

The provider talks to Cursor's own agent protocol directly. It does **not** run
`cursor-agent -p ...` or otherwise send prompts through the Cursor CLI. Cursor's
built-in tools are disabled; DeepSeek Harness tools are advertised to Cursor as
MCP tools, executed by the harness under its normal permissions, and returned
to the model on the next request.

This is an unofficial integration with Cursor's private protocol. It is not
affiliated with or endorsed by Cursor.

## Install

This plugin is published from the
[haisheng2017/dsh-plugins](https://github.com/haisheng2017/dsh-plugins)
monorepo. Enable **Custom plugin indexes** under **Experimental plugins**, add
`https://github.com/haisheng2017/dsh-plugins` as an index source in **Plugins →
Discover**, and install **Cursor** from the resulting market entry. The index
points at this package under `packages/dsh-cursor`.

Once an npm release is published, it can also be installed with:

```sh
dsh plugin --profile web add @haisheng2017/dsh-cursor
```

## Requirements

- DeepSeek Harness `0.3.0-rc.1` (the plugin declares `engines.dsh`)
- Node.js 22.13 or newer
- A Cursor account and a logged-in `cursor-agent` on this machine
- A profile with the LLM service, such as the standard Web profile

Sign in once in a terminal if `cursor-agent status` is not logged in:

```sh
cursor-agent login
```

The plugin reuses that local login. It reads the stored cursor-agent login from
the macOS Keychain and/or `~/.cursor/auth.json` (preferring the later expiry). It
never shows the token in the sidebar or stores it in plugin configuration.

## Use

Open **Cursor** in the left sidebar. The panel shows:

- whether the local Cursor login was found, its source, and the token expiry;
- the account and the models Cursor currently offers to it;
- a **Cursor account usage** card: plan, billing-cycle reset, included usage
  percentages, on-demand spend, and last-24-hour token totals from Cursor's
  dashboard;
- a **Quick test** that sends a short prompt through the registered `cursor`
  provider;
- a **Set as default** action for new sessions;
- the filterable model list used by the quick test and default selection; it
  opens on the current Cursor default when one is set.

To use Cursor in a conversation, choose the **Cursor** group and a model in the
composer model picker (or `/model`). Existing conversations keep their own
model choice. Cursor's non-reasoning parameter combinations, currently Fast and
Context, are exposed as separate flat model entries; reasoning effort stays in
DSH's **Effort** item.

The account usage card is account-wide, not just this conversation. The DSH
chat's own token and context displays remain per request/session. Cursor usage
data is cached for 15 seconds; **Refresh** bypasses the cache.

The **Auto** model is added locally with Cursor's wire id `default`. Other base
model ids, display names, context sizes and reasoning efforts come from
Cursor's account model catalog; non-reasoning parameter combinations are
flattened as described below. Cursor's Free plan may only allow a subset of
the listed models; Cursor's rejection message is surfaced in the UI.

## Account usage

The panel reads Cursor's private dashboard RPCs with the same subscription
token:

- `GetCurrentPeriodUsage`: billing cycle and included-usage percentages;
- `GetPlanInfo`: plan name and unified-billing flag;
- `GetHardLimit`: on-demand spend limit;
- `GetFilteredUsageEvents`: last 24 hours of usage-event aggregates.

The owner-only `/cursor` RPC `state` response includes the aggregated `usage`
object: `plan`, `merged`, `period` (start/reset and three usage percentages),
`onDemand`, `events` (call count and input/output/cache-read/cache-write token
totals), `problems`, and `fetchedAt`. The usage object does not include
credentials, account identifiers from usage events, conversation IDs, or
usage-event IDs. A failed dashboard read is reported in `problems`; model calls
and other panel data keep working.

## Model variants

Cursor's non-reasoning parameter combinations are exposed as separate models in
the composer model picker and the Cursor sidebar's model list. For example,
Grok 4.7 becomes four entries:

- Grok 4.7 · Fast · 256K
- Grok 4.7 · Standard · 256K
- Grok 4.7 · Fast · 500K
- Grok 4.7 · Standard · 500K

**Fast** is flattened for Grok 4.5, Grok 4.6, Grok 4.7 and Composer 2.5;
**Context** is flattened for Grok 4.7 (256K / 500K) and Amazon Ergo
(300K / 1M). Models without those parameters remain single entries. The
sidebar's model count includes every flat entry.

Cursor's default combination keeps the original model id (for example
`grok-4.7`), so existing conversations and saved defaults keep working. Other
combinations get a deterministic id such as
`grok-4.7[context=500k,fast=true]`. Flat models use only DSH's native
provider/model selection, so per-conversation choices and forks are recorded in
the normal session log.

For models that expose reasoning levels, **Effort** remains a separate item in
the same model menu and is part of DSH's native model selection. Reasoning
levels are not flattened into model names.

## How requests are sent

For each model call the host adapter:

1. Converts the committed DeepSeek Harness messages, system prompt, and current
   tool declarations into Cursor's agent request.
2. Opens a Cursor `agent.v1.AgentService/Run` stream with the local subscription
   access token. List models uses `AvailableModels` and `GetUsableModels`.
3. Streams Cursor's reasoning and text back as normal DSH `reasoning-delta`,
   `text-delta`, `block-end`, `usage`, and `finish` chunks.
4. When Cursor calls a harness tool, ends the DSH assistant message with a
   normal `tool-call` block and finishes with `tool-calls`. The harness executes
   the tool. The next request rebuilds a Cursor run from the transcript plus the
   tool result and a deterministic continuation prompt.
5. Cancels the Cursor run after the request so no run is kept open between DSH
   steps, restarts, forks, or compactions.

Every request is self-contained. That costs more input tokens than keeping a
Cursor run parked, but it behaves consistently across Cursor's HTTP/2 and
HTTP/1.1 transports and survives DSH restarts and forks.

## Images, files, tokens, and compaction

- **Images:** Each Cursor model's `supportsImages` flag comes from Cursor's
  model catalog and becomes the provider's `inputModalities`. User images are
  read through the DSH attachment service and forwarded to Cursor; models
  without image support receive the DSH text-only placeholder. Images returned
  by tools or found in assistant history cannot be replayed by Cursor's agent
  history format, so they are represented by a read-only handle with their
  normalized path. Request images are bounded to a 2048px edge, a 4 MiB hard
  encoded size, and a 1 MiB preferred target; the attachment service re-encodes
  when needed.
- **Files:** DSH deliberately never sends file bytes to a provider. Its request
  assembly turns every file attachment into a deterministic handle (name, byte
  size, read-only saved path), and the model reads that path with DSH file
  tools. This plugin receives that text handle; it does not read file bytes
  itself.
- **Token usage:** Cursor's `TurnEndedUpdate` reports input, output, cache-read,
  cache-write and reasoning tokens. Cursor counts cache reads and writes inside
  its `inputTokens`; the adapter subtracts them and reports DSH's disjoint
  buckets. Live probes show normal turns reporting exact counts (for example,
  3,500 uncached input + 1,152 cache read + 38 output tokens), so DSH can render
  token totals and cache-hit share.
- **Context and compaction:** The context window comes from Cursor's catalog
  (`Auto` falls back to 200,000 tokens). DSH's `tokenMeter` uses that and the
  reported usage to render context occupancy and decide when to compact. The
  active agent preset owns compaction; the shipped `standard` web preset mounts
  `compaction-basic` with automatic compaction enabled. With its defaults and
  this adapter's 32,000-token default output reservation, a 200,000-token route
  compacts at about 102,400 pressure tokens (80% capped by the 65,536-token
  headroom). A Cursor context-window error can also trigger a compaction retry.
  The summarization call uses the conversation's current routed model unless
  the preset configures another one, so it consumes Cursor quota when the
  conversation is on Cursor.

The plugin does not implement compaction itself. If the active preset does not
mount a compaction backend, DSH will show context usage but will not compact.

## Security and data

- The host RPC channel is owner-only. It returns status, model metadata,
  aggregate account usage, a test reply, and the default-selection result; it
  never returns credentials or raw usage-event records.
- Credentials stay in the local `cursor-agent` login. On macOS, optional token
  refresh writes the refreshed values back through `security -i` without putting
  the token in a process argument; diagnostic output from that helper is redacted
  before it is shown.
- Legacy cursor-agent sessions can refresh five minutes before their JWT
  expires. A login that is bound to a DPoP key is detected; its current access
  token is used until expiry, but this plugin cannot refresh it. Run
  `cursor-agent login` again after it expires.
- Windows Credential Manager and Linux libsecret stores are not read. On those
  systems use a file-mode `cursor-agent` login
  (`AGENT_CLI_CREDENTIAL_STORE=file`) or the environment overrides below.
- Requests are sent only to Cursor endpoints. The service configuration lookup,
  model catalog, and account usage dashboard use the same account endpoints.
  The usage dashboard reads plan, billing-period, spend-limit, and last-24-hour
  usage-event aggregates. No telemetry is added by the plugin.
- A model request carries the conversation, system prompt, tool definitions and
  results, workspace path, basic environment details (OS, shell, time zone),
  harness version/user-agent headers, uploaded image bytes, file names, and
  DSH's read-only attachment paths to Cursor. That is the data the selected
  Cursor model needs to answer; the plugin sends it nowhere else. The panel
  displays the account email read from `cursor-agent`'s local config over the
  owner-only RPC.
- `CURSOR_ACCESS_TOKEN` and `CURSOR_REFRESH_TOKEN` can override the stored login
  for headless use. `CURSOR_API_KEY` is intentionally not used; this plugin is
  for the subscription session.

## Limitations

- Cursor's agent protocol is private and may change. The default announced
  client version is `cli-2026.12.23-045d656`; override it if Cursor changes the
  gate. Protocol changes can still require plugin updates.
- Account usage comes from Cursor's private DashboardService endpoints. Some
  plans omit percentage fields, and a failed usage read is shown as a warning
  without disabling model calls or the rest of the panel.
- Parameter combinations are exposed as separate flat models rather than as
  in-place picker controls; this can make Cursor's model list longer than its
  base model list. Base ids continue to resolve to Cursor's current default
  combination.
- Image input follows each Cursor model's `supportsImages` flag. Tool-result and
  assistant-history images are passed as read-only handles rather than native
  image parts, because Cursor's prompt history accepts images only from user
  messages. File attachments are always text handles by DSH design.
- Cursor's own tools are disabled. The model can only use tools that the
  current DSH request declares.
- Cursor's backend still applies its own agent prompt around the DeepSeek
  Harness request. The DSH system prompt and instructions are sent as project
  rules, so the model remains aware that it is the model behind the harness.
- Usage chunks are emitted when Cursor reports usage (normally at the end of a
  model turn). A tool-call turn ends before Cursor emits its turn usage, so DSH
  covers that gap with its estimator until the next usage report.
- The protocol is unofficial and subscription usage follows Cursor's own limits
  and terms. Use it with your own account.

## Configuration

The plugin needs no required configuration. These host environment variables
are available for diagnostics:

| Variable | Default | Purpose |
| --- | --- | --- |
| `DSH_CURSOR_CLIENT_VERSION` | `cli-2026.12.23-045d656` | Cursor client version announced to the service |
| `DSH_CURSOR_API_BASE_URL` | `https://api2.cursor.sh` | Account API base URL |
| `DSH_CURSOR_AGENT_BASE_URL` | account-discovered host | Override the agent host |
| `DSH_CURSOR_TRANSPORT` | `auto` | `auto`, `h2`, or `h1` |
| `DSH_CURSOR_HOME` | `~/.cursor` | Cursor CLI credential directory |
| `DSH_CURSOR_MODEL_TTL_MS` | `300000` | Model catalog cache lifetime |
| `DSH_CURSOR_TOOL_SETTLE_MS` | `250` | Wait for additional Cursor tool calls |
| `DSH_CURSOR_HOLD_RUNS` | `1` | Let Cursor hold an idle run while the adapter decides to stop |

`AGENT_CLI_CREDENTIAL_STORE=file` also makes this plugin read only
`~/.cursor/auth.json`, matching cursor-agent's own file store mode.

The base URL variables redirect requests that carry the Cursor bearer token;
use only trusted HTTPS endpoints for them.

## Turning it off

Disabling the plugin removes the Cursor sidebar entry, the main panel, the
`cursor` provider, and the `/cursor` Host RPC channel. It does not change the
cursor-agent login.

## Development

The client bundle is built from `src/client/`:

```sh
node build.mjs
```

Host unit tests cover request conversion and credential/status behavior. A
live check against your own Cursor login can be run with the host adapter; it
uses real subscription quota.

## Credits

Protocol source is adapted from MIT-licensed
`@rifle-donkey/pi-cursor-provider` and its oh-my-pi schema attribution. See
[`NOTICE.md`](NOTICE.md) and `LICENSES/`.
