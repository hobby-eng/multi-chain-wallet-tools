# Developer documentation

[User guides](../README.md) · [Project overview](../../README.md)

## Build and extend

| Task                                                    | Where to start                                                          |
| ------------------------------------------------------- | ----------------------------------------------------------------------- |
| [Build from source](RELEASING.md#build-from-source)     | Install dependencies and locate the HTML files and Desktop executables. |
| [Choose coins and features](RELEASING.md#custom-builds) | Select a profile, tool and modules for a smaller build.                 |
| [Trace a request](ARCHITECTURE.md)                      | Follow data between the page, isolated frames, workers and providers.   |
| [Add a coin or result field](EXTENDING.md)              | Find the adapter contract and tests for each tool.                      |
| [Check a provider](PROVIDERS.md)                        | Match endpoints, API versions and limits to a network.                  |
| [Update MnemoCode](EXTENDING.md#updating-mnemocode)     | Import the WASM profiles used by the Derivation Tool and Scanner.       |
| [Review planned work](ROADMAP.md)                       | Check which changes are still proposals.                                |

## Test and release

| Task                                                   | Where to start                                                                                      |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| [Choose a test](VERIFICATION.md)                       | Find unit, vector, build and live provider checks.                                                  |
| [Check the HTML files](VERIFICATION.md#browser-checks) | Run Playwright for both editions and inspect the results.                                           |
| [Look up a self-test](SELF_TESTS.md)                   | Compare startup and full checks by edition and tool.                                                |
| [Read the coverage results](COVERAGE.md)               | Check the measured revision, scope and exclusions.                                                  |
| [Review earlier audits](../audits/README.md)           | Find reports by version and the [version 1 procedure](FULL_AUDIT_GUIDE.md) used by earlier reports. |
| [Publish a release](RELEASING.md)                      | Prepare, sign and verify the artifacts.                                                             |
