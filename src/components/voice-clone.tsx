import { useEffect, useRef, useState, type FormEvent } from "react";
import { CircleAlertIcon, DownloadIcon, PlayIcon, XIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Progress, ProgressLabel, ProgressValue } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { encodeVoiceWav, voiceSampleRate, voiceTextLimit, type VoiceReply, type VoiceRequest } from "@/lib/voice-clone";

type Status = { stage: "decoding" | "loading" | "encoding" | "generating"; percent?: number };

const stageLabel: Record<Status["stage"], string> = {
  decoding: "正在读取参考音频",
  loading: "正在加载声音模型",
  encoding: "正在提取参考声音",
  generating: "正在生成语音",
};

export function VoiceClone() {
  const worker = useRef<Worker>(null);
  const sequence = useRef(0);
  const outputUrl = useRef<string>(null);
  const [output, setOutput] = useState<string>();
  const [status, setStatus] = useState<Status>();
  const [fileError, setFileError] = useState("");
  const [textError, setTextError] = useState("");
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();

  useEffect(() => () => {
    sequence.current++;
    worker.current?.terminate();
    if (outputUrl.current) URL.revokeObjectURL(outputUrl.current);
  }, []);

  function cancel() {
    sequence.current++;
    worker.current?.terminate();
    worker.current = null;
    setStatus(undefined);
    setMessage({ text: "已取消生成。" });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status) return;
    const fields = new FormData(event.currentTarget);
    const file = fields.get("reference");
    const text = String(fields.get("text") ?? "").trim();
    const fileIssue = !(file instanceof File) || !file.size
      ? "请选择参考音频。"
      : file.size > 10 * 1024 * 1024 || !/\.(wav|mp3|m4a)$/i.test(file.name)
        ? "请选择不超过 10 MB 的 WAV、MP3 或 M4A 文件。" : "";
    const textIssue = !/[a-z]/i.test(text) || /\p{L}/u.test(text.replace(/[a-z]/gi, "")) || text.length > voiceTextLimit
      ? "请输入 1–160 个字符的英文文本。" : "";
    setFileError(fileIssue);
    setTextError(textIssue);
    setMessage(undefined);
    if (fileIssue || textIssue || !fields.has("permission") || !(file instanceof File)) return;

    const id = ++sequence.current;
    if (outputUrl.current) URL.revokeObjectURL(outputUrl.current);
    outputUrl.current = null;
    setOutput(undefined);
    setStatus({ stage: "decoding" });
    try {
      const bytes = await file.arrayBuffer();
      if (id !== sequence.current) return;
      const context = new OfflineAudioContext(1, 1, voiceSampleRate);
      const decoded = await context.decodeAudioData(bytes).catch(() => {
        throw new Error("无法解码参考音频，请换一份文件。");
      });
      if (id !== sequence.current) return;
      if (decoded.duration < 3 || decoded.duration > 15) throw new Error("请选择 3–15 秒的参考音频。");

      const audio = new Float32Array(decoded.length);
      for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
        const samples = decoded.getChannelData(channel);
        for (let i = 0; i < audio.length; i++) audio[i] += samples[i] / decoded.numberOfChannels;
      }
      if (!audio.some((sample) => Math.abs(sample) > 0.003)) throw new Error("参考音频音量过低，请选择清晰的人声。");

      const instance = worker.current ?? new Worker(new URL("../voice-clone.worker.ts", import.meta.url), { type: "module" });
      worker.current = instance;
      instance.onmessage = ({ data }: MessageEvent<VoiceReply>) => {
        if (id !== sequence.current) return;
        if ("stage" in data) {
          setStatus(data);
          return;
        }
        setStatus(undefined);
        if ("error" in data) {
          setMessage({ text: data.error, error: true });
        } else {
          const url = URL.createObjectURL(encodeVoiceWav(data.audio));
          outputUrl.current = url;
          setOutput(url);
        }
      };
      instance.onerror = () => {
        if (id !== sequence.current) return;
        instance.terminate();
        worker.current = null;
        setStatus(undefined);
        setMessage({ text: "声音克隆组件无法启动，请刷新页面后重试。", error: true });
      };
      instance.postMessage({ audio, text } satisfies VoiceRequest, [audio.buffer]);
    } catch (error) {
      if (id !== sequence.current) return;
      setStatus(undefined);
      setMessage({ text: error instanceof Error ? error.message : "无法处理参考音频。", error: true });
    }
  }

  const busy = Boolean(status);

  return (
    <section aria-labelledby="voice-clone-heading" className="flex min-w-0 flex-col gap-4">
      <form onSubmit={(event) => void submit(event)}>
        <Card>
          <CardHeader>
            <CardTitle><h2 id="voice-clone-heading">声音克隆</h2></CardTitle>
            <CardDescription>用参考录音的音色生成英文语音。首次使用需下载模型，推理在设备上运行。</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <FieldGroup>
              <Field data-disabled={busy || undefined} data-invalid={Boolean(fileError) || undefined}>
                <FieldLabel htmlFor="voice-reference">参考音频</FieldLabel>
                <Input id="voice-reference" name="reference" type="file" accept=".wav,.mp3,.m4a" required disabled={busy}
                  aria-invalid={Boolean(fileError) || undefined} aria-describedby={fileError ? "voice-reference-help voice-reference-error" : "voice-reference-help"}
                  onChange={() => setFileError("")} />
                <FieldDescription id="voice-reference-help">WAV、MP3 或 M4A，3–15 秒，最大 10 MB。请使用清晰的单人录音。</FieldDescription>
                {fileError && <FieldError id="voice-reference-error">{fileError}</FieldError>}
              </Field>
              <Field data-disabled={busy || undefined} data-invalid={Boolean(textError) || undefined}>
                <FieldLabel htmlFor="voice-text">合成文本</FieldLabel>
                <Textarea id="voice-text" name="text" required maxLength={voiceTextLimit} disabled={busy}
                  aria-invalid={Boolean(textError) || undefined} aria-describedby={textError ? "voice-text-help voice-text-error" : "voice-text-help"}
                  onChange={() => setTextError("")} />
                <FieldDescription id="voice-text-help">最多 {voiceTextLimit} 个英文字符。</FieldDescription>
                {textError && <FieldError id="voice-text-error">{textError}</FieldError>}
              </Field>
              <Field orientation="horizontal" data-disabled={busy || undefined}>
                <Checkbox id="voice-permission" name="permission" required disabled={busy} />
                <FieldLabel htmlFor="voice-permission">我确认有权使用这段录音进行声音克隆。</FieldLabel>
              </Field>
            </FieldGroup>
            {status && (
              <Alert role="status">
                <Spinner aria-hidden />
                <AlertDescription>
                  {status.percent === undefined ? stageLabel[status.stage] : (
                    <Progress className="w-full" value={Math.round(status.percent)}>
                      <ProgressLabel>正在下载声音模型文件</ProgressLabel><ProgressValue />
                    </Progress>
                  )}
                </AlertDescription>
              </Alert>
            )}
            {message && (
              <Alert variant={message.error ? "destructive" : "default"} role={message.error ? "alert" : "status"}>
                {message.error && <CircleAlertIcon aria-hidden />}
                <AlertDescription>{message.text}</AlertDescription>
              </Alert>
            )}
          </CardContent>
          <CardFooter className="flex justify-end gap-2">
            {busy && <Button type="button" variant="outline" onClick={cancel}><XIcon data-icon="inline-start" aria-hidden />取消</Button>}
            <Button type="submit" disabled={busy}>
              {busy ? <Spinner data-icon="inline-start" /> : <PlayIcon data-icon="inline-start" aria-hidden />}
              生成语音
            </Button>
          </CardFooter>
        </Card>
      </form>
      {output && (
        <Card>
          <CardHeader>
            <CardTitle>生成结果</CardTitle>
            <CardDescription>可以试听或下载 WAV。</CardDescription>
          </CardHeader>
          <CardContent><audio className="w-full" aria-label="合成语音" controls src={output} /></CardContent>
          <CardFooter className="justify-end">
            <a className={buttonVariants({ variant: "outline" })} href={output} download="cloned-voice.wav">
              <DownloadIcon data-icon="inline-start" aria-hidden />下载 WAV
            </a>
          </CardFooter>
        </Card>
      )}
    </section>
  );
}
