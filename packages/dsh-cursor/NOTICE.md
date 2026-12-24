# Third-party notices

This plugin adapts protocol code from **@rifle-donkey/pi-cursor-provider 0.4.2**
(MIT License, Copyright (c) 2026 rifle-donkey). The adapted files live under
`src/host/` and `src/host/native/`; they were changed to speak the Cursor agent
protocol directly from DeepSeek Harness, to identify the harness in request
headers, and to rebuild each request from the durable transcript. The full MIT
text is in [`LICENSES/pi-cursor-provider.txt`](LICENSES/pi-cursor-provider.txt).

The Cursor protocol schema subset follows the reverse-engineered `agent.proto`
from **oh-my-pi** (MIT License, Copyright (c) 2025 Mario Zechner, 2025-2026
Can Bölük, 2026 Stencil Labs, Inc.). The MIT text with those copyright notices
is in [`LICENSES/oh-my-pi.txt`](LICENSES/oh-my-pi.txt).

The generated protobuf module is consumed through `@bufbuild/protobuf`
(Apache-2.0), installed as a normal package dependency.

Cursor and Cursor Agent are trademarks of Anysphere, Inc. This plugin is an
unofficial integration and is not affiliated with or endorsed by Cursor.
