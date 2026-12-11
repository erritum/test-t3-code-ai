# iOS Simulator verification

This complements the [Android verification build](android-verification.md) for [#31](https://github.com/erritum/test-t3-code-ai/issues/31). The iOS JavaScript export alone does not compile the native project.

Run **iOS simulator verification build** manually on `main`. It uses a GitHub-hosted macOS runner, the frozen pnpm lockfile, a pinned Expo template, and CocoaPods. The job logs its Xcode and CocoaPods versions. It generates a temporary `ExplorerVerification` Xcode project with bundle ID `dev.abs.explorer.verification` and compiles a Release configuration for the iOS Simulator with code signing disabled. There is no Apple Developer login, provisioning profile, TestFlight upload, or deployment credential in this workflow.

The job checks the resulting bundle identifier, the simulator platform in the Mach-O executable, and the embedded `main.jsbundle`. It uploads a test-only `.app` zip for seven days and records its SHA-256. This is a simulator artifact, not a signed device build or an IPA for distribution. The verification bundle identifier is not the production app identity.

A separate runtime smoke must install the extracted `.app` into an approved simulator without Metro and exercise the catalogue, charts, range controls, and table. Record the hosted run, artifact hash, and simulator version in #31. A successful compile is not runtime or independent security evidence. Windows local development can verify workflow configuration and JS exports, but cannot execute the Xcode build.
