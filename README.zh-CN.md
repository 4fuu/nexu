<img src="assets/icon/icon.png" alt="" width="96">

# Nexu

[English](README.md) · 简体中文

Nexu 是基于 [Nex](https://github.com/huacnlee/nex) 的独立终端，支持 Windows、macOS 和 Linux。它使用 Ghostty 终端引擎，支持持久会话、标签页和分屏。Nexu 与 Nex 分别管理设置、会话和更新渠道。

## 运行 Nexu

安装包见 [Nexu 发布页](https://github.com/4fuu/nexu/releases)。首次发布前请从源码运行。上游的安装脚本会安装 Nex。

安装 [NSH](https://nsh.dev) 0.10、稳定版 Rust 和 [CI 中对应平台的依赖](.github/workflows/ci.yml)。Windows 用户请先查看 [ConPTY 配置说明](CONTRIBUTING.md#commands)。在桌面环境的终端中运行：

```sh
git clone https://github.com/4fuu/nexu.git
cd nexu
nsh run
```

按 Ctrl+Shift+T（macOS 上按 ⌘T）新建标签页，运行 `echo Nexu`，应看到 `Nexu`。当前快捷键可在 Settings → Shortcuts 查看，Linux 默认使用 Omarchy 键位。

## 调整 Windows 玻璃效果

在 **Settings → Interface → Appearance** 选择 **Glass**。在下方的 **Acrylic** 区域调低 **Window tint opacity**，整个窗口就能透出更多桌面背景。文字看不清时，单独调高 **Terminal background opacity**，不影响工具栏。**Reset opacity** 只重置这两个滑块。

预览使用示例背景。切回终端窗口可查看实际桌面效果，模糊半径由 Windows 控制。

## 参与开发

查看[贡献指南](CONTRIBUTING.md)、[上游同步流程](docs/upstream-sync.md)和[发布说明](docs/RELEASING.md)。

## 致谢与许可

Nexu 基于 Jason Lee 的 [Nex](https://github.com/huacnlee/nex)、[Native Shell](https://nsh.dev)、[Ghostty](https://ghostty.org) 和 [Lucide](https://lucide.dev)，界面设计参考 [Rex](https://www.superlogical.com/rex)。Nexu 独立于 Nex 和 Superlogical。

详见 [MIT 许可证](LICENSE)和[第三方声明](THIRD_PARTY_NOTICES.md)。内置的 Rex 主题色板与 `--super-*` 设计 token 定义版权归 Superlogical 所有。
