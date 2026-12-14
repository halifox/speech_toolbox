# 转文字

「转文字」是单页音视频转写工具，支持把 MP3 和 MP4 转成可编辑、可复制、可下载的 UTF-8 TXT。选择文件和语言后点击「开始转写」。文件解码、模型推理和文字编辑都在浏览器内进行，无需账号、API Key 或本机服务。首次使用需要联网下载模型。

## 前端结构

界面由 shadcn/ui 的 Base UI 组件构成，使用官方 `b0` preset。侧栏、顶部栏和内容区沿用 [dashboard-01](https://ui.shadcn.com/blocks/dashboard) 的布局。侧栏只保留「历史记录」入口，主页面列出文件名、完成时间和运行方式。点击右上角「新建转写」后，依次打开转写表单、进度和结果弹窗。点击历史记录的「查看」，也可在结果弹窗编辑和导出。操作列的「删除」需在弹窗中确认。深浅色跟随系统设置。

`src/index.css` 由 shadcn CLI 生成。重新应用主题时运行 `pnpm dlx shadcn@latest apply --preset b0`。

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

Wrangler 使用 [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/) 托管 `dist/`。可先在本机运行同一份构建。

```sh
pnpm build
pnpm exec wrangler dev
```

只检查配置和构建产物时，运行 `pnpm exec wrangler deploy --dry-run`。正式发布前，请用 `pnpm exec wrangler login` 登录具备权限的账号，再运行 `pnpm deploy`。该脚本先构建，再调用 Wrangler 发布。

## 模型与运行方式

- 「转写模型」默认 Whisper Small，可选 Whisper Tiny。Small 从当前站点加载，WebGPU 使用 FP32 权重，WASM 使用 Q8。Small 的两套权重合计约 1.13 GiB，浏览器只请求所选后端的资源。Small 来自 [onnx-community/whisper-small 固定版本](https://huggingface.co/onnx-community/whisper-small/tree/36050c46d777d46dc4b5f43f6d90574fc38f8732)。
- 勾选「区分说话人」后，Worker 使用 [Sherpa-ONNX WASM](https://github.com/moeru-ai/sherpaw/tree/main/packages/speaker-diarization)、[pyannote 分段模型](https://huggingface.co/csukuangfj/sherpa-onnx-pyannote-segmentation-3-0)和 [CAM++ 中文/英文声纹模型](https://huggingface.co/moeru-ai/sherpaw-campplus-zh-en-advanced)，在文本中插入「说话人 1」等标签。编号只在本次录音中有效，多人同时说话时可能漏字或归属不准。Whisper 继续使用表单所选的运行方式。
- `pnpm dev` 和 `pnpm build` 会先准备这些额外资源，也可单独运行 `pnpm models:prepare`。首次准备需要联网和 `curl`，后续复用本地文件。脚本固定下载版本并对大文件分片，每个分片至多 24 MiB。


- 默认模型为 Hugging Face 上的 [onnx-community/whisper-tiny](https://huggingface.co/onnx-community/whisper-tiny)，是支持中文和英文的多语言 Whisper Tiny ONNX 模型。使用 Transformers.js 3.8.1，在 Web Worker 中加载及推理。
- 默认使用 WebGPU 和 FP32 权重，也可在「新建转写」中手动选择 WASM 和 Q8 权重。所选模式不可用或失败时会报告错误，由用户决定是否切换。页面显示实际运行的后端。ONNX Runtime 文件随网站静态资源提供。
- 模型文件通过浏览器 Cache Storage 缓存。页面保持打开时还可复用 Worker 中已加载的模型。浏览器的隐私模式、存储配额、清理策略会影响缓存。
- 使用「自动识别」时，从首个含有效声音的音频段预测整份文件的语言。「中文」及「英文」直接指定模型语言。长文件按最多 25 秒的窗口转写，相邻窗口重叠 3 秒，按顺序拼接并去除可匹配的重复片段。
- 下载的 TXT 沿用原始文件的主文件名，内容为编辑区当前文本。转写完成后自动保存文字、文件名、完成时间和推理后端。历史只保存在当前浏览器，刷新后可以打开、编辑和导出，音视频文件本身不会归档。

## 支持和限制

- 推荐使用最新版桌面 Chrome。其他支持 Web Audio、Web Workers、WebAssembly 和 Cache Storage 的浏览器可尝试 WASM。建议通过 HTTPS 或本机回环地址使用，以获得 WebGPU、缓存和剪贴板支持。
- 支持 MP3 和带可解码音轨的 MP4，MP4 推荐 AAC 音轨。原生解码受浏览器、操作系统、封装和音频编码支持影响。
- 单文件上限为 100 MB（100 MiB）和 20 分钟。浏览器会将文件整体读入内存并解码，时长在解码后确认。内存较少的设备可先将长文件裁成更短的片段。
- 极低音量和空模型输出会显示未识别到语音。背景噪声可能被模型误识别。轻量模型可能产生同音字、标点或分段边界错误，导出前可直接编辑。
- 断网能力取决于页面和运行资源是否已加载。项目未安装 Service Worker，断网刷新时页面可能无法打开。

## 本地验收记录

macOS Chrome 使用约 15 秒的双人中文合成录音验证了 Whisper Small 和说话人区分。WebGPU FP32 与 WASM Q8 均识别出两位说话人，并保留两段的主要内容。历史删除经过取消、确认和刷新验证。

在 Apple Silicon macOS 上，以系统中文语音生成约 5.5 秒的 MP3 和 H.264/AAC MP4，并将 MP3 拼接成约 39 秒的长录音。测试使用 Wrangler 提供的生产构建。

| 环境或项目 | 实测结果 |
| --- | --- |
| TypeScript、Vite、Wrangler | 锁文件安装、类型检查、生产构建、Vite 开发与预览、本地静态站点和部署 dry run 均通过 |
| Chrome 158 | WebGPU 完成中文 MP3 自动识别、中文 AAC MP4 和长 MP3 分段转写。检查了编辑内容、剪贴板和 UTF-8 TXT 字节及下载名 |
| Chrome WASM | 手动选择 WASM 后完成中文 MP3 转写。WebGPU 不可用时显示错误，保留当前模式 |
| 上传和错误恢复 | 验证键盘上传、拖放、取消运行中的 Worker、重新转写、空文件、损坏 MP3、无音轨 MP4、静音和模型下载失败后的重试。101 MiB 及 20 分 01 秒样本被正确拒绝 |
| 模型缓存 | 重复转写未重新请求模型。刷新页面创建新 Worker 后，即使阻断 Hugging Face 请求，也能从 Cache Storage 加载模型 |
| 离线 | Chrome 已打开并完成一次模型加载的页面，断网后可转写 AAC MP4。完全断网刷新页面失败 |
| Safari 27.2 | 在 Safari 应用中用同一组中文 MP3 和 AAC MP4 完成 WebGPU 转写。Playwright WebKit 27.2 也通过这两项 |

接近 20 分钟上限的准确率、耗时和移动设备内存表现尚未测量。正式 Cloudflare 发布需取得发布授权。
