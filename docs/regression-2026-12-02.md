# 2026-12-02 回归记录

环境：macOS Chrome、Tampermonkey 5.5.1，浏览器缩放 125%。本机已更新主题脚本至 2.1.1、默认设置脚本至 4.1.1，并刷新现有对话页验证。

## 消息气泡显示

- 真实页面：`hi` 恢复为单行、右对齐、单层气泡；暖纸与暗黑外观均正常。
- 用实际消息 DOM 的临时副本测试 900px / 320px 容器，测试后移除副本；没有发送测试消息。
- 两种宽度下，`hi` 均为 1 行，气泡约 44 CSS px；中文短句也为 1 行。
- 英文长段落分别自然换为 7 / 21 行，中文长段落分别为 9 / 28 行；段落均无横向溢出，外层测量容器背景透明。
- 原生用户消息编辑框可打开、退出，正文仍为原来的 `hi`。退出编辑后 AI Studio 显示 `Edited` 标记。
- 320px 是消息容器宽度测试，不是安卓设备实测。

原因：新版 `.user-prompt-container.virtual-scroll-container` 使用虚拟滚动网格；旧主题的 `width: fit-content` 让网格内容轨收缩到零，并在原生文字气泡外重复绘制背景。修复保留测量层与高度占位，把气泡样式下移到原生 `ms-prompt-chunk.text-chunk`。

## 右侧栏自行展开

- 刷新后仍确认当前预设为 Gemini 4 Neon · Extra High，侧栏折叠。
- 手动展开后等待，面板保持可见；手动关闭后恢复折叠守护。
- 开启 / 关闭停靠在右侧的开发者工具，页面恢复宽屏后侧栏不再自行留在展开状态（修复前此步骤曾触发异常展开）。
- 通过原生按钮的程序化点击模拟非用户主动展开：守护属性为开启，800ms 后原生关闭按钮已消失，面板已由原生操作关闭。
- 输入框「选择模型」仍能打开原生模型选择器，关闭选择器后可以继续操作侧栏，再手动关闭侧栏。
- `node --test tests/panel-intent.test.cjs`：9 项通过，覆盖成功后的反复意外展开、手动开关、主题模型选择器、程序化点击、关闭自动折叠、初始化 / 配置失败及非对话路由。

守护只在配置成功或用户主动关闭后启用；自动配置期间不争抢面板。手动打开会解除守护，关闭自动折叠选项也会解除守护。

## Thought 2.1.2：适配新版活动步骤组件

新版 AI Studio 已不再用 `ms-thought-chunk` 显示该对话的思考内容，而是使用 `ms-agent-activity-steps .natural-trace`。原生结构包含顶层 Thought 折叠按钮、内部步骤折叠按钮，以及 11.5px / 最大 280px 高的灰底滚动正文框。

处理：顶层原生按钮继续负责展开状态；已完成、唯一且不含图片的思考步骤由 CSS 直接展示正文，隐藏重复的内层入口。正文改为 14px / 1.65 UI 字体，使用主题淡色与左侧细线，随主对话滚动。多步骤、进行中、错误、思考图片和非 natural-trace 活动保留内层入口；旧版组件 CSS 保留。

实际 Chrome / Tampermonkey 验证：
- 本机主题更新为 2.1.2，刷新已有对话后一次点击即可直接展开思考正文；未修改或重新发送消息。
- 空格键与回车键均能通过原生按钮收起思考；收起后保持单行，正式回答紧随其后。
- 暖纸与暗黑下均检查了实际展开渲染，确认无双重卡片或独立小滚动框；完成后恢复暖纸并收起思考。
- `tests/thought-layout.html` 在 Chrome 中显示 **15/15 passed**，包含收起后正文可见性、单层展开、文字样式、无灰底卡片、进行中和错误指示、多步骤 / 图片 / 非 Thought 活动不误折叠、暗黑主题色。进行中、错误及多步骤用例来自人工构造的原生结构夹具，没有为验证触发新的模型请求。
- `node --check aistudio-claude-theme.user.js` 通过。

本次未在安卓实机验证，也未调用真实工具任务；相关分支的结构保护通过浏览器夹具检查。

## 流畅度、配置读回与公式样式：2.1.3 / 4.1.2

