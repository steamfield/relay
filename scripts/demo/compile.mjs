import { prepareDocument } from 'relay-diagrams/publish'

self.onmessage = async ({ data: markdown }) => {
  const result = await prepareDocument(markdown, { plain: true, instanceId: 'preview' })
  self.postMessage(result)
}
