# Contributing

Thanks for your interest in Frontmatter Bootstrap.

## Development

```bash
npm install
npm run dev      # watch build
npm run build    # production build
npm run lint     # eslint + eslint-plugin-obsidianmd
```

Requirements: Node.js 18+.

## Pull requests

1. Keep changes focused and documented in the PR description.
2. Run `npm run lint` and `npm run build` before opening a PR.
3. Do not commit `data.json`, `node_modules/`, or release zips.

## Releases

Plugin authors publish GitHub Releases whose tag equals `manifest.json` `version` (no `v` prefix), with assets:

- `main.js`
- `manifest.json`
- `styles.css`

Community listing is managed through [community.obsidian.md](https://community.obsidian.md).