### 交互性能

在同一台 Mac、同一个长数学对话、相同停靠式开发者工具视口中采集 `requestAnimationFrame` 间隔。每个动作采样约 1100ms，延迟执行动作，采样期间不读取浏览器 AX / 截图。下表为单次对比测量，单位为 ms；DOM 变更是采样窗口内 MutationObserver 记录数。

| 动作 | 优化前 P95 | 优化后 P95 | 优化前最大帧间隔 | 优化后最大帧间隔 | 优化前 / 后 DOM 变更记录 |
|---|---:|---:|---:|---:|---:|
| Thought 展开 | 61.1 | 6.2 | 144.4 | 122.2 | 14 / 0 |
| Thought 收起 | 33.9 | 6.2 | 222.2 | 116.6 | 12883 / 0 |
| 左栏展开 | 5.7 | 6.1 | 188.9 | 116.6 | 10 / 7 |
| 左栏收起 | 6.2 | 6.2 | 200.0 | 111.1 | 13 / 7 |

- 原生右栏动画的关键帧为 width `0px → 300px`、200ms ease-in。现在保留原生动画生命周期，将宽度固定在最终布局，视觉动画只使用 transform / opacity；关闭期间真实面板临时退出文档流，原生关闭完成后清理固定定位。
- Thought 不再逐帧插值整段高度；布局一次到位，答案以最多 160px 的短距离合成层平移归位。长思考仍随主对话滚动。
- 流式正文、KaTeX 子树与 Thought 内部变更不再触发主题工具栏的全套更新；去掉工具栏几何读回，标签 / 样式值不变时不重复写入。
- 采样窗口内主题按钮属性写入由 3–6 次降为 0。剩余约 110–120ms 的一次性布局峰值尚未完全消除。
- `tests/interaction-performance.html`：**22/22 passed**。覆盖快速反向操作、替换按钮后仍能优化、固定宽度动画、退出清理、后台预设流程不被动画接管、工具栏恢复、输入框及首页生命周期。
- `tests/thought-layout.html`：**15/15 passed**，原有思考样式及状态分支保持可用。

### 配置脚本失败提示

复现了两处响应式 / 初始化时序问题：选中模型后侧栏可能关闭；模型读回后到思考控件读回之间，侧栏也可能被页面重建。原逻辑只等待控件出现，不能恢复已经关闭的面板，因而依次报过「Argon 未实际选中」「找不到 Thinking Level 控件」。

修复将模型、思考强度与最终稳定性读回统一放在配置流程持有的原生面板内；面板关闭时先恢复，再读取。仍核对实际模型 / 思考值并保持 600ms，不以弹窗关闭代替成功。后台流程不参与可见侧栏的动画优化。

目标对话实测日志已显示：`已确认 Gemini 4 Argon · High，侧栏已折叠`，折叠守护属性生效。`tests/model-panel.test.cjs` 6 项通过，原侧栏意图测试 9 项通过。

### 公式实际显示与首次排版

- 原始页面资源时间线中，KaTeX CSS / JS 到导航后约 5920 / 5921ms 才发起；JS 耗时约 1635ms。页面当时有 172 个公式节点、172 个 KaTeX 渲染节点、0 个解析错误。首次看到原文再排版，与原生按需加载时序一致。
- 开发中曾尝试 preload-only CSS，实际造成回归：页面仅有 `rel=preload` 链接、生效 KaTeX 样式表为 0，`.katex-mathml` 的 position 为 static，导致备用数学层和视觉层同时出现。将链接改为正常 stylesheet 后，生效样式表变为 1，MathML 恢复 absolute，字体加载完成；实际截图中的行内公式、上下标与独立公式恢复单层正常排版。
- 最终代码提前正常加载 Google 同一份原生 KaTeX CSS，并修复已有 preload-only 链接；不预加载或执行原站安全策略限制的 JS，不改写公式正文或替换解析器。实验中的 JS 预加载已撤销。
- `tests/math-styles.test.cjs` 6 项通过，覆盖正常 stylesheet、幂等、现有样式复用、非对话路由不加载、DOM 未就绪重试及旧 preload-only 链接纠正。
- Google 自身的 preload-unused / report-only CSP 警告不等同于下载或解析失败。原生 JS 按需加载期间仍可能有短暂排版等待。

