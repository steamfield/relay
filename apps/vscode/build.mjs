/** Produce a self-contained desktop VSIX from the built package, without marketplace credentials. */
import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { mkdtemp, mkdir, copyFile, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const project = join(here, '../..')
const manifest = JSON.parse(await readFile(join(here, 'package.json')))
const exports = JSON.parse(await readFile(join(project, 'package.json'))).exports
const dir = await mkdtemp(join(tmpdir(), 'relay-vsix-'))
const extension = join(dir, 'extension')
const artifact =
  process.argv[2] || join(project, 'evidence/023', manifest.name + '-' + manifest.version + '.vsix')

async function bundle(entry, out, platform) {
  await build({
    entryPoints: [join(here, 'src', entry + '.mjs')],
    outfile: join(extension, out),
    bundle: true,
    minify: true,
    platform,
    target: 'es2023',
    format: platform === 'node' ? 'cjs' : 'iife',
    legalComments: 'external',
    external: ['vscode'],
    plugins: [
      {
        name: 'built-relay',
        setup(ctx) {
          ctx.onResolve({ filter: /^relay-diagrams\// }, ({ path }) => ({
            path: join(project, exports[path.replace('relay-diagrams', '.')]),
          }))
        },
      },
    ],
  })
}

try {
  await mkdir(join(extension, 'media'), { recursive: true })
  await Promise.all([
    bundle('host', 'host.cjs', 'node'),
    bundle('worker', 'worker.cjs', 'node'),
    bundle('panel', 'media/panel.js', 'browser'),
  ])
  for (const file of ['package.json', 'README.md']) await copyFile(join(here, file), join(extension, file))
  const { name, version, publisher, displayName, description, engines } = manifest
  await writeFile(
    join(dir, 'extension.vsixmanifest'),
    `<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011">
  <Metadata>
    <Identity Language="en-US" Id="${name}" Version="${version}" Publisher="${publisher}"/>
    <DisplayName>${displayName}</DisplayName>
    <Description xml:space="preserve">${description}</Description>
    <Categories>Visualization,Other</Categories>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="${engines.vscode}"/>
      <Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="workspace"/>
      <Property Id="Microsoft.VisualStudio.Code.ExecutesCode" Value="true"/>
    </Properties>
  </Metadata>
  <Installation><InstallationTarget Id="Microsoft.VisualStudio.Code"/></Installation>
  <Dependencies/>
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/>
    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true"/>
  </Assets>
</PackageManifest>`,
  )
  await writeFile(
    join(dir, '[Content_Types].xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="vsixmanifest" ContentType="text/xml"/>
  <Default Extension="json" ContentType="application/json"/>
  <Default Extension="md" ContentType="text/markdown"/>
  <Default Extension="txt" ContentType="text/plain"/>
  <Default Extension="js" ContentType="application/javascript"/>
  <Default Extension="cjs" ContentType="application/javascript"/>
  <Default Extension="css" ContentType="text/css"/>
</Types>`,
  )
  execFileSync('zip', ['-qXr', 'out.zip', 'extension.vsixmanifest', '[Content_Types].xml', 'extension'], {
    cwd: dir,
  })
  await copyFile(join(dir, 'out.zip'), artifact)
  console.log(artifact)
} finally {
  await rm(dir, { recursive: true, force: true })
}
