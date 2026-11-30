import { build } from "esbuild"
import { compile } from "tailwindcss"
import { readFile, writeFile, mkdir } from "node:fs/promises"
import { createRequire } from "node:module"
import { dirname, resolve } from "node:path"

const require = createRequire(import.meta.url)
const output = "../app/public/cards"
await mkdir(output, { recursive: true })
await build({ entryPoints: ["index.tsx"], outfile: output + "/cards.js", bundle: true,
  minify: true, format: "iife", globalName: "DtCards", define: { "process.env.NODE_ENV": '"production"' } })
const compiler = await compile(await readFile("styles/globals.css", "utf8"), {
  base: process.cwd(),
  async loadStylesheet(id, base) {
    const path = id.startsWith(".") ? resolve(base, id) : require.resolve(id)
    return { path, base: dirname(path), content: await readFile(path, "utf8") }
  }
})
const sources = ["components/ui/card.tsx", "components/ui/card-23.tsx", "demo.tsx"]
const candidates = new Set()
for (const path of sources) {
  const source = await readFile(path, "utf8")
  for (const [, classes] of source.matchAll(/"([^"\n]+)"/g)) {
    for (const candidate of classes.split(/\s+/)) candidates.add(candidate)
  }
}
await writeFile(output + "/cards.css", compiler.build([...candidates]))

