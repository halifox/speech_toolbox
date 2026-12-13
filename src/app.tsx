import { useRef, useState, type DragEvent } from "react";
import {
  AudioLines, Check, CircleAlert, Clipboard, Download, FileAudio, FileText,
  FileVideo, Globe2, LoaderCircle, Play, ShieldCheck, Upload, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { languages, type Backend, type Language, type Status } from "@/lib/protocol";
import { useTranscription } from "@/lib/use-transcription";
import { cn } from "@/lib/utils";

const backendNames: Record<Backend, string> = { webgpu: "WebGPU", wasm: "WASM" };

function Processing({ status }: { status: Status }) {
  let label: string;
  let detail: string | undefined;
  let value: number | undefined;
  switch (status.stage) {
    case "reading": label = "正在读取文件"; break;
    case "decoding": label = "正在解码音频"; break;
    case "starting": label = "正在启动转写组件"; break;
    case "fallback": label = "WebGPU 无法运行，正在切换至 WASM"; break;
    case "loading":
      label = `正在下载或加载模型 · ${backendNames[status.backend]}`;
      detail = status.file;
      value = status.percent;
      break;
    case "transcribing":
      label = `正在转写 · ${backendNames[status.backend]}`;
      detail = `已完成 ${status.done} / ${status.total} 段`;
      value = status.done / status.total * 100;
      break;
  }

  return (
    <div className="mt-5 rounded-xl border border-line bg-paper p-4" role="status">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <LoaderCircle aria-hidden className="size-4 shrink-0 animate-spin text-accent motion-reduce:animate-none" />
        <span>{label}</span>
        {value !== undefined && <span className="ml-auto tabular-nums text-muted">{Math.round(value)}%</span>}
      </div>
      {detail && <p className="mt-1 break-all pl-6 text-xs text-muted">{detail}</p>}
      {value !== undefined && <div className="mt-3"><Progress value={Math.max(0, Math.min(100, value))} label={detail ?? label} /></div>}
    </div>
  );
}

function readableSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

export function App() {
  const { file, language, setLanguage, status, error, notice, result, choose, start, cancel, edit } = useTranscription();
  const input = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [copyState, setCopyState] = useState<"copied" | "failed">();
  const FileIcon = file && /\.mp4$/i.test(file.name) ? FileVideo : FileAudio;
  const canExport = Boolean(result?.text.trim());

  function selectFiles(files: FileList | null) {
    setCopyState(undefined);
    choose(files);
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    selectFiles(event.dataTransfer.files);
  }

  async function copy() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.text);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  }

  function download() {
    if (!result || !file) return;
    const url = URL.createObjectURL(new Blob([result.text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name.replace(/\.(mp3|mp4)$/i, "") + ".txt";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  return (
    <>
      <header className="border-b border-line/80 bg-paper">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
          <div className="flex items-center gap-2.5 text-[15px] font-bold">
            <span className="grid size-8 place-items-center rounded-lg bg-accent text-white"><AudioLines aria-hidden className="size-4.5" /></span>
            转文字
          </div>
          <span className="flex items-center gap-1.5 text-xs font-semibold text-accent"><ShieldCheck aria-hidden className="size-4" /> 本地处理</span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pt-13 pb-10 sm:px-8 sm:pt-18">
        <div className="mb-9 sm:mb-12">
          <h1 className="text-[clamp(2.45rem,6vw,4.2rem)] leading-tight font-extrabold tracking-[-0.075em]">音视频<span className="text-accent">转文字</span></h1>
          <p className="mt-4 text-sm leading-relaxed text-muted sm:text-base">首次使用需下载模型，音视频在设备上处理。</p>
        </div>

        <div className="grid items-stretch gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <section aria-labelledby="upload-heading" className="panel">
            <div className="mb-5 flex items-center gap-3">
              <span className="section-icon"><FileAudio aria-hidden className="size-5" /></span>
              <h2 id="upload-heading" className="text-lg font-bold">音视频文件</h2>
            </div>

            <input ref={input} type="file" accept=".mp3,.mp4" hidden onChange={(event) => {
              selectFiles(event.currentTarget.files);
              event.currentTarget.value = "";
            }} />
            <div
              onDragEnter={(event) => { event.preventDefault(); if (!status) { dragDepth.current++; setDragging(true); } }}
              onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = status ? "none" : "copy"; }}
              onDragLeave={() => { if (--dragDepth.current <= 0) { dragDepth.current = 0; setDragging(false); } }}
              onDrop={drop}
            >
              <button type="button" disabled={Boolean(status)} onClick={() => input.current?.click()}
                className={cn("flex min-h-44 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-drop bg-drop-bg px-4 py-5 text-center transition-colors enabled:cursor-pointer enabled:hover:border-accent enabled:hover:bg-soft focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-focus", dragging && "border-accent bg-soft")}
                aria-label={file ? `更换文件，当前文件 ${file.name}` : "选择音视频文件"}
                aria-describedby="file-limit">
                <span className="mb-1 grid size-11 place-items-center rounded-xl border border-line bg-white text-accent shadow-xs">
                  {file ? <FileIcon aria-hidden className="size-5" /> : <Upload aria-hidden className="size-5" />}
                </span>
                <span className="max-w-full break-all text-sm font-bold">{file?.name ?? "点击选择或拖放文件"}</span>
                <span id="file-limit" className="text-xs leading-5 text-muted">
                  {file ? `${readableSize(file.size)} · 点击更换` : "MP3 或 MP4 · 最大 100 MB · 最长 20 分钟"}
                </span>
              </button>
            </div>

            <div className="mt-5">
              <label htmlFor="language" className="mb-2 flex items-center gap-2 text-sm font-semibold"><Globe2 aria-hidden className="size-4 text-muted" /> 转写语言</label>
              <Select value={language} onValueChange={(value) => setLanguage(value as Language)} disabled={Boolean(status)}>
                <SelectTrigger id="language"><SelectValue /></SelectTrigger>
                <SelectContent>{languages.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
              </Select>
            </div>

            {status ? (
              <>
                <Processing status={status} />
                <Button className="mt-4 w-full" variant="outline" onClick={cancel}><X aria-hidden /> 取消转写</Button>
              </>
            ) : (
              <Button className="mt-5 w-full" disabled={!file} onClick={() => { setCopyState(undefined); void start(); }}>
                <Play aria-hidden /> {error && file ? "重试转写" : result ? "重新转写" : "开始转写"}
              </Button>
            )}
            {error && <p role="alert" className="mt-4 flex gap-2 text-sm leading-6 text-error"><CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />{error}</p>}
            {notice && <p role="status" className="mt-4 text-sm text-muted">{notice}</p>}
          </section>

          <section aria-labelledby="result-heading" className="panel flex flex-col">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="section-icon"><FileText aria-hidden className="size-5" /></span>
                <h2 id="result-heading" className="text-lg font-bold">转写结果</h2>
              </div>
              {result && <span role="status" className="text-xs font-semibold text-accent">{backendNames[result.backend]} · 已完成</span>}
            </div>
            {result ? (
              <Textarea aria-label="编辑转写结果" className="min-h-56 flex-1 resize-y leading-7" value={result.text}
                onChange={(event) => { setCopyState(undefined); edit(event.currentTarget.value); }} />
            ) : (
              <div className="grid min-h-56 flex-1 place-items-center rounded-xl border border-line bg-editor p-6 text-center">
                <div>
                  <FileText aria-hidden className="mx-auto mb-3 size-8 text-empty" strokeWidth={1.35} />
                  <p className="text-sm text-muted">{status ? "转写完成后可在此编辑文字" : "转写后的文字会显示在这里"}</p>
                </div>
              </div>
            )}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button variant="outline" disabled={!canExport} onClick={() => void copy()}>
                {copyState === "copied" ? <Check aria-hidden /> : <Clipboard aria-hidden />} {copyState === "copied" ? "已复制" : "复制文字"}
              </Button>
              <Button variant="outline" disabled={!canExport} onClick={download}><Download aria-hidden /> 下载 TXT</Button>
            </div>
            {copyState === "failed" && <p role="alert" className="mt-3 text-right text-xs text-error">剪贴板不可用，请在编辑区选中文字后手动复制。</p>}
          </section>
        </div>
      </main>
    </>
  );
}
