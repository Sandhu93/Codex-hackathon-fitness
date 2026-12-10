# Phase 0 evidence

Repository: `D:\ProgramData\TechEmbers\Codex_hackathon\ACL-Rehab-Software`. This directory was empty before Phase 0. Git was initialized on branch `main`. No earlier project files were imported.

## Checks run

| Check | Observed output |
| --- | --- |
| `git init -b main` | Initialized empty Git repository in the new project. |
| `git --version` | `git version 2.56.1.windows.2` |
| `D:\Programs\nodejs\node.exe --version` | `v24.21.0` |
| `D:\Programs\nodejs\npm.cmd --version` | `11.19.0` |
| `node --version` through the workspace PATH | `v24.22.3` from the Codex runtime. |
| `Get-Command java,adb,gradle` and default SDK location check | The commands were not on PATH, `JAVA_HOME` and `ANDROID_HOME` were unset, and the default Android SDK directory was absent. Android tools in other directories remain unverified. |
| Figma page metadata | All 26 redesigned Android and 12 redesigned web frame IDs matched the supplied list. |
| Figma screenshot calls and recovery | 15 original screens archived, including the previously rendered share state, plus the supervised pull-test approval board. The API returned “You've reached the Figma MCP tool call limit on the Starter plan” for the remaining new exports. |
| PowerShell PNG and inventory checks | 16 screenshot files passed header, dimension, and end-chunk validation. Inventory has 38 original frame rows, 23 pending original PNG exports, and no temporary transfer files. |
| Relative Markdown link check | 29 project-relative links resolved. This check excludes external links. |
| Synthetic Node contract fixture | Ed25519 signature was 64 bytes, verified successfully, and failed verification after modification. The 544-byte example payload produced an 894-byte signed QR string against a 900-byte draft budget. The 58-byte four-sample motion message used 5 fragments at MTU 23 and 1 at MTU 185. |

Both user-supplied Figma exports have since been incorporated. The [screen inventory](design/screen-inventory.md) links all 38 original screens. Validation now reports 42 PNGs: 38 originals, the weekly pull-test board, and three approval images covering six revised A/B screens.

The earlier synthetic QR example used the single-channel draft. The A/B payload budget, camera readability, Android-to-Node HPKE interop, and application and physical-unit tests remain separate verification items. The [two-channel update](two-channel-unit.md) records the two test profiles.
