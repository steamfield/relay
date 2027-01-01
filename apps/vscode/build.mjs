/** Produce a self-contained desktop VSIX from the built package, without marketplace credentials. */
import { build } from 'esbuild'
import { archive } from '../../scripts/candidate/archive.mjs'
import { collectNotices } from '../../scripts/candidate/notices.mjs'
import { cp, mkdtemp, mkdir, copyFile, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const project = join(here, '../..')
const manifest = JSON.parse(await readFile(join(here, 'package.json')))
const exports = JSON.parse(await readFile(join(project, 'package.json'))).exports

async function bundle(extension, entry, out, platform) {
  const { metafile } = await build({
    absWorkingDir: project,
    metafile: true,
    entryPoints: [join(here, 'src', entry + '.mjs')],
    outfile: join(extension, out),
    bundle: true,
    minify: true,
    platform,
    target: 'es2023',
    format: platform === 'node' ? 'cjs' : 'iife',
    legalComments: 'external',
    external: ['vscode'],
    loader: { '.woff2': 'file' },
    assetNames: '[name]',
    plugins: [
      {
        name: 'built-relay',
        setup(ctx) {
          ctx.onResolve({ filter: /^@steamfield\/relay\// }, ({ path }) => ({
            path: join(project, exports[path.replace('@steamfield/relay', '.')]),
          }))
        },
      },
    ],
  })
  return Object.keys(metafile.inputs)
}

async function writeMetadata(dir) {
  const { name, version, publisher, displayName, description, engines } = manifest
  const { categories, keywords, icon, homepage, repository, bugs } = manifest
  await writeFile(
    join(dir, 'extension.vsixmanifest'),
    `<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011">
  <Metadata>
    <Identity Language="en-US" Id="${name}" Version="${version}" Publisher="${publisher}"/>
    <DisplayName>${displayName}</DisplayName>
    <Description xml:space="preserve">${description}</Description>
    <Tags>${keywords.join(',')}</Tags>
    <Categories>${categories.join(',')}</Categories>
    <GalleryFlags>Public</GalleryFlags>
    <License>extension/LICENSE.txt</License>
    <Icon>extension/${icon}</Icon>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="${engines.vscode}"/>
      <Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="workspace"/>
      <Property Id="Microsoft.VisualStudio.Code.ExecutesCode" Value="true"/>
      <Property Id="Microsoft.VisualStudio.Services.Links.Source" Value="${repository.url}"/>
      <Property Id="Microsoft.VisualStudio.Services.Links.Getstarted" Value="${repository.url}"/>
      <Property Id="Microsoft.VisualStudio.Services.Links.GitHub" Value="${repository.url}"/>
      <Property Id="Microsoft.VisualStudio.Services.Links.Support" Value="${bugs.url}"/>
      <Property Id="Microsoft.VisualStudio.Services.Links.Learn" Value="${homepage}"/>
      <Property Id="Microsoft.VisualStudio.Services.GitHubFlavoredMarkdown" Value="true"/>
    </Properties>
  </Metadata>
  <Installation><InstallationTarget Id="Microsoft.VisualStudio.Code"/></Installation>
  <Dependencies/>
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/>
    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true"/>
    <Asset Type="Microsoft.VisualStudio.Services.Content.Changelog" Path="extension/CHANGELOG.md" Addressable="true"/>
    <Asset Type="Microsoft.VisualStudio.Services.Content.License" Path="extension/LICENSE.txt" Addressable="true"/>
    <Asset Type="Microsoft.VisualStudio.Services.Icons.Default" Path="extension/${icon}" Addressable="true"/>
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
  <Default Extension="png" ContentType="image/png"/>
  <Default Extension="svg" ContentType="image/svg+xml"/>
  <Default Extension="woff2" ContentType="font/woff2"/>
</Types>`,
  )
}

async function stageExtension(dir, notices) {
  const extension = join(dir, 'extension')
  await mkdir(join(extension, 'media'), { recursive: true })
  const bundles = [
    await bundle(extension, 'host', 'host.cjs', 'node'),
    await bundle(extension, 'worker', 'worker.cjs', 'node'),
    await bundle(extension, 'fences', 'fences.cjs', 'node'),
    await bundle(extension, 'panel', 'media/panel.js', 'browser'),
    await bundle(extension, 'markdown-page', 'media/markdown.js', 'browser'),
  ]
  const inputs = [...new Set(bundles.flat())].sort()
  for (const file of ['package.json', 'README.md', 'CHANGELOG.md'])
    await copyFile(join(here, file), join(extension, file))
  await copyFile(join(project, 'LICENSE'), join(extension, 'LICENSE.txt'))
  for (const folder of ['syntaxes', 'snippets', 'icons'])
    await cp(join(here, folder), join(extension, folder), { recursive: true })
  for (const font of ['bitter', 'rubik'])
    await copyFile(join(project, 'dist/fonts', font + '-OFL.txt'), join(extension, 'media', font + '-OFL.txt'))
  await writeFile(join(extension, 'THIRD-PARTY-NOTICES.txt'), await notices(inputs))
  await writeMetadata(dir)
  return inputs
}

/**
 * Writes a reproducible VSIX and returns project-relative bundle inputs.
 *
 * @param options.notices - Optional function that turns bundle inputs into license notices.
 * @throws {Error} When bundling, collecting notices or writing the VSIX fails.
 */
export async function buildExtension({ output, notices = (inputs) => collectNotices(project, inputs) }) {
  const dir = await mkdtemp(join(tmpdir(), 'relay-vsix-'))
  try {
    const inputs = await stageExtension(dir, notices)
    await archive(dir, output)
    return { inputs }
  } catch (cause) {
    throw new Error(`Cannot build VSIX ${output}. ${cause.message}`, { cause })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

if (import.meta.main) {
  const output = process.argv[2] || join(project, '.qa', manifest.name + '-' + manifest.version + '.vsix')
  await mkdir(dirname(output), { recursive: true })
  await buildExtension({ output })
  console.log(output)
}
