import { useState } from "react";
import {
  AudioLinesIcon, CheckIcon, CircleAlertIcon, ClipboardIcon, DownloadIcon,
  FileTextIcon, PlayIcon, ShieldCheckIcon, XIcon,
} from "lucide-react";
import { FileField } from "@/components/file-field";
import { backendName, TranscriptionStatus } from "@/components/transcription-status";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldGroup, FieldLabel, FieldTitle } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { languages } from "@/lib/protocol";
import { useTranscription } from "@/lib/use-transcription";

export function App() {
  const job = useTranscription();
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
    if (!job.result || !job.file) return;
    const url = URL.createObjectURL(new Blob([job.result.text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = job.file.name.replace(/\.(mp3|mp4)$/i, "") + ".txt";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-8 sm:gap-8 sm:px-8 sm:py-12">
      <header className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <AudioLinesIcon aria-hidden className="size-7 text-primary" />
          <Badge variant="secondary"><ShieldCheckIcon data-icon="inline-start" aria-hidden /> 设备本地处理</Badge>
        </div>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">音视频转文字</h1>
        <p className="text-sm text-muted-foreground sm:text-base">首次使用需下载模型，音视频在设备上处理。</p>
      </header>

      <section aria-labelledby="source-title">
        <form onSubmit={(event) => {
          event.preventDefault();
          setCopyState(undefined);
          void job.start();
        }}>
          <Card>
            <CardHeader>
              <CardTitle><h2 id="source-title">转写设置</h2></CardTitle>
              <CardDescription>每次处理一个文件。</CardDescription>
            </CardHeader>
            <CardContent>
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
                {job.status && <TranscriptionStatus status={job.status} />}
                {job.error && <Alert variant="destructive"><CircleAlertIcon aria-hidden /><AlertDescription>{job.error}</AlertDescription></Alert>}
                {job.notice && <Alert role="status"><AlertDescription>{job.notice}</AlertDescription></Alert>}
              </FieldGroup>
            </CardContent>
            <CardFooter className="flex flex-col items-stretch justify-between gap-4 sm:flex-row sm:items-end">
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
              {busy ? (
                <Button key="cancel" type="button" variant="outline" onClick={job.cancel}>
                  <XIcon data-icon="inline-start" aria-hidden /> 取消转写
                </Button>
              ) : (
                <Button key="start" type="submit" disabled={!job.file}>
                  <PlayIcon data-icon="inline-start" aria-hidden />
                  {job.error ? "重试转写" : job.result ? "重新转写" : "开始转写"}
                </Button>
              )}
            </CardFooter>
          </Card>
        </form>
      </section>

      <section aria-labelledby="result-title">
        <Card>
          <CardHeader>
            <CardTitle><h2 id="result-title">转写结果</h2></CardTitle>
            <CardDescription>编辑文字后，可复制或下载 UTF-8 TXT。</CardDescription>
            {job.result && (
              <CardAction>
                <Badge variant="secondary" role="status">{backendName[job.result.backend]} · 已完成</Badge>
              </CardAction>
            )}
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {job.result ? (
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="transcript" className="sr-only">编辑转写结果</FieldLabel>
                  <Textarea
                    id="transcript"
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
    </main>
  );
}
