import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';

const root = resolve(process.env.RFC004_GATE_ROOT ?? '../../../steamfield-ui');
const sources = {
  'src/playback/index.ts': '7232ce8231763c9f40ebd47dd4868e1001761fedf0dfe79c54810534503418f9',
  'src/playback/gate.ts': '61d69c64da447eb5d729e09b79e17112dc698eabd9f2ecc27738505ac6e7b1df',
  'src/internal/errors.ts': '17455dc7a8b37df354f5053197e64de604563a4f3810c70d010d04f56455b963',
  'src/internal/motion.ts': 'f6e3859dc4ab8edda22b733103f4eeb16c51f9e30a59b229598be23cb70d2261',
};
for (const [path, expected] of Object.entries(sources)) {
  const actual = createHash('sha256').update(readFileSync(resolve(root, path))).digest('hex');
  if (actual !== expected) throw new Error('Pinned checkout mismatch: ' + path);
}

export const gateEntry = resolve(root, 'src/playback/index.ts');
