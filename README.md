# dsh-plugins

Monorepo of DeepSeek Harness plugins by
[haisheng2017](https://github.com/haisheng2017). Each package under
`packages/` is an independently installable DSH bundle; this repository root
is not itself a plugin bundle.

## Plugins

| Package | Directory | Description |
| --- | --- | --- |
| `@haisheng2017/dsh-cursor` | [`packages/dsh-cursor`](packages/dsh-cursor) | Cursor subscription models in DeepSeek Harness: provider, sidebar panel, account usage, and flattened Fast/Context model variants. |
| `@haisheng2017/dsh-ashare-index` | [`packages/dsh-ashare-index`](packages/dsh-ashare-index) | A-share broad-based index panel (CSI 300, STAR 50, ChiNext): sidebar entry and main panel with aggregated turnover, total shares, and average price. |

## Install

This repository is also a DSH plugin index source. In DSH:

1. Open **Plugins** and enable **Custom plugin indexes** under
   **Experimental plugins**.
2. Open **Discover**, choose **Add index source**, and enter
   `https://github.com/haisheng2017/dsh-plugins`.
3. Open the **Cursor** entry and install it.

The root [`index.json`](index.json) is the format-1 index. Its plugin versions
are pinned to commits in this repository, so point each version at a commit
that contains the listed package. Direct JSON sources can also use
`https://raw.githubusercontent.com/haisheng2017/dsh-plugins/main/index.json`.

## Development

Requirements: Node.js 22.13 or newer and npm.

```sh
npm install
npm test
npm run build
```

`npm run build` rebuilds the committed `client.js` bundles for every
workspace. To work on one package:

```sh
npm test --workspace @haisheng2017/dsh-cursor
npm run build --workspace @haisheng2017/dsh-cursor
```

## Releasing a plugin

- Each package has its own `package.json`, version, README, license, and
  `dsh.bundle` patch.
- Keep `repository.directory` in each package's `package.json` equal to its
  folder under `packages/`.
- Commit the package change, then update the root `index.json` `version`,
  `source.commit`, and `source.path` for that plugin.
- `LICENSES/` and `NOTICE.md` inside a package cover third-party code that
  package adapts; the root license covers this repository.

## License

MIT. See [LICENSE](LICENSE).
