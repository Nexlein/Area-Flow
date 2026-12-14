# ADR 0007: Android wrapper: Capacitor 9

**Status:** Proposed · **Date:** 2026-12-14 · **Owner:** TeddyBertrand · **Issues:** [PR #141](https://github.com/Nexlein/Area-Flow/pull/141)

## Why a record

It reverses the Capacitor version of [ADR 0002](0002-frontend-solid-capacitor.md) (8.x) and changes which Android phones can install the app. The rest of ADR 0002, Solid 1.9.x included, stands.

## Context

- Dependabot proposed Capacitor 9, and `@capacitor/core` 9.1.1 reached `dev` ([PR #144](https://github.com/Nexlein/Area-Flow/pull/144)) while `android` and `cli` stayed on 8. The three packages share a major version.
- The Android client has no native code and no plugin yet, and the `android/` project is generated at each build, never committed.

## Alternatives

| Option                    | For this project                                                                             | What the product would look like with it |
| ------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------- |
| A (proposed): Capacitor 9 | The move costs one Docker image today; it grows with every native plugin and setting we add  | Android 8.0 and later                    |
| B: back to Capacitor 8    | Not for this project: a migration put off until the app has mobile screens and native pieces | Android 7.0 and later, one major behind  |

## Decision

Capacitor 9.2.x (`core`, `android` and `cli` on the same version), built inside Docker with JDK 21, Android SDK 37 and build-tools 36.0.0.

## Consequences

| Cost or limit                                                                                  | How we survive it                                                                               |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Android 7.x phones can no longer install the app: the minimum SDK goes from 24 to 26           | —                                                                                               |
| The app targets SDK 37, where reaching a server on the local network can need a new permission | Test the server address setting against a LAN server on a device when the mobile screens arrive |
| Not tested: installing on a device and rendering in the WebView                                | A device run before the MVP                                                                     |

- **Fact:** Capacitor 9 requires Node 24 or later, targets SDK 37 with a minimum of 26, and documents the `ACCESS_LOCAL_NETWORK` permission for apps that reach local-network devices. ([Upgrade guide](https://capacitorjs.com/docs/updating/9-0))

## Evidence

2026-12-14, `client/Dockerfile.android` with Capacitor 9.2.0 and Node 26: `BUILD SUCCESSFUL`, a 4.75 MB debug APK. `aapt2 dump badging` reports `compileSdkVersion` 37, `targetSdkVersion` 37, `minSdkVersion` 26, and `INTERNET` as the only Android permission. Gradle downloaded its distribution and no SDK package.

## History

- 2026-12-14: created, `Proposed`. Awaiting the team's acceptance.
