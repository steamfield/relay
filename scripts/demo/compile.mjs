import { prepareDocument } from '@steamfield/relay/publish'

self.onmessage = async ({ data: markdown }) => {
  const result = await prepareDocument(markdown, { plain: true, instanceId: 'preview' })
  self.postMessage(result)
}
