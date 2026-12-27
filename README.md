# 转文字

「转文字」是单页音视频转写工具，支持把 MP3 和 MP4 转成可编辑、可复制、可下载的 UTF-8 TXT。选择文件和语言后点击「开始转写」。文件解码、模型推理和文字编辑都在浏览器内进行，无需账号、API Key 或本机服务。首次使用时，浏览器从当前站点加载模型。

## 前端结构

界面由 shadcn/ui 的 Base UI 组件构成，使用官方 `b0` preset。侧栏、顶部栏和内容区沿用 [dashboard-01](https://ui.shadcn.com/blocks/dashboard) 的布局。侧栏提供「历史记录」和「麦克风实时字幕」两个入口。文件历史页列出文件名、完成时间和运行方式。点击右上角「新建转写」后，依次打开转写表单、进度和结果弹窗。点击历史记录的「查看」，也可在结果弹窗编辑和导出。操作列的「删除」需在弹窗中确认。深浅色跟随系统设置。

`src/index.css` 由 shadcn CLI 生成。重新应用主题时运行 `pnpm dlx shadcn@latest apply --preset b0`。

## 麦克风实时字幕

在侧栏打开「麦克风实时字幕」，点击历史表格右上角的「新建」。选择识别语言和运行模式，再点击「开始录音」并允许麦克风权限。浏览器通过 AudioWorklet 采集音频，优先在停顿处切段，并在 Worker 中复用 Whisper Tiny 和 Silero VAD，逐段显示字幕。首次识别可能需要加载模型。

点击「结束并保存」会停止录音，等待剩余音频转写完成，再返回字幕历史。切换侧栏也会结束当前录音。字幕逐段写入当前浏览器，关闭或刷新页面时可恢复已经识别的文字。历史中可查看、编辑、复制和导出 TXT，原始录音只在设备上临时处理。单次录音上限为 20 分钟，需要通过 HTTPS 或 localhost 访问。

## 声音克隆

侧栏的「声音克隆」可使用 3–15 秒的 WAV、MP3 或 M4A 参考录音生成英文语音。确认拥有使用权限后，输入最多 160 个字符的英文文本，生成结果可试听或下载为 24 kHz WAV。

该功能使用 [Chatterbox ONNX 固定版本](https://huggingface.co/onnx-community/chatterbox-ONNX/tree/3cab09af388d3f02bba43443fce88c1f4525ac43)，需要支持 WebGPU 和 FP16 的浏览器及显卡。首次运行从 Hugging Face 下载约 1.5 GB 模型资源，运行时资源来自 jsDelivr。参考音频、合成文本及产物在设备上处理，无需本机服务或账号。

## 本地开发

推荐 Node.js 24，使用项目指定的 pnpm 版本。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

打开 Vite 输出的本地地址。生产构建和预览命令如下。

```sh
pnpm typecheck
pnpm build
pnpm preview
```

## Cloudflare Workers 部署

生产站点使用 [transcribe.halifox.app](https://transcribe.halifox.app)。

Wrangler 使用 [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/) 托管应用构建产物。`public/models/` 和 `public/licenses/` 的内容由 R2 bucket `transcribe-models` 提供。Cloudflare Worker 通过 R2 绑定流式转发现有的 `/models/` 和 `/licenses/` 请求，Cloudflare 构建和部署无需本地模型文件。Tiny 大权重以完整 ONNX 对象提供，Small 和说话人资源中的大文件按现有分片路径提供。

Vite 本地开发和预览会将 `/models/` 和 `/licenses/` 转发到 R2 的公开读取地址。运行 `pnpm dev` 后，请始终用 [http://localhost:5173](http://localhost:5173) 打开应用，以复用浏览器的模型缓存。端口被占用时，Vite 会报错退出。预览可运行 `pnpm build` 和 `pnpm preview`。首次加载模型需要连接 R2。

更新模型或许可证时，可将待上传资源放到 `public/models/` 和 `public/licenses/`，再运行 `pnpm models:upload`。日常开发、构建和部署无需这两个目录。

只检查配置和构建产物时，运行 `pnpm exec wrangler deploy --dry-run`。正式发布前，请用 `pnpm exec wrangler login` 登录具备权限的账号，再运行 `pnpm deploy`。

## GitHub Release

应用版本使用 CalVer，格式为 `YYYY.M.PATCH`。月份使用 1 到 12，不补零。每月首版的 PATCH 为 0，同月后续版本依次加 1，例如 `2026.12.0`、`2026.12.1`、`2027.1.0`。版本元数据和 ZIP 文件名使用去掉 `v` 前缀的版本。

推送到 `main` 会自动发版。工作流按 UTC 年月读取远端标签，取当月最大 PATCH 加 1，当月没有标签时从 0 开始。构建和附件校验通过后，工作流创建标签并发布 Release。同一提交已有 CalVer 标签时会沿用该标签。自动发版串行执行，连续推送时 GitHub Actions 可能合并仍在排队的运行。

推送标签会启动 **Build and release** 工作流。无效标签会在安装依赖前失败。在 GitHub Actions 手动运行同一工作流时，填写远端已有的 CalVer 标签会构建该标签对应的提交并发布附件。留空会按所选 ref 的 `package.json` 版本构建，ZIP 可从该次运行的 Artifacts 下载。

项目的完整 Release 附件清单只有 Web ZIP。例如标签 `v2026.12.0` 对应 `transcribe-web-2026.12.0.zip`。ZIP 包含 `dist/`、`cloudflare-worker.ts` 和 `wrangler.jsonc`。页面 HTML 的 `version` 元数据记录构建版本。同源模型服务仍由部署环境提供，部署方式见上文。

## 模型与运行方式

- 「转写模型」默认 Whisper Small，可选 Whisper Tiny。Small 从当前站点加载，WebGPU 使用 FP32 权重，WASM 使用 Q8。Small 的两套权重合计约 1.13 GiB，浏览器只请求所选后端的资源。Small 来自 [onnx-community/whisper-small 固定版本](https://huggingface.co/onnx-community/whisper-small/tree/36050c46d777d46dc4b5f43f6d90574fc38f8732)。
- 勾选「区分说话人」后，Worker 使用 [Sherpa-ONNX WASM](https://github.com/moeru-ai/sherpaw/tree/main/packages/speaker-diarization)、[pyannote 分段模型](https://huggingface.co/csukuangfj/sherpa-onnx-pyannote-segmentation-3-0)和 [CAM++ 中文/英文声纹模型](https://huggingface.co/moeru-ai/sherpaw-campplus-zh-en-advanced)，在文本中插入「说话人 1」等标签。编号只在本次录音中有效，多人同时说话时可能漏字或归属不准。Whisper 继续使用表单所选的运行方式。
- 更新 Small 或说话人资源时，可用 `pnpm models:prepare` 下载固定版本。脚本要求联网和 `curl`，生成的分片每片至多 24 MiB。

- 转写使用支持中文和英文的 Whisper Tiny ONNX。权重、配置和分词器从 R2 读取。Web Worker 使用 Transformers.js 3.8.1 从当前站点加载模型并运行推理，无需访问 Hugging Face。模型来自 [onnx-community/whisper-tiny 的固定版本](https://huggingface.co/onnx-community/whisper-tiny/tree/ff4177021cc41f7db950912b73ea4fdf7d01d8e7)，许可证通过同源的 `/licenses/` 路径读取。
- 默认使用 WebGPU 和 FP32 权重，也可在「新建转写」中手动选择 WASM 和 Q8 权重。所选模式不可用或失败时会报告错误，由用户决定是否切换。页面显示实际运行的后端。浏览器从同源 URL 加载 R2 中完整的 Tiny 权重，Small 继续使用分片。ONNX Runtime 文件也随网站静态资源提供。
- 模型文件通过浏览器 Cache Storage 缓存。页面保持打开时还可复用 Worker 中已加载的模型。浏览器的隐私模式、存储配额、清理策略会影响缓存。
- 转写前在同一个 Web Worker 内用 [Silero VAD v6.2](https://github.com/snakers4/silero-vad/tree/v6.2) 检测人声。Silero VAD 权重由当前站点提供，Cloudflare 部署时从 R2 读取。短人声段合并到最多 25 秒，优先在停顿处切分。连续讲话超过窗口时使用 3 秒重叠，并对重叠窗口的接缝去重。VAD 运行失败时回退到固定重叠窗口。
- 下载的 TXT 沿用原始文件的主文件名，内容为编辑区当前文本。转写完成后自动保存文字、文件名、完成时间和推理后端。历史只保存在当前浏览器，刷新后可以打开、编辑和导出，音视频文件本身不会归档。

## 支持和限制

- 推荐使用最新版桌面 Chrome。其他支持 Web Audio、Web Workers、WebAssembly 和 Cache Storage 的浏览器可尝试 WASM。建议通过 HTTPS 或本机回环地址使用，以获得 WebGPU、缓存和剪贴板支持。
- 支持 MP3 和带可解码音轨的 MP4，MP4 推荐 AAC 音轨。原生解码受浏览器、操作系统、封装和音频编码支持影响。
- 单文件上限为 100 MB（100 MiB）和 20 分钟。浏览器会将文件整体读入内存并解码，时长在解码后确认。内存较少的设备可先将长文件裁成更短的片段。
- 极低音量和空模型输出会显示未识别到语音。背景噪声可能被模型误识别。轻量模型可能产生同音字、标点或分段边界错误，导出前可直接编辑。
- 通过本机 Vite 服务打开时，断开互联网也可加载页面和模型。访问远程部署需要能连到该站点。项目未安装 Service Worker，断网刷新远程页面时可能无法打开。

## 本地验收记录

macOS Chrome 使用约 15 秒的双人中文合成录音验证了 Whisper Small 和说话人区分。WebGPU FP32 与 WASM Q8 均识别出两位说话人，并保留两段的主要内容。历史删除经过取消、确认和刷新验证。

在 Apple Silicon macOS 上，以系统中文语音生成约 5.5 秒的 MP3 和 H.264/AAC MP4，并将 MP3 拼接成约 39 秒的长录音。测试使用 Wrangler 提供的生产构建。

| 环境或项目 | 实测结果 |
| --- | --- |
| TypeScript、Vite、Wrangler | 锁文件安装、类型检查、生产构建、Vite 开发与预览、本地静态站点和部署 dry run 均通过 |
| Chrome 158 | WebGPU 完成中文 MP3 自动识别、中文 AAC MP4 和长 MP3 分段转写。检查了编辑内容、剪贴板和 UTF-8 TXT 字节及下载名 |
| Chrome WASM | 手动选择 WASM 后完成中文 MP3 转写。WebGPU 不可用时显示错误，保留当前模式 |
| 上传和错误恢复 | 验证键盘上传、拖放、取消运行中的 Worker、重新转写、空文件、损坏 MP3、无音轨 MP4、静音和模型下载失败后的重试。101 MiB 及 20 分 01 秒样本被正确拒绝 |
| 同站模型加载 | 在全新 Chrome 会话中阻止全部站外请求，WebGPU 和 手动选择的 WASM均完成中文 MP3 转写。两次测试均未发起站外请求 |
| 模型缓存 | 重复转写未重新请求模型。刷新页面创建新 Worker 后，也能从 Cache Storage 加载模型 |
| 离线 | Chrome 已打开并完成一次模型加载的页面，断网后可转写 AAC MP4。完全断网刷新页面失败 |
| Safari 27.2 | 在 Safari 应用中用同一组中文 MP3 和 AAC MP4 完成 WebGPU 转写。Playwright WebKit 27.2 也通过这两项 |

接近 20 分钟上限的准确率、耗时和移动设备内存表现尚未测量。正式 Cloudflare 发布需取得发布授权。
