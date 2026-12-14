// Build the clean upload copy of the code (GK-3, #510).
//
//   node scripts/build-upload-copy.mjs [--commit <rev>] [--out <dir>] [--list <file>]
//
// Defaults: commit HEAD, out ./upload-copy, list <out>.files.txt (outside the copy).
// Exits 1 (and lists each leak) if the copy names the AI maker, a model id, or
// an email not at an example domain.

import path from "node:path"
import fs from "node:fs"
import { buildUploadCopy } from "./uploadCopy.mjs"

const arg = (n, d) => {
  const i = process.argv.indexOf(n)
  return i > -1 ? process.argv[i + 1] : d
}
const commit = arg("--commit", "HEAD")
const outDir = path.resolve(arg("--out", "upload-copy"))
const listFile = path.resolve(arg("--list", `${outDir}.files.txt`))

const { files, leaks } = buildUploadCopy({ repoDir: process.cwd(), commit, outDir })
fs.writeFileSync(listFile, files.join("\n") + "\n")
console.log(`${files.length} files from ${commit} -> ${outDir}\nfile list: ${listFile}`)

if (leaks.length) {
  console.error(`\nFAILED: ${leaks.length} leak(s) in the upload copy:`)
  for (const l of leaks) console.error(`  ${l.file}:${l.line}  ${l.kind}`)
  process.exit(1)
}
console.log("clean: no maker name, model id or non-example email")