最终实页补充：原生 Angular 侧栏动画在点击后的第 0 帧尚不存在，第 1 帧才创建；控制器据此改为最多等待 3 帧，并让左右栏共用一个可取消的待执行操作。交互夹具已改为延迟创建原生播放器，仍为 22/22 通过。真实页面关闭右栏时记录到 duration=160、width 关键帧均为 300px、退出时 fixed 标记为 true；完成后 fixed 标记消失、ms-run-settings 节点为 0、折叠守护为 true。

最终脚本刷新验证：页面只有 1 份 `rel=stylesheet` 的 KaTeX 样式链接，172 个公式全部生成视觉层、0 个解析错误，MathML 备用层为 absolute，字体已 loaded；实际画面确认行内及独立公式不重复。默认设置日志再次确认 Argon · High 已生效并折叠。临时页面性能探针通过刷新移除。

## Claude 视觉精修 2.2.0（2026-12-03）

### 实页 DOM 依据与兼容边界

DOM 勘察使用现有 AI Studio 对话，没有发送新消息。改版前主题为 2.1.3，默认设置为 4.1.2；本机实际安装的公式复制脚本为 **1.0.0**，仓库版本为 1.1.0，本轮不修改其他脚本的安装状态。

- **字体覆盖原因**：实际节点链由外向内为 `.virtual-scroll-container.model-prompt-container > .turn-content > ms-prompt-chunk.text-chunk > ms-text-chunk > .markdown-wrapper.compact-markdown.v4-prose-markdown > ms-cmark-node.cmark-node > p`。原生 `.markdown-wrapper[_ngcontent-ng-c3092329961] { font-family: Inter, sans-serif; font-size: 15px; line-height: 22px }` 截断继承，导致 host / 标题为衬线而 p / li 为 Inter。新夹具保留这条原生冲突规则，检查最终 computed font，不只检查主题变量。
- **输入卡片**：`ms-prompt-box` 内 `.prompt-box-container.composer-surface` 包含 `.textarea-row > .text-wrapper > textarea` 与 `.buttons-row`；后者含 `.button-row-left.panel-controls-leading`（附件、API Key、Tools）及 `.button-wrapper.panel-controls-trailing`（主题模型选择器、麦克风、运行按钮）。布局调整保留原生控件和事件所有权。
- **免责声明**：`ms-hallucinations-disclaimer.chat-hallucinations-disclaimer` 位于 `.chat-session-content`，与对话轮次同级，不是 footer 子节点。本轮原地弱化，不跨 Angular 容器移动节点。
- **其余实页结构**：顶栏为 `ms-header > .toolbar-left / .toolbar-right`，标题和 token 在 `.title-tokencount-container`；导航使用 `.section-header`、`a.playground-link.active-override`；消息操作条是 `.actions.hover-or-edit`；参数面板为 `ms-run-settings.expanded > .overlay-header + .settings-items-wrapper`，控件包含 `.mat-mdc-select`、`.mat-mdc-slide-toggle` 与 `button.mdc-switch`；定位轨含 `.scrollbar-line`、`.scrollbar-handle` 和 `.items-scrollbar-item`。
- **代码块证据范围**：本轮真实对话未包含 `ms-code-block`。新增测试使用脚本支持的 `.code-block-header` 兼容结构，验证原生复制 / 折叠事件和局部滚动；不将此夹具记为实页代码块验证。

### 新增回归入口

- `tests/claude-visual-layout.html`：完整主题脚本在 1200 / 320 / 390 / 768px 同源 iframe 中运行，Round 2 新增时共 81 条断言，后续 Round 3 扩至 105 条。覆盖卡片容纳、上下两行、左右控件不相撞、无页面横溢、虚拟层 / 短句 / 长段 / inline edit、局部代码与表格滚动、字体继承和隔离、真实字体分段按钮、fresh-script 字体偏好读回、恢复默认、明暗表面、SVG namespace 与幂等。新增实页冲突夹具还包含原生 header 黑渐变、primary icon 深底、消息操作条深底、body.dark-theme 的 color-scheme 与 v3 light-dark 文本变量；分别检查覆盖生效及非目标节点不受影响。
- `tests/interaction-performance.html`：保留原 22 条契约，将零写入观察从单一主题按钮 attributes 扩展为完整主题按钮组和模型按钮的 attributes / childList / characterData，避免把局部观察误记为整个控件组的零写入。
- 原 `tests/thought-layout.html` 15 条、Node 21 项断言保留，包括暗色 Thought 精确色 `rgb(158, 152, 143)`。

