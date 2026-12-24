# Contribute to Relay

## Report a bug

Open an [issue](https://github.com/steamfield/relay/issues) with:

- the Markdown of the diagram, in the smallest form that still shows the problem
- a link to it in [Playground](https://relay.steamfield.io/playground/). `npx @steamfield/relay link file.md` prints one. The link holds the diagrams themselves, so leave out anything private
- what you expected to see, and what you saw
- the version of `@steamfield/relay`, and where you use it: a build, the reader, the command or VS Code

Report a security problem privately, as [SECURITY.md](SECURITY.md) describes.

## Set up

You need Node 24. Run these from the repository root:

```sh
npm ci
npm --prefix apps/cli ci
node_modules/.bin/playwright-core install chromium webkit firefox
npm run build:cli
```

`npm start` opens Playground at http://localhost:4322/relay/, built from your copy.

## Make a change

For anything bigger than a fix, open an issue first and say what you want to do. That saves you work if it doesn't fit.

The code is in `src/`, and `dist/` is what the build makes of it. The tests are in `tests/`, and most of them read `dist/`, so build before you run one:

```sh
npm run build:cli && node --test tests/fit.test.mjs
```

[AGENTS.md](AGENTS.md) has a map of the folders, the rest of the commands and the rules the code doesn't show. It's written for coding agents and is just as useful to people. It mentions `rr`, which runs the tests on the maintainer's own machine. You don't need it, because every test runs with the `npm` commands here.

A new behavior needs a test that fails without it. When a change alters the syntax, update [Language.md](Language.md) too.

## Before you open a pull request

```sh
npm run verify
npm --prefix apps/cli run verify
```

The first runs every test of the library, and the second the tests of the `relay` command. The library's tests take several minutes. If you changed the landing page or the docs site, run its tests too:

```sh
npm --prefix apps/landing ci
(cd apps/landing && npx playwright install chromium)
npm run build:web
npm --prefix apps/landing run verify
```

GitHub runs the same tests on your pull request. By contributing, you agree that your work is released under the [MIT license](LICENSE).
