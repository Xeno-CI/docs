# XenoBox docs

The source of docs.xenobox.dev, published with Mintlify. Every page is an `.mdx` file at the path it is served from
(`guides/compare.mdx` is `/guides/compare`); tabs, groups, icons and redirects for old addresses are in `docs.json`.

Preview locally:

```
npx mint dev
```

Check before pushing:

```
npx mint validate
npx mint broken-links
```
