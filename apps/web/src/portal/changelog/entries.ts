export type ChangelogEntry = {
  id: string
  date: string
  title: string
  changes: readonly string[]
}

// Community changes recorded in README.md. These describe source capabilities,
// not deployment or real-model acceptance results.
export const CHANGELOG_ENTRIES: readonly [ChangelogEntry, ...ChangelogEntry[]] = [
  {
    id: '2026-12-09-bottom-dock-one-click-film',
    date: '2026-12-09',
    title: '底部「一键成片」直达入口与空画布主创作区',
    changes: [
      '底部工具栏外显 Studio Obsidian 高对比「一键成片」主按钮与上方工作台面板，实时展示成片进度与异常状态。',
      '支持当前章节、画布剧本、一句话成片与小说按章四类来源；空画布直接展开一句话成片 Hero 卡片。',
      '统一节点工具栏与弹窗成片按钮样式，收口文本与章节一键成片调用链路。',
    ],
  },
  {
    id: '2026-12-08-canvas-perf-and-pixelvault',
    date: '2026-12-08',
    title: '画布渲染性能优化与 PixelVault 媒体托管',
    changes: [
      '同步画布渲染、连线路由与媒体运行时优化，显著降低大画布拖拽缩放与多视频预览卡顿。',
      '未配置 S3 对象存储时支持通过 PIXELVAULT_API_KEY 托管 TTS 音频与参考图供上游模型拉取。',
    ],
  },
  {
    id: '2026-11-15-remove-bg-leonardo',
    date: '2026-11-15',
    title: '去背景接口迁移与多架构构建优化',
    changes: [
      '去背景接口 /proxy/remove-bg 迁移至 Leonardo.Ai，恢复稳定抠图能力。',
      '自动/手动/提交前画布保存改为串行协调并按修订号触发自动保存；CI 切换原生多架构 Docker 镜像构建。',
    ],
  },
  {
    id: '2026-10-28-subtitle-timeline',
    date: '2026-10-28',
    title: '可编辑字幕时间轴',
    changes: [
      '字幕支持整段拖动、两端改时、重叠分行、点击定位和键盘微调，选中轨道同步定位字幕内容。',
      '重复视频实例分别编辑，对时随节点保存；预览和本地导出同时显示重叠字幕。',
      '修正分割视频导出的源时间偏移，保留现有字幕识别与样式设置。',
    ],
  },
  {
    id: '2026-10-27-subtitle-style',
    date: '2026-10-27',
    title: '字幕样式',
    changes: [
      '视频合成编辑器支持字体、字号、粗体、颜色、描边、背景、位置、对齐和上下边距设置。',
      '字幕样式随节点保存，重开编辑器继续编辑；预览与浏览器本地导出共用绘制逻辑。',
      '当日同步字幕样式子项；可编辑字幕时间轴随后于 10 月 28 日同步。',
    ],
  },
  {
    id: '2026-10-26-manual-tools',
    date: '2026-10-26',
    title: '手动去噪、MCP 助手接入与剧本导出',
    changes: [
      '手动去噪支持轻度修复与清晰度增强，以保留原图材质为目标，不再强加渲染风格。',
      'MCP 页面可生成专用密钥并复制 AI 助手接入提示词，关闭弹窗清除内存凭据。',
      '流水线支持选择多个章节，将已保存的逐片段提示词按顺序导出为 TXT。',
    ],
  },
  {
    id: '2026-10-21-pipeline',
    date: '2026-10-21',
    title: '创作流水线与画布双视图',
    changes: [
      '同一项目可在创作流水线与节点画布间切换，查看剧本、角色与场景、分镜、视频片段及成片。',
      '流水线支持章节选择、素材筛选、媒体预览与当前阶段未完成素材生成，沿用画布执行链路。',
    ],
  },
  {
    id: '2026-10-20-image-compare',
    date: '2026-10-20',
    title: '图片对比节点',
    changes: [
      '新增并排、滑动分割、叠加透明度和按住切换四种图片对比模式。',
      '框选两张图片即可创建对比节点并连线，对比设置随节点保存。',
    ],
  },
]

export const LATEST_CHANGELOG_ID = CHANGELOG_ENTRIES[0].id
