<img src="assets/icon/icon.png" alt="" width="96">

# Nexu

[English](README.md) · 简体中文

Nexu 是基于 [Nex](https://github.com/huacnlee/nex) 的独立终端，支持 Windows、macOS 和 Linux。它使用 Ghostty 终端引擎，支持持久会话、标签页和分屏。Nexu 与 Nex 分别管理设置、会话和更新渠道。

## 安装 Nexu

任选下列一种方式安装，也可以[直接下载最新版](https://github.com/4fuu/nexu/releases/latest)。

### Windows（x64 或 ARM64）

如果已安装 [Scoop](https://scoop.sh/)，在 PowerShell 中运行：

```powershell
scoop bucket add nexu https://github.com/4fuu/nexu
scoop install nexu
```

通过 Scoop 安装的 Nexu 只提醒有新版本，不会自动更新。升级时运行 `scoop update nexu`。

如果不用 Scoop，在 PowerShell 中运行[安装脚本](install.ps1)：

```powershell
irm https://raw.githubusercontent.com/4fuu/nexu/main/install.ps1 | iex
```

### macOS（Apple 芯片）和 Linux（x86_64）

以普通用户身份运行[安装脚本](install.sh)：

```sh
curl -fsSL https://raw.githubusercontent.com/4fuu/nexu/main/install.sh | sh
```

## 从源码运行

安装 [NSH](https://nsh.dev) 0.11.1、稳定版 Rust 和 [CI 中对应平台的依赖](.github/workflows/ci.yml)。Windows 用户请先查看 [ConPTY 配置说明](CONTRIBUTING.md#commands)。在桌面环境的终端中运行：

```sh
git clone https://github.com/4fuu/nexu.git
cd nexu
nsh run
```

按 Ctrl+Shift+T（macOS 上按 ⌘T）新建标签页，运行 `echo Nexu`，应看到 `Nexu`。当前快捷键可在 Settings → Shortcuts 查看，Linux 默认使用 Omarchy 键位。

在标签栏或侧边栏拖动标签页即可排序。要把正在运行的标签页移到其他会话，拖到侧边栏的目标会话名称上，或右键选择 **Move to Session**。移走最后一个标签页后，原会话会保留，你仍可在其中新建标签页。

## 查找插件

**Settings → Plugins** 汇总了 [Rex 社区插件库](https://github.com/bedirhangull/rex-plugin-registry)和 [rexplugins.dev](https://rexplugins.dev/) 的条目。两个列表分别缓存，离线也能浏览。只有当前平台支持的插件才会启用 **Install** 按钮。插件能以你的身份运行命令，请只安装你信任的插件。

## 使用编程助手

在安装版的本地面板中运行 `rex whoami`，可查看当前会话、标签页和面板。Nexu 自带 [rex 命令](crates/nexd/src/guide.md)，同一用户运行的程序可通过它读取其他面板的内容并发送命令。如需关闭默认本机控制通道，请在会话服务启动前设置 `NEXU_REX_LISTEN=none`。

在 **Settings → Plugins → Coding Agents** 中可选择为 Claude Code、Codex、OpenCode 和 Pi 安装技能和会话启动钩子。这个开关只管理编程助手的配置，不控制本机通道的访问权限。

## 调整 Windows 玻璃效果

在 **Settings → Interface → Appearance** 选择 **Glass**。**Window tint opacity** 控制整个窗口的底色，**Terminal background opacity** 单独调整终端面板的底色，不影响工具栏。打开 Settings 时，可在示例背景上实时预览两层底色的效果。

模糊半径由 Windows 控制。Windows Glass 下，Nexu 只保留单线面板边缘，不再在系统材质上叠加额外高光。切回终端窗口即可看到桌面；窗口失焦时，Nexu 会把自己的 Glass 图层画成实色。

## 参与开发

查看[贡献指南](CONTRIBUTING.md)、[上游同步流程](docs/upstream-sync.md)和[发布说明](docs/RELEASING.md)。

## 致谢与许可

Nexu 基于 Jason Lee 的 [Nex](https://github.com/huacnlee/nex)、[Native Shell](https://nsh.dev)、[Ghostty](https://ghostty.org) 和 [Lucide](https://lucide.dev)，通知音效来自 [earshot](https://github.com/Leonxlnx/earshot)，界面设计参考 [Rex](https://www.superlogical.com/rex)。Nexu 独立于 Nex 和 Superlogical。

上游 Nex 的代码采用 [MIT 许可证](LICENSE)，本分支的修改与新增代码采用 [MIT + NO CLAUDE 许可证](LICENSE-MITNC)。详见[第三方声明](THIRD_PARTY_NOTICES.md)。内置的 Rex 主题色板与 `--super-*` 设计 token 定义版权归 Superlogical 所有。
