import { Argument, Command } from "effect/cli";
import { guide } from "../core/guide";
import { topicNames } from "../guide/topics";

const topic = Argument.String("topic").pipe(
  Argument.withDefault("author"),
  Argument.withDescription(`${topicNames.join(" or ")}. author by default`),
);

export const guideCommand = Command.make("guide", { topic }, guide).pipe(
  Command.withDescription("Print how to write a diagram. Start here."),
);
