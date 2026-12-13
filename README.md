# Banye（半页）

一个面向 Windows、macOS 和 Linux 的本地 Markdown 编辑器与 PDF 阅读器。使用 Electron 和 Milkdown，文件以普通 UTF-8 Markdown 保存，不需要账号。

## 下载 Banye 0.3.0

| 平台 | 安装版 | 免安装版 |
| --- | --- | --- |
| macOS（Apple Silicon） | [DMG](https://github.com/darphee1025/banye/releases/download/v0.3.0/Banye-0.3.0-arm64.dmg) | [ZIP](https://github.com/darphee1025/banye/releases/download/v0.3.0/Banye-0.3.0-arm64-mac.zip) |
| Windows x64 | [Setup](https://github.com/darphee1025/banye/releases/download/v0.3.0/Banye-0.3.0-Windows-x64-Setup.exe) | [Portable](https://github.com/darphee1025/banye/releases/download/v0.3.0/Banye-0.3.0-Windows-x64-Portable.exe) |
| Linux x64 | [DEB](https://github.com/darphee1025/banye/releases/download/v0.3.0/banye_0.3.0_amd64.deb) | [AppImage](https://github.com/darphee1025/banye/releases/download/v0.3.0/Banye-0.3.0.AppImage) |

完整变更记录和所有下载文件见 [Banye 0.3.0 Release](https://github.com/darphee1025/banye/releases/tag/v0.3.0)。

## 功能

- 用“打开”或 `⌘/Ctrl+O` 选择 PDF。每份 PDF 在独立窗口打开，可以对照查看多份手册并继续写 Markdown。
- PDF 窗口提供缩略图、翻页、旋转、缩放和文本选择。按 `⌘/Ctrl+F` 查找文字，按 Enter 或 Shift+Enter 切换匹配项，Esc 关闭查找。扫描件需要文字层才能搜索。
- Markdown 编辑器仅保存 .md、.markdown、.mdown 和 .txt 文件。PDF 窗口使用 Electron 内置阅读器，独立于编辑器的写入接口。

- 在标签栏同时打开多个 Markdown 文档；每个文档分别保留编辑状态和未保存修改，关闭时可保存或取消。
- 支持文档内标题跳转、HTTP(S) 网页链接和相对路径的 Markdown/PDF 链接。
- 支持常见嵌入式 HTML 排版及表格中的上下标显示，复杂 HTML 仍有兼容限制。
- 顶部“最近”显示最近打开或保存的文档，记录保存在本机应用配置中。
- 单栏排版编辑和源码编辑，支持常见标题、列表、引用、链接、图片、代码块及 GFM 表格和任务列表。
- 顶部单行工具栏：标题、字体、颜色、粗斜体、删除线、行内代码、列表、待办、引用、代码块、表格、链接和图片。窗口较窄时可横向滚动工具栏。
- 大纲右侧分隔线可左右拖动，自动记住宽度，双击恢复默认。可收起的大纲根据标题更新；点击标题可在排版模式和源码模式中跳转。
- 纸白、暖纸、夜色三套主题，记住主题与大纲开关。
- 相对图片路径以文档所在文件夹为基准；保存时检测文件是否已在外部更改，并保留 UTF-8 BOM；修改后使用文件中首次出现的换行格式。

## 安装和运行

### Windows x64

- 运行安装版可安装到当前用户账户。
- 便携版运行时解压到临时目录，关闭后清理。把 EXE 放在可写文件夹或 U 盘中，主题和大纲设置保存在 EXE 旁的 `Banye-Data` 文件夹。迁移时一起复制该文件夹。

两个版本均自带运行时。开发者可用 `npm ci` 和 `npm run pack:win` 重新构建，生成的两个 EXE 位于 `release/banye/windows/`。

### macOS

ZIP 解压后可直接运行，DMG 可用于将应用拖入“应用程序”。

在 Apple Silicon Mac 上构建的安装包为 `release/banye/Banye-0.3.0-arm64.dmg`；打开后将 Banye 拖入“应用程序”。此本地构建未签名和公证，macOS 可能阻止启动；正式分发需要 Apple 开发者签名与公证。Intel Mac 需要在 Intel Mac 构建或配置对应架构。

### Linux

在目标 Linux 机器上安装 Node.js 22 或更新的受支持版本和 npm，下载本项目，执行：

```sh
npm ci
npm run pack:linux
```

本次 Linux x64 发布包位于 `release/banye/linux/`。两种格式使用同一 Electron 运行时。本项目目前尚未在 Linux 上实机验证，具体系统依赖和桌面集成也需要验证。DEB 元数据中的项目主页和维护者地址是本地构建占位值，不是可用的联系信息。

### 从源码运行

```sh
npm ci
npm start
```

使用 `npm run pack:mac` 在 macOS 构建 DMG 和 ZIP，使用 `npm run pack:linux` 在 Linux 构建 AppImage 和 DEB。构建可能需要网络下载 Electron 和打包依赖。

## 更新检测

点击工具栏“更新”或菜单“帮助 → 检查更新”，可查询 GitHub 最新正式 Release 并打开发布页面。检测需要网络连接，不自动安装。便携版需手动替换应用文件并保留数据目录。仅比较版本号，本地开发构建如果未修改版本号，会与同号正式版显示相同版本。

## 使用说明

- 工具栏的“大纲”按钮可显示或隐藏左侧标题导航；主题菜单切换配色。
- 顶部工具栏“源码模式”切换 Markdown 原文；切回“阅读 / 编辑模式”继续排版编辑。
- `⌘/Ctrl+O` 打开，`⌘/Ctrl+S` 保存，`⌘/Ctrl+Shift+S` 另存为，`⌘/Ctrl+/` 切换源码模式。
- 阅读模式会将文档解析后重新生成 Markdown；编辑并保存时，空白、标记写法等可能被规范化，并非逐字节保留。包含公式、Mermaid、HTML、脚注或其他扩展的文档可能不能完整转换：程序默认使用阅读和编辑模式，并尝试识别一部分扩展语法，在保存可能发生转换的修改前提示。识别并不完整。重要文件请先备份并在源码模式中编辑。
- 文字颜色和字体使用 `<span style="...">` HTML 写入；需要阅读器支持 HTML 才能显示，不能保证所有 Markdown 平台都支持。只支持内置的颜色和三种字体类型。常见 HTML 可在阅读和编辑模式中显示为预览块；复杂 HTML 和扩展语法可能不能完整保留，可以切换到源码模式编辑。
- 目前不支持 Typora 全部扩展和交互，例如数学公式和 Mermaid 的所见即所得显示。远程图片由图片地址加载，使用时可能访问网络。

## 开发与扩展

- `electron/main.cjs`：窗口、菜单、文件打开分流和写入权限检查。
- `electron/markdown.cjs` 处理文本读写、编码和外部修改检测。
- `electron/pdf.cjs` 管理独立的 PDF 窗口和查找，查找栏由 `find.html` 和 `find-preload.cjs` 提供。
- Vite 将前端依赖打入 dist。Electron 运行时只保留中英文语言包，其他系统语言下部分原生菜单可能回退到英文。
- `electron/preload.cjs`：隔离渲染进程与原生能力，暴露受限接口。
- `src/main.js`：编辑器、文档状态、模式切换和文件操作协调。
- `src/toolbar.js` 和 `src/text-style.js`：工具栏命令及受限 HTML 文字样式。
- `src/outline.js`：标题解析、导航与折叠，可独立扩展。
- `src/theme.js` 和 `src/style.css`：主题选择和 CSS 变量。新增主题时增加配色变量与菜单选项。
- `tests/`：大纲解析测试和真实 Electron 渲染窗口冒烟测试。

先运行 `npm test` 和 `npm run build`，再运行 `npm run test:desktop`、`npm run test:files`、`npm run test:toolbar` 和 `npm run test:pdf`。桌面测试需要本机图形环境。修改编辑器语法应同时考虑 Markdown 往返转换、源码模式、未保存提示以及既有文档兼容性。