2.2.0 已执行 `node --test tests/*.test.cjs`，21/21 通过；主题和新增 HTML 内联脚本语法检查通过。Round 2 Chrome 普通动态效果下实跑：Thought **15/15**、interaction **22/22**、visual **81/81**。visual 使用本地页面 100% 缩放，包含首页灵感按钮居中断言。表格断言要求中间行有横线、末行无重复底线且外壳收边；窄屏百分比以主容器可用宽度计算，排除原生纵向滚动条占位，同时核对两侧各 24px 留白。引用边线在非 100% 缩放下可能发生像素量化。

实页复审发现并修正了原生 `ms-header::after` 黑色羽化叠加、顶栏 primary 图标与消息操作条遗留深底，以及 `body.dark-theme` 的 dark color-scheme 导致模型弹窗 v3 light-dark 文本角色与暖纸表面不一致。对应冲突夹具全部通过。另将不随 scheme 切换的 `lockup_dark.svg` 白色字标在暖纸下设为 `brightness(0)`，并让首页灵感按钮组占满 footer、保持视觉居中；最终实页截图已确认。

### 2.2.0 安装后的实页检查

- 暖纸下实测 body / overlay 的 color-scheme 均为 light，原生 v3 文本为 `#141413`、链接为 `#A95036`；模型选择器标题、链接与选中卡片可读，强调色为陶土色，无突兀蓝色。导航字标实测 `brightness(0)`，暖纸下可读。
- 在偏好面板点击无衬线，刷新后选择仍保留；检查完成恢复衬线。
- 现有 172 个公式全部有视觉渲染层、0 个解析错误、1 份 KaTeX stylesheet、MathML 为 absolute、字体 loaded。
- 双击现有公式成功出现「已复制公式」提示；使用本机已安装的复制脚本 1.0.0，未读回剪贴板内容。
- 输入框模型入口真实打开原生模型选择器，没有选取其他模型。默认设置仍读回 Argon · High，`data-g4-keep-collapsed` 为 true。
- 可信鼠标点击与空格键均能操作原生 Thought，完成后两个入口均为 `aria-expanded=false`。本轮实页动画读回受 AX 采样干扰，未以空动画列表判断动画失效；160ms 和合成层关键帧由交互夹具验证。
- 首页按钮组居中截图确认；点击「写作」只填入草稿并使 Run 可用，清空后 Run 恢复 disabled，没有发送消息。
- 最终主题 2.2.0 已保存到 Tampermonkey 并刷新原对话，恢复暖纸 / 衬线、左右栏折叠；原有 **760px、0.5×、启动暖纸** 偏好保留，原对话无测试草稿。

本机本轮 scratch 保存四张实页图：`v220_light_chat.png`、`v220_dark_chat.png`、`v220_settings_and_sidebar.png`、`v220_home.png`。前三张来自最终脚本的原对话，首页图来自完成后已关闭的临时首页标签页。

### 同场景 DOM 折叠布局探针

本轮在主题 2.1.3 与 2.2.0 候选上采样：同一长数学对话、Chrome 125%、DevTools 右侧停靠、viewport 820 × 692、衬线字体、`prefers-reduced-motion=false`。每动作采样 1100ms，150ms 后程序化点击最后一个 Thought；采样期间不读取 AX 或截图。点击为 synthetic，`data-g4-keep-collapsed=true` 时会跳过自定义 motion capture，因此下表衡量同条件下的 DOM 折叠布局，不作为可信点击动画采样。

| 动作 | 2.1.3 / 2.2.0 帧间隔样本数 | 2.1.3 / 2.2.0 P95 (ms) | 2.1.3 / 2.2.0 最大间隔 (ms) |
|---|---:|---:|---:|
| 展开 | 171 / 170 | 6.2 / 6.2 | 117.3 / 111.2 |
| 收起 | 169 / 168 | 6.2 / 6.1 | 122.2 / 122.2 |

