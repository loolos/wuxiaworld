# 给编程 agent 的说明

网页游戏，代码在 `game/`（TypeScript + Canvas + Vite，无框架、无后端）。合并到 `main` 会自动发布。

## 开工

1. 打开 `docs/tasks/README.md`，做第一个未勾选的任务。一次只做一个。
2. 只读任务里「先读」列出的文件。需要背景时再查 `docs/架构设计.md` 的对应章节。
3. 做完后按「完成标准」逐条自查，勾选任务，提交。

## 不要整份打开的文件

这些文件很大，会占满上下文。需要时用脚本取几行：

- `maps/grids/mmap.json`、`sprites/report.json`
- `kdef/events.jsonl`、`flow/events_readable.jsonl`、`flow/场景事件流程.md`
- `data/*.json`、`talk/talk.txt`
- `game/content/world/` 下的文件

查剧情用 `game/tools/trace.mjs`，例如 `node tools/trace.mjs event 54`、`scene 5`、`item 135`。用法见文件开头。

## 命令（在 `game/` 下执行，Node 22.18+）

```sh
npm ci          # 首次
npm test        # 全部测试
npm run build   # 类型检查 + 构建
npm run dev     # 本地试玩
```

## 规则

- `core/` 不引用 `content/`、`ui/`，不碰 DOM。`content/` 不引用 `ui/`。
- `core/` 和 `content/` 里相互导入值时写 `.ts` 后缀，否则 Node 测试跑不起来。只导入类型时用 `import type`。
- Node 直接运行 TypeScript，不支持 `enum`、`namespace` 和构造函数参数属性（`constructor(private x)`）。
- 会变的数据只放在 `State`。改字段时必须让旧存档继续可用，并加测试。
- 不新增运行时依赖。不改 `data/`、`kdef/`、`talk/`、`sprites/`、`maps/` 里已有的文件，任务 07 新增的除外。
- 不为了通过测试而删除或放宽已有测试。任务明确要求改的除外。
- 界面文字用简体中文，人名、物品名保留原数据的繁体。
- 代码风格照旧：两空格缩进、单引号、语句末尾不加分号、注释写原因。

## 提交

- 从最新 `main` 建分支，每个任务一个分支、一个 PR。
- `npm test` 和 `npm run build` 都通过才提交。
- PR 的 `build` 检查成功后可直接合并，仓库主人已说明不用逐个询问。
- 遇到以下情况先停下来问：会丢失玩家存档，需要删除已有功能，任务描述与代码实际不符。
