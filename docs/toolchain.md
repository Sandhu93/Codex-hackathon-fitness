# Toolchain proposal

Checked official documentation and package release sources on 11 December 2026. These are documented stable baseline pins for the prototype. Record resolved transitive versions and perform compatibility builds at the first phase that uses each runtime.

## Windows host

The local executables reported Node `v24.21.0` at `D:\Programs\nodejs\node.exe` and npm `11.19.0` at `D:\Programs\nodejs\npm.cmd`. The bundled Node on PATH reported `v24.22.3`. Use a consistent Node 24 LTS runtime for the web/server npm workspace. The Android check did not find `java`, `adb`, or `gradle` on PATH, a configured `JAVA_HOME` or `ANDROID_HOME`, an SDK in its default user location, or Android Studio in its default Program Files location. Android installation elsewhere has not been ruled out.

## Web and server

| Dependency | Proposed pin | Evidence and use |
| --- | --- | --- |
| Node.js LTS | 24.21.0 installed baseline | [Official Node 24.21.0 release](https://nodejs.org/en/blog/release/v24.21.0). Use native `node:test` for server suites and the Node crypto package for password hashing and secure randomness. |
| TypeScript | 5.9.3 | [Official TypeScript release](https://github.com/microsoft/TypeScript/releases/tag/v5.9.3). Strict typechecking across API, shared types and React. |
| Fastify | 5.12.8 | [Fastify LTS](https://fastify.dev/docs/latest/Reference/LTS/), [maintainer release list](https://github.com/fastify/fastify/releases). Register reusable draft-07 JSON schemas and validate through Fastify. Node 24 support is a Phase 1 smoke-test condition. |
| `@fastify/swagger` | 9.7.0 | [Official plugin compatibility and APIs](https://github.com/fastify/fastify-swagger/blob/main/README.md), [npm package versions](https://www.npmjs.com/package/%40fastify/swagger?activeTab=versions). Register before routes and expose the schema as OpenAPI. |
| Prisma ORM, Prisma Client, and SQLite adapter | 7.6.0 together | [Official release](https://www.prisma.io/changelog/2026-03-27), [Prisma v7 requirements](https://www.prisma.io/docs/orm/v7/reference/system-requirements), [SQLite setup](https://www.prisma.io/docs/orm/overview/databases/sqlite). Use `@prisma/adapter-better-sqlite3` locally, commit migrations, confirm Windows native driver installation in Phase 1, and use a separate PostgreSQL schema, adapter and migrations for the staging migration. |
| React and React DOM | 19.2.9 | [Official React release record](https://github.com/facebook/react/releases/tag/v19.2.9). Use matching versions. No server-component runtime is needed for the Vite SPA. |
| Vite | 8.2.6 | [Official Vite releases](https://github.com/vitejs/vite/releases), [Vite runtime requirements](https://vite.dev/guide/). Local dev proxy and standard browser build. |
| Report hybrid encryption | hpke-js 1.8.1 | [Maintainer release](https://github.com/dajiaji/hpke-js/releases/tag/hpke-js%401.8.1). RFC 9180 interoperability with Tink Android is a Phase 4 test gate. |
| Plan JWS signing | jose 6.3.0 | [Maintainer release](https://github.com/panva/jose/releases/tag/v6.3.0), [fully specified Ed25519 JOSE algorithm](https://www.rfc-editor.org/rfc/rfc9864.html). Use Compact JWS with an explicit algorithm and key ID. |

Prefer loopback binding and local synthetic records by default. Use an npm lockfile and verify `npm ci` from an empty dependency directory. Recheck the direct patches and registry advisories when locking the implementation. No containers or global npm tooling beyond Node and npm are required.

## Android

| Dependency | Proposed pin | Evidence and use |
| --- | --- | --- |
| Android Gradle Plugin and wrapper | 9.2.0 with Gradle 9.4.1 | [Official AGP compatibility matrix](https://developer.android.com/build/releases/agp-9-2-0-release-notes). Use built-in Kotlin. |
| JDK | 17 toolchain | [AGP JDK compatibility](https://developer.android.com/build/releases/agp-9-2-0-release-notes). Use Android Studio's matching bundled JDK or a locally installed JDK 17. |
| Kotlin and Compose compiler plugin | 2.2.10 and 2.2.10 | [AGP built-in KGP compatibility](https://developer.android.com/build/releases/agp-9-2-0-release-notes), [Compose compiler setup](https://developer.android.com/develop/ui/compose/setup-compose-dependencies-and-compiler). The compiler plugin version tracks Kotlin. |
| KSP | 2.2.10-2.0.2 | [AGP matching KSP version](https://developer.android.com/build/releases/agp-9-0-0-release-notes#kotlin). Apply the compatible version for Room generation. |
| SDK | min SDK 26, compile and target SDK 36 | [Android 16 SDK setup](https://developer.android.com/about/versions/16/setup-sdk), [Bluetooth permissions](https://developer.android.com/develop/connectivity/bluetooth/bt-permissions), [foreground service types](https://developer.android.com/develop/background-work/services/fgs/service-types). Verify legacy Bluetooth permission and Android 12+ permission with device tests. |
| Jetpack Compose BOM | 2026.02.00 | [Official BOM guidance](https://developer.android.com/develop/ui/compose/bom), [February BOM artifact record](https://mvnrepository.com/artifact/androidx.compose/compose-bom/2026.02.00). Pin a dated stable UI BOM and verify dependency and compiler compatibility with the wrapper. Include Material 3, Compose UI and Compose UI tests via the BOM. |
| Room | 2.8.4 | [Official AndroidX release notes](https://developer.android.com/jetpack/androidx/releases/room#2.8.4). Use KSP, exported schemas, and migration tests. The library floor of API 23 fits API 26. |
| CameraX | 1.5.3 | [Official CameraX release notes](https://developer.android.com/jetpack/androidx/releases/camera#1.5.3), [ImageAnalysis API](https://developer.android.com/reference/androidx/camera/core/ImageAnalysis). Use a camera analysis stream with keep-only-latest backpressure, closing every image. |
| Bundled ML Kit QR scanner | 17.3.0 | [Official ML Kit Android setup and minimum API](https://developers.google.com/ml-kit/vision/barcode-scanning/android). Use `com.google.mlkit:barcode-scanning` and QR-only mode with no on-demand model download. |
| Kotlin coroutines Android | 1.10.2 | [Maven Central artifact](https://central.sonatype.com/artifact/org.jetbrains.kotlinx/kotlinx-coroutines-android/1.10.2), [Kotlin coroutines guide](https://kotlinlang.org/docs/coroutines-guide.html). Use structured scopes and Flow. |
| Tink Android | 1.24.0 | [Official Tink setup](https://developers.google.com/tink/setup/java), [wire formats](https://developers.google.com/tink/wire-format). Verify Ed25519 via Tink and export through the HPKE RAW output format. Require a cross-runtime fixture on API 26 before calling either path complete. |

Phase 0 verified source documentation and local host discovery. APK compilation, npm installs, cross-runtime format tests, actual Android lifecycle and permissions, and CameraX scanning await the implementation phases. No physical stimulation integration is planned in this prototype.