这一轮探针未显示 P95 退化，一次性峰值仍存在。浏览器窄屏夹具不等于安卓实机，公式复制 1.1.0 也不作为本轮已安装实页版本记载。

## Round 3：羽化、输入卡片与偏好面板精修（2026-12-03，仍为 2.2.0）

### 修正实际边界与原生装饰冲突

- **顶部羽化**：实际 `ms-header::after` 除黑渐变外还带 `transform:translateY(100%)`，会把新的 28px 渐变整体下移 28px，留下空隙。现以 `transform:none!important` 清除偏移，由 header 绘制贴边的 28px 三段向下渐变；有 header 时 toolbar 不重复绘制，旧结构无 header 时才使用 toolbar fallback。实页已读回 header 的 28px / transform none / 三段渐变，以及 toolbar 的 `display:none`。
- **对话输入卡片**：实页 textarea 最小高度 38px，桌面卡片 padding 为 13px 14px 10px、gap 8px；手机保留 13px 11px 10px。首页独立保持桌面 66px、移动 62px 的 textarea 最小高度，四宽夹具验证，不以对话态紧凑规则覆盖首页。模型选择器箭头改为 CSS chevron。
- **侧栏推广卡**：真实结构为 `ms-navbar-v2 .bottom-actions > ms-navbar-promo-card.has-promo > .promo-card-wrapper > a.promo-card > .text-container > .title + .subtitle`。原生 wrapper 和 `::after` 的 conic-gradient、阴影及动画均清除，wrapper 使用主题表面和细边线，内部链接透明；标题 / 副标题保留主题文字层级，底部 `.icon-button-row .icon-box` 使用柔和边线。暖纸实读背景为白色、背景图 none、阴影 none、伪层隐藏，暗黑截图也已确认哑光表面。
- **偏好面板**：字体区块补齐左侧 SVG 与右侧 `em#cs-drawer-font-text`，实页点击无衬线后显示「现代无衬线」，切回显示「经典衬线」。主「完成」按钮使用中性高对比配色：暖纸 `#1F1E1D / #FAF9F5`，暗黑 `#ECEAE4 / #191918`；明暗均有 computed 断言，暖纸实读一致，实际点击可正常关闭。主题按钮键盘焦点 offset 为 1px。
- **恢复默认**：三个有通知的 setter 支持可选 `{notify:false}`，原公开调用默认仍保留提示。reset 批量静默设置后只显示一次总结，并取消尚未执行的滑块 debounce，避免 140ms 后旧值或提示覆盖恢复结果。夹具先制造待执行滑块任务、立即 reset，再等待超过 debounce 时间，验证默认值稳定、仅一次总结；随后独立确认原公开 setter 的三条提示仍存在。

### 最终验收与证据

- Chrome 实跑 **Thought 15/15、interaction 22/22、visual 105/105**；原有断言保留，顶部羽化按本轮授权更新为 header 优先、toolbar fallback 的更强契约。
- 最终主题 `node --check`、Node 回归 **21/21** 与 `git diff --check` 全部通过；测试用本地 HTTP 服务已正常关闭。
- 渐变断言解析真实 CSSOM：接受省略默认 `to bottom` 方向及 `color(srgb … / alpha)` 的序列化，仍要求三段、向下、首色与当前画布一致、中间同色半透明、末端透明。反向渐变和两段渐变均会失败；不依靠字符串中必须出现方向词来判定。
- 当前 Tampermonkey 已保存同一主题 2.2.0 的精修版本；实页仍有 172 个公式、0 个解析错误，草稿为空，两个 Thought 入口均收起，折叠守护开启。原 **760px / 0.5× / 启动暖纸** 偏好保留，最终恢复暖纸 / 衬线、左右栏折叠。
- 本机原 scratch 保存 `v220_r3_light.png`、`v220_r3_dark.png`、`v220_r3_settings.png` 和 `v220_r3_light_turn.png`，分别记录羽化与公式列表、暗黑推广卡、四分区偏好面板，以及用户气泡 / Thought / 回答。

本轮没有重新采集性能数列；同场景 DOM 折叠布局探针沿用上一节记录，160ms / 合成层行为继续由交互夹具验证。
