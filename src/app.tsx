import { useEffect, useRef, useState } from "react";
import { CheckIcon, CircleAlertIcon, ClipboardIcon, DownloadIcon, PlayIcon, PlusIcon, XIcon } from "lucide-react";
import { DashboardShell, type Workspace } from "@/components/dashboard-shell";
import { VoiceClone } from "@/components/voice-clone";
import { FileField } from "@/components/file-field";
import { LiveCaptions } from "@/components/live-captions";
import { useLiveCaptions } from "@/lib/use-live-captions";
import { HistoryTable } from "@/components/history-table";
import { backendName, TranscriptionStatus } from "@/components/transcription-status";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldTitle } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { languages, whisperModels } from "@/lib/protocol";
import { useTranscription } from "@/lib/use-transcription";

type View = "form" | "progress" | "result";

const runtimeModes = [
  { value: "webgpu", label: backendName.webgpu },
  { value: "wasm", label: backendName.wasm },
] as const;

export function App() {
  const job = useTranscription();
  const live = useLiveCaptions(job.saveTranscript);
  const [workspace, setWorkspace] = useState<Workspace>("files");
  const [showLive, setShowLive] = useState(false);
  const microphone = workspace === "microphone";
  const opener = useRef<HTMLButtonElement>(null);
  const progressTitle = useRef<HTMLHeadingElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const [step, setStep] = useState<View | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [copyState, setCopyState] = useState<"copied" | "failed">();
  const view = step === "progress" && job.result ? "result" : step;
  const running = view === "progress" && !job.error;
  const canExport = Boolean(job.result?.text.trim());

  useEffect(() => {
    if (view === "progress") progressTitle.current?.focus();
    if (view === "result") editor.current?.focus();
  }, [view]);

  async function copy() {
    if (!job.result) return;
    try {
      await navigator.clipboard.writeText(job.result.text);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  }

  function download() {
    if (!job.result) return;
    const url = URL.createObjectURL(new Blob([job.result.text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = job.result.fileName.replace(/\.(mp3|mp4)$/i, "") + ".txt";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  async function navigate(next: typeof workspace) {
    if (showLive) await live.stop();
    setShowLive(false);
    setWorkspace(next);
  }

  return (
    <DashboardShell workspace={workspace} onNavigate={(next) => void navigate(next)}>
      {workspace === "voice" ? <VoiceClone /> : showLive ? <LiveCaptions session={live} onExit={() => void navigate("microphone")} /> : <section id="workspace" aria-labelledby="history-title" tabIndex={-1} className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 id="history-title" className="text-xl font-semibold">{microphone ? "麦克风实时字幕" : "历史记录"}</h2>
            <p className="text-sm text-muted-foreground">{microphone ? "字幕自动保存到当前浏览器。" : "转写完成后自动保存到当前浏览器。"}</p>
          </div>
          <Button id="new-transcription" type="button" onClick={(event) => {
            if (microphone) {
              live.reset();
              setShowLive(true);
              return;
            }
            opener.current = event.currentTarget;
            job.reset();
            setCopyState(undefined);
            setStep("form");
            setDialogOpen(true);
          }}>
            <PlusIcon data-icon="inline-start" aria-hidden /> {microphone ? "新建" : "新建转写"}
          </Button>
        </div>
        {microphone && live.error && <Alert role="status"><AlertDescription>{live.error}</AlertDescription></Alert>}
        {job.historyError && (
          <Alert variant="destructive">
            <CircleAlertIcon aria-hidden />
            <AlertDescription>{job.historyError}</AlertDescription>
          </Alert>
        )}
        <Card>
          <CardContent>
            <HistoryTable microphone={microphone} records={job.history.filter(({ source }) => microphone === (source === "microphone"))} onDelete={job.deleteTranscript} onOpen={(record, trigger) => {
              opener.current = trigger;
              job.openTranscript(record);
              setCopyState(undefined);
              setStep("result");
              setDialogOpen(true);
            }} />
          </CardContent>
        </Card>
      </section>}

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (!open && !running) setDialogOpen(false);
        }}
        onOpenChangeComplete={(open) => {
          if (!open) setStep(null);
        }}
      >
        <DialogContent key={view} showCloseButton={false} finalFocus={opener} className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
          {view === "form" && (
            <>
              <DialogHeader>
                <DialogTitle>新建转写</DialogTitle>
                <DialogDescription>首次使用需加载模型，音视频在设备上处理。</DialogDescription>
              </DialogHeader>
              <form className="flex flex-col gap-4" onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                const file = data.get("file");
                const language = languages.find((option) => option.value === data.get("language"));
                const backend = runtimeModes.find((option) => option.value === data.get("backend"));
                const model = whisperModels.find((option) => option.value === data.get("model"));
                if (job.fileError || !(file instanceof File) || !file.size || !language || !backend || !model) return;
                setStep("progress");
                void job.start(file, { language: language.value, backend: backend.value, model: model.value, diarize: data.has("diarize") });
              }}>
                <FieldGroup className="gap-4">
                  <FileField file={job.file} error={job.fileError} onChoose={job.choose} />
                  <Field>
                    <FieldTitle id="transcription-language-label">转写语言</FieldTitle>
                    <Select name="language" required value={job.language} items={languages} onValueChange={(value) => {
                      if (value) job.setLanguage(value);
                    }}>
                      <SelectTrigger aria-labelledby="transcription-language-label" className="w-full"><SelectValue /></SelectTrigger>
                      <SelectContent alignItemWithTrigger={false}>
                        <SelectGroup>
                          {languages.map(({ value, label }) => (
                            <SelectItem key={value} value={value}>{label}</SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field>
                    <FieldTitle id="transcription-backend-label">运行模式</FieldTitle>
                    <Select name="backend" required value={job.backend} items={runtimeModes} onValueChange={(value) => {
                      if (value) job.setBackend(value);
                    }}>
                      <SelectTrigger aria-labelledby="transcription-backend-label" className="w-full"><SelectValue /></SelectTrigger>
                      <SelectContent alignItemWithTrigger={false}>
                        <SelectGroup>
                          {runtimeModes.map(({ value, label }) => (
                            <SelectItem key={value} value={value}>{label}</SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field>
                    <FieldTitle id="transcription-model-label">转写模型</FieldTitle>
                    <Select name="model" required value={job.model} items={whisperModels} onValueChange={(value) => {
                      if (value) job.setModel(value);
                    }}>
                      <SelectTrigger aria-labelledby="transcription-model-label" className="w-full"><SelectValue /></SelectTrigger>
                      <SelectContent alignItemWithTrigger={false}>
                        <SelectGroup>
                          {whisperModels.map(({ value, label }) => (
                            <SelectItem key={value} value={value}>{label}</SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    <FieldDescription>Small 优先考虑准确率，Tiny 更省内存。</FieldDescription>
                  </Field>
                  <Field orientation="horizontal">
                    <Checkbox id="diarize" name="diarize" checked={job.diarize} onCheckedChange={job.setDiarize} />
                    <FieldLabel htmlFor="diarize">区分说话人</FieldLabel>
                  </Field>
                </FieldGroup>
                {job.notice && <Alert role="status"><AlertDescription>{job.notice}</AlertDescription></Alert>}
                <DialogFooter>
                  <DialogClose render={<Button type="button" variant="outline" />}>关闭</DialogClose>
                  <Button type="submit" disabled={Boolean(job.fileError)}>
                    <PlayIcon data-icon="inline-start" aria-hidden /> 开始转写
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}

          {view === "progress" && (
            <>
              <DialogHeader>
                <DialogTitle ref={progressTitle} tabIndex={-1}>转写进度</DialogTitle>
                <DialogDescription className="wrap-anywhere">{job.file?.name}</DialogDescription>
              </DialogHeader>
              {job.error ? (
                <Alert variant="destructive"><CircleAlertIcon aria-hidden /><AlertDescription>{job.error}</AlertDescription></Alert>
              ) : job.status ? (
                <TranscriptionStatus status={job.status} />
              ) : (
                <Alert role="status"><Spinner aria-hidden /><AlertDescription>正在准备转写</AlertDescription></Alert>
              )}
              <DialogFooter>
                {job.error ? (
                  <>
                    <DialogClose render={<Button type="button" variant="outline" />}>关闭</DialogClose>
                    <Button type="button" onClick={() => setStep("form")}>返回表单</Button>
                  </>
                ) : (
                  <Button type="button" variant="outline" onClick={() => {
                    job.cancel();
                    setStep("form");
                  }}>
                    <XIcon data-icon="inline-start" aria-hidden /> 取消转写
                  </Button>
                )}
              </DialogFooter>
            </>
          )}

          {view === "result" && job.result && (
            <>
              <DialogHeader>
                <DialogTitle>转写结果</DialogTitle>
                <DialogDescription className="wrap-anywhere">{job.result.fileName} · {whisperModels.find(({ value }) => value === (job.result?.model ?? "tiny"))?.label} · {backendName[job.result.backend]}</DialogDescription>
              </DialogHeader>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="transcript" className="sr-only">编辑转写结果</FieldLabel>
                  <Textarea id="transcript" ref={editor} className="min-h-48 max-h-[48dvh] resize-y"
                    value={job.result.text} onChange={(event) => {
                      setCopyState(undefined);
                      job.edit(event.currentTarget.value);
                    }} />
                </Field>
              </FieldGroup>
              {job.historyError && <Alert variant="destructive"><CircleAlertIcon aria-hidden /><AlertDescription>{job.historyError}</AlertDescription></Alert>}
              {copyState === "failed" && (
                <Alert variant="destructive">
                  <CircleAlertIcon aria-hidden />
                  <AlertDescription>剪贴板不可用，请在编辑区选中文字后手动复制。</AlertDescription>
                </Alert>
              )}
              <DialogFooter className="sm:flex-wrap">
                <DialogClose render={<Button type="button" variant="ghost" />}>关闭</DialogClose>
                <Button type="button" variant="outline" disabled={!canExport} onClick={() => void copy()}>
                  {copyState === "copied" ? <CheckIcon data-icon="inline-start" aria-hidden /> : <ClipboardIcon data-icon="inline-start" aria-hidden />}
                  {copyState === "copied" ? "已复制" : "复制文字"}
                </Button>
                <Button type="button" disabled={!canExport} onClick={download}>
                  <DownloadIcon data-icon="inline-start" aria-hidden /> 下载 TXT
                </Button>
                <span role="status" className="sr-only">{copyState === "copied" && "已复制文字。"}</span>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </DashboardShell>
  );
}
