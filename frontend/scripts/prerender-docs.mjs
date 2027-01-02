import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { createServer } from 'vite'

// Preload the docs chunk and its shared imports in parallel with React.
const manifest = JSON.parse(await readFile('dist/.vite/manifest.json', 'utf8'))
const entry = manifest['index.html'].file
const styles = new Set()
const modules = new Set()
function collect(key) {
  const chunk = manifest[key]
  if (modules.has(chunk.file) || chunk.file === entry) return
  modules.add(chunk.file)
  for (const css of chunk.css ?? []) styles.add(css)
  for (const dependency of chunk.imports ?? []) collect(dependency)
}
collect('src/docs/HelpCenter.tsx')

const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
const vite = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  appType: 'custom',
})
try {
  const { default: HelpCenter } = await vite.ssrLoadModule('/src/docs/HelpCenter.tsx')
  const { topics } = await vite.ssrLoadModule('/src/docs/guides.ts')
  const { articles, docsPath, pageMetadata, resolvePage } = await vite.ssrLoadModule('/src/docs/library.ts')
  const paths = [docsPath(), ...topics.map(topic => docsPath(topic)), ...articles.map(article => article.href)]
  for (const pathname of paths) {
    const { title, description } = pageMetadata(resolvePage(pathname))
    const content = renderToString(createElement(HelpCenter, { pathname, prerendered: true }))
    await mkdir('dist' + pathname, { recursive: true })
    await writeFile('dist' + pathname + 'index.html', `<!doctype html>
<html lang="en" data-docs-theme="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#000000">
  <meta name="description" content="${escape(description)}">
  <title>${escape(title)}</title>
  <link rel="icon" href="/docs-logo-96.webp">
  <script>try { if (localStorage.getItem('narrial-docs-theme') === 'light') document.documentElement.dataset.docsTheme = 'light' } catch {}</script>
  ${[...styles].map(file => `<link rel="stylesheet" href="/${file}">`).join('\n  ')}
  <script type="module" crossorigin src="/${entry}"></script>
  ${[...modules].map(file => `<link rel="modulepreload" crossorigin href="/${file}">`).join('\n  ')}
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&amp;display=swap" media="print" onload="this.media='all'">
</head>
<body><div id="root">${content}</div></body>
</html>`)
  }
  console.log(`Generated ${paths.length} documentation pages.`)
} finally {
  await vite.close()
}
