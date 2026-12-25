/** `relay guide`: prints the guides that ship with the command. */

import { Effect, FileSystem, Path } from "effect";
import { Usage } from "../errors";
import { loop } from "../guide/loop";
import { isTopic, topicNames, topics } from "../guide/topics";
import { Host } from "../services/host";
import { Output } from "../services/output";

export const guide = Effect.fn("guide")(function* ({ topic }: { topic: string }) {
  if (!isTopic(topic))
    return yield* new Usage({
      message: `There is no guide called "${topic}".`,
      repair: `Use ${topicNames.join(" or ")}.`,
    });
  const { guides } = yield* Host;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const markdown = yield* fs
    .readFileString(path.join(guides, topics[topic].file))
    .pipe(Effect.orDie);
  const others = topicNames.filter((name) => name !== topic);
  const more = others.map(
    (name) => `Run npx -y @steamfield/relay guide ${name} to learn ${topics[name].about}.`,
  );
  const text = [topic === "author" ? loop : "", markdown.trimEnd(), ...more]
    .filter(Boolean)
    .join("\n\n");
  const output = yield* Output;
  yield* output.result({ topic, text }, text);
});
