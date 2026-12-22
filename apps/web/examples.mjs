// The static build inlines public example files. No user document is fetched.
import { examples as source } from '../../scripts/demo/examples.mjs'
import walkthrough from '../../Examples/relay-walkthrough.md'
const { shop, platform, rr, foreman, billing } = source
const starter = shop.slice(shop.indexOf('```mermaid'), shop.lastIndexOf('```') + 3)
export const examples = {
  starter,
  shop,
  platform,
  rr,
  foreman,
  billing,
  checkout: source['plain-checkout'],
  walkthrough,
}
