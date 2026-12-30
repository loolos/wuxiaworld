# 江湖行

**[在线试玩 · 雪松驿](https://loolos.github.io/wuxiaworld/)**　·　[查看部署状态](https://github.com/loolos/wuxiaworld/actions/workflows/pages.yml)

点击或轻触地图行走，也可以用方向键或 WASD。靠近驿使或木箱后点击下方按钮或按空格交互。支持横竖屏切换，刷新会重置进度。

公开试玩版使用独立绘制的雪地图、人物和原创对白。战斗尚未开放。[本地版说明](game/README.md)介绍如何运行胡斐居场景。

## 发布

首次合并到 main 并成功部署后，试玩链接即可访问。PR 自动运行测试并构建公开版。推送到 main 或在 Actions 中选择 main 手动运行工作流，会将 `game/pages-dist` 发布到 GitHub Pages。

在 `game/` 下执行 `npm ci` 和 `npm run build:pages` 可复现公开构建。请勿上传包含原游戏素材的本地版 `game/dist`。
