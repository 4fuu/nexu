Closes #[issue number]

## Description

What this pull request changes and the problem it solves. Keep **one pull request to one problem**, and small
improvements small.

## Screenshots

| Platform | Before | After |
| -------- | ------ | ----- |
| Windows  |        |       |
| macOS    |        |       |

Remove this section for a change nobody sees.

## Protocol

Requests or replies this adds to the session server (`crates/nex-core/src/proto.rs`), appended at the end. A running
`nexud` must be restarted to use them. If none, remove this section.

## How to Test

The tests you ran, and how to see the change by hand.

## Checklist

- [ ] I have read [CONTRIBUTING](../CONTRIBUTING.md) and followed it.
- [ ] The change follows the [design references](../CONTRIBUTING.md#design-references) or explains a platform-specific difference.
- [ ] Reviewed the changes, and confirmed AI-generated code (if any) is accurate.
- [ ] `nsh check`, `nsh test` (with `NEXU_HOME` and `NEXU_NO_DAEMON` set), and `cargo test` in `crates/nex-core`, `crates/nexd` and `ext/nex-native` pass.
- [ ] The title says what changed for someone using Nexu.
