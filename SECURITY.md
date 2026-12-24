# Security

## Report a problem

Please don't open a public issue for a security problem. Use GitHub's private vulnerability reporting instead: open the [new report form](https://github.com/steamfield/relay/security/advisories/new), or choose "Report a vulnerability" in the repository's security tab. Only the maintainers can see what you write there.

Tell us:

- which version of `@steamfield/relay` you use, and where: a build, a page, the `relay` command, the MCP server or the VS Code extension
- the smallest Markdown or code that shows the problem
- what an attacker could do with it

We answer in the report, and publish an advisory there once a fix is out.

## What counts

Relay turns Markdown that someone else may have written into SVG and HTML. A diagram that runs a script on the page, loads something from an address of its own, or reads or writes a file it shouldn't is a security problem. So is a published page that accepts data Relay should have refused.

A diagram that is only slow, or drawn wrong, is a bug. Open an [issue](https://github.com/steamfield/relay/issues) for it.

## Supported versions

Fixes go into the newest version on npm.
