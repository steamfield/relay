/** The guides that ship with the command. build.mjs copies the files from docs/. */

export const topics = {
  author: { file: "author-guide.md", about: "how to write a diagram" },
  systems: { file: "large-systems.md", about: "how to split up a large system" },
} as const;

export type Topic = keyof typeof topics;
export const topicNames = Object.keys(topics) as Topic[];
export const isTopic = (name: string): name is Topic => Object.hasOwn(topics, name);
