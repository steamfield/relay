// Serves the harness for a facilitated session. Prints the URLs, loopback only.
import { startServer } from './test/server.mjs';
const { origin } = await startServer();
console.log(`${origin}/web/index.html?doc=shop       (shop, four fences)`);
console.log(`${origin}/web/index.html?doc=platform   (platform, static)`);
console.log('Ctrl-C to stop.');
