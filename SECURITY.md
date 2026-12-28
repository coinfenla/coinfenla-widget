# Security

These widgets run on other people's pages, so we take reports seriously.

## Reporting a problem

Please report security problems privately: on GitHub through this repository's Security tab ("Report a vulnerability"), or through the contact page on CoinFenla: https://www.coinfenla.com/contact. Don't open a public issue for them.

Tell us what you found, how to reproduce it, and which version (tag) it affects. We'll confirm we've received it, keep you informed, and credit you in the release notes if you'd like.

In scope: this repository's code and the built file, on `widgets.coinfenla.com`, `cdn.coinfenla.com/widgets/…` and jsDelivr (for example, a way to run script, inject HTML, send the credit anywhere but a page on `https://www.coinfenla.com`, or load an image from anywhere but `/coin-logos/…` on `https://widgets.coinfenla.com`). The CoinFenla website and its endpoint have their own report channel: the same contact page.

## Supported versions

The latest 2.x release gets fixes, and the latest 1.x release gets security fixes.

## How fixes are announced

Fixes ship as a new tag (for example `v2.0.1`), announced as a [GitHub release](https://github.com/coinfenla/coinfenla-widget/releases) and in [CHANGELOG.md](CHANGELOG.md). A security fix is marked as such in both.

A tag never changes once published. `2.js` is always the latest 2.x, so pages using it get a fix within about an hour, with no change on your side. Pages that pin a version with an `integrity` hash don't update by themselves: to take a fix, change the version and the hash to the new release's. If a problem can't wait for every pinned site to update, CoinFenla can also act on the server side, for example by changing what the endpoint sends.

## How releases are protected

- Tags `v*` can't be moved or deleted, and the default branch can't be force-pushed.
- `dist/` is checked against a fresh build by CI on every push, so a release carries exactly the code in its tag.
- GitHub Actions are pinned by commit, with the least permissions they need.
- The widgets have no runtime dependencies.
