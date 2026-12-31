# 江湖行

**[在线试玩 · 飞狐外传](https://loolos.github.io/wuxiaworld/)**　·　[查看部署状态](https://github.com/loolos/wuxiaworld/actions/workflows/pages.yml)

点击或轻触地图行走，也可以用方向键或 WASD。点击木箱或刀谱标签即可自动走近拾取。靠近胡斐后点击下方按钮或按空格交谈。支持横竖屏切换，自动保存移动位置和已完成的事件。

在线试玩与本地版共用仓库中的原版场景、人物精灵、头像和对白。首次交谈后可与胡斐切磋，或前往阎基居迎战阎基、找回刀谱并邀请胡斐入队。入队后可继续追查阎基、救援苗人凤、前往药王庄求药，最终由胡斐出战，争取《飞狐外传》和冷月宝刀。[本地版说明](game/README.md)介绍如何运行胡斐居场景。

## 发布

PR 自动运行测试并构建公开版。推送到 main 或在 Actions 中选择 main 手动运行工作流，会将 `game/dist` 发布到 GitHub Pages。

在 `game/` 下执行 `npm ci` 和 `npm run build` 可复现公开构建。
