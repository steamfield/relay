/** The settings that come from the environment. Nothing else reads environment variables. */

import { Context, Layer } from "effect";

export type Environment = Readonly<Record<string, string | undefined>>;

/** An empty variable counts as one that isn't set. */
const setting = (value: string | undefined) => value?.trim() || undefined;

export class AppConfig extends Context.Service<
  AppConfig,
  {
    playgroundUrl: string | undefined;
    /** Print the stack of a bug. */
    debug: boolean;
    /** The person's home folder, which holds their skills. */
    home: string | undefined;
    /** For finding a browser: CHROME_PATH, PATH, and the program folders on Windows. */
    env: Environment;
  }
>()("relay/AppConfig") {
  static layer = (env: Environment) =>
    Layer.succeed(AppConfig, {
      playgroundUrl: setting(env.RELAY_PLAYGROUND_URL),
      debug: setting(env.RELAY_DEBUG) === "1",
      home: setting(env.HOME) ?? setting(env.USERPROFILE),
      env,
    });
}
