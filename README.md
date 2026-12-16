# 收集箱排程 · Inbox Timeboard

一个非官方 NextTodo 插件。把收集箱里的事项排到日历上，从时间段直接开始专注，再回看实际做了多久。**原事项还是同一条**，排多段也不用复制待办。

[下载 1.29.7 安装包](https://github.com/Eizenyz/nexttodo-inbox-timeboard/releases/download/v1.29.7/plugin.zip) · [版本说明](https://github.com/Eizenyz/nexttodo-inbox-timeboard/releases/tag/v1.29.7) · [查看源码](plugin/src)

## 界面预览

**收集箱排程 · 桌面**：左边选事项，右边安排时间段。

![收集箱排程：左侧事项列表，右侧日历时间块](docs/screenshots/planner-desktop.png)

**排程专注日志 · 桌面**：左边查看实际记录和暂停分段，右边开钟。

![桌面专注日志：可放大的时间轴、分段记录和右侧番茄钟](docs/screenshots/journal-desktop.png)

**番茄钟 · 手机布局**：可按事项或文件夹开钟，随手记下进展，不暂停计时。

<img src="docs/screenshots/focus-mobile.png" alt="手机专注页：论文项目倒计时、暂停和随手记" width="300">

<sub>截图使用演示数据。手机图为 360 像素宽的网页模拟，不是 Android 真机截图。</sub>

## 安装与更新

- **新安装**：NextTodo → 设置 → 插件 → 添加插件 → 从 GitHub 安装，输入 `Eizenyz/nexttodo-inbox-timeboard`。也可下载 `plugin.zip`，选择「从文件安装」。
- **已有文件版**：结束计时并备份后，在原插件详情中选「从文件更新」。GitHub 版与文件版的插件身份不同，另外装一份不会自动继承旧记录。

插件使用 NextTodo 提供的事项写入和通知接口，不请求联网权限。原事项的先后关系、截止与完成状态仍由 NextTodo 管理。

## 给开发者

源码和构建配置在 [`plugin/`](plugin)。入口为 [`src/main.ts`](plugin/src/main.ts)（排程）和 [`src/focus-entry.ts`](plugin/src/focus-entry.ts)（专注日志）。[插件清单](plugin/plugin.json) 定义两个入口及所需权限。

使用 Node.js 24：

```sh
cd plugin
npm ci
npm run build
npm run check -- --strict
npm test
```

安装包输出到 `plugin/dist/plugin.zip`。本次重建的七个包内文件与已发布的 1.29.7 对应文件逐一核对一致。包内自带说明保留了历史版本标题，当前版本以清单和 Release 为准。

## English

Inbox Timeboard is an unofficial NextTodo plugin with a day planner and a focus journal. Schedule multiple blocks for the same task, start one timer from a task or folder, and review the time actually spent. [Download the plugin](https://github.com/Eizenyz/nexttodo-inbox-timeboard/releases/tag/v1.29.7) or [browse the source](plugin/src). Existing file-based installs should use **Update from file** to retain their existing plugin identity and records.
