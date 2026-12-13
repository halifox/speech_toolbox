import { useRef, useState } from "react";
import {
  CheckIcon, CircleAlertIcon, ClipboardIcon, DownloadIcon,
  FileTextIcon, PlayIcon, XIcon,
} from "lucide-react";
import { DashboardShell } from "@/components/dashboard-shell";
import { FileField } from "@/components/file-field";
import { HistoryCard } from "@/components/history-card";
import { backendName, TranscriptionStatus } from "@/components/transcription-status";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldGroup, FieldLabel, FieldTitle } from "@/components/ui/field";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { languages } from "@/lib/protocol";
import { useTranscription } from "@/lib/use-transcription";

export function App() {
  const job = useTranscription();
  const editor = useRef<HTMLTextAreaElement>(null);
  const [copyState, setCopyState] = useState<"copied" | "failed">();
  const busy = Boolean(job.status);
  const canExport = Boolean(job.result?.text.trim());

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

  return (
    <DashboardShell>
      <section id="workspace" aria-labelledby="workspace-title" tabIndex={-1}>
        <Card>
          <CardHeader>
            <CardTitle><h2 id="workspace-title">转写工作台</h2></CardTitle>
            <CardDescription>首次使用需下载模型，音视频在设备上处理。</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <form className="flex flex-col gap-4" onSubmit={(event) => {
              event.preventDefault();
              setCopyState(undefined);
              void job.start();
            }}>
              <FieldGroup className="gap-4">
                <FileField
                  file={job.file}
                  error={job.fileError}
                  disabled={busy}
                  onChoose={(files) => {
                    setCopyState(undefined);
                    job.choose(files);
                  }}
                />
                <Field className="w-full sm:w-auto" data-disabled={busy || undefined}>
                  <FieldTitle id="language-label">转写语言</FieldTitle>
                  <ToggleGroup
                    variant="outline"
                    value={[job.language]}
                    onValueChange={([value]) => {
                      const language = languages.find((option) => option.value === value);
                      if (language) job.setLanguage(language.value);
                    }}
                    aria-labelledby="language-label"
                    disabled={busy}
                    className="w-full sm:w-auto"
                  >
                    {languages.map(({ value, label }) => (
                      <ToggleGroupItem key={value} value={value} className="flex-1">{label}</ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </Field>
              </FieldGroup>
              <div className="flex flex-wrap items-center gap-3">
                {busy ? (
                  <Button key="cancel" type="button" variant="outline" onClick={job.cancel}>
                    <XIcon data-icon="inline-start" aria-hidden /> 取消转写
                  </Button>
                ) : (
                  <Button key="start" type="submit" disabled={!job.file}>
                    <PlayIcon data-icon="inline-start" aria-hidden />
                    {job.error ? "重试转写" : job.file && job.result ? "重新转写" : "开始转写"}
                  </Button>
                )}
                {job.result && <Badge variant="secondary" role="status">{backendName[job.result.backend]} · 已完成</Badge>}
              </div>
            </form>
            {job.status && <TranscriptionStatus status={job.status} />}
            {job.error && <Alert variant="destructive"><CircleAlertIcon aria-hidden /><AlertDescription>{job.error}</AlertDescription></Alert>}
            {job.notice && <Alert role="status"><AlertDescription>{job.notice}</AlertDescription></Alert>}
            <Separator />
            <h3 className="text-sm font-medium">转写结果</h3>
            {job.result && <p className="break-all text-sm text-muted-foreground">{job.result.fileName}</p>}
            {job.result ? (
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="transcript" className="sr-only">编辑转写结果</FieldLabel>
                  <Textarea
                    id="transcript"
                    ref={editor}
                    className="min-h-60 max-h-[60vh] resize-y"
                    value={job.result.text}
                    onChange={(event) => {
                      setCopyState(undefined);
                      job.edit(event.currentTarget.value);
                    }}
                  />
                </Field>
              </FieldGroup>
            ) : (
              <Empty className="min-h-36">
                <EmptyHeader>
                  <EmptyMedia variant="icon"><FileTextIcon aria-hidden /></EmptyMedia>
                  <EmptyTitle>{busy ? "等待转写完成" : "还没有转写结果"}</EmptyTitle>
                </EmptyHeader>
              </Empty>
            )}
            {copyState === "failed" && (
              <Alert variant="destructive">
                <CircleAlertIcon aria-hidden />
                <AlertDescription>剪贴板不可用，请在编辑区选中文字后手动复制。</AlertDescription>
              </Alert>
            )}
          </CardContent>
          <CardFooter className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={!canExport} onClick={() => void copy()}>
              {copyState === "copied" ? <CheckIcon data-icon="inline-start" aria-hidden /> : <ClipboardIcon data-icon="inline-start" aria-hidden />}
              {copyState === "copied" ? "已复制" : "复制文字"}
            </Button>
            <Button type="button" variant="secondary" disabled={!canExport} onClick={download}>
              <DownloadIcon data-icon="inline-start" aria-hidden /> 下载 TXT
            </Button>
            <span role="status" className="sr-only">{copyState === "copied" && "已复制文字。"}</span>
          </CardFooter>
        </Card>
      </section>
      <HistoryCard
        records={job.history}
        error={job.historyError}
        disabled={busy}
        onOpen={(transcript) => {
          setCopyState(undefined);
          job.openTranscript(transcript);
          requestAnimationFrame(() => editor.current?.focus());
        }}
      />
    </DashboardShell>
  );
}
