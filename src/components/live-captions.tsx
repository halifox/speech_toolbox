import { useEffect, useRef, useState } from "react";
import { ArrowLeftIcon, CircleAlertIcon, MicIcon } from "lucide-react";
import { backendName, TranscriptionStatus } from "@/components/transcription-status";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldTitle } from "@/components/ui/field";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { languages, type Backend, type Language } from "@/lib/protocol";
import type { useLiveCaptions } from "@/lib/use-live-captions";

const backends = [
  { value: "webgpu", label: backendName.webgpu },
  { value: "wasm", label: backendName.wasm },
] as const;

export function LiveCaptions({ session, onExit }: {
  session: ReturnType<typeof useLiveCaptions>;
  onExit: () => void;
}) {
  const [language, setLanguage] = useState<Language>("auto");
  const [backend, setBackend] = useState<Backend>("webgpu");
  const title = useRef<HTMLHeadingElement>(null);
  const output = useRef<HTMLDivElement>(null);
  const active = session.phase !== "idle";

  useEffect(() => { title.current?.focus(); }, []);
  useEffect(() => {
    if (output.current) output.current.scrollTop = output.current.scrollHeight;
  }, [session.text]);

  return (
    <section aria-labelledby="live-title" className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 ref={title} id="live-title" tabIndex={-1} className="text-xl font-semibold">麦克风实时字幕</h2>
        <Button type="button" variant="outline" onClick={onExit} disabled={session.phase === "stopping"}>
          <ArrowLeftIcon data-icon="inline-start" aria-hidden />
          {active ? "结束并保存" : "返回历史记录"}
        </Button>
      </div>
      <Card>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <Field>
              <FieldTitle id="live-language-label">识别语言</FieldTitle>
              <Select value={language} items={languages} disabled={active} onValueChange={(value) => {
                if (value) setLanguage(value);
              }}>
                <SelectTrigger aria-labelledby="live-language-label" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  <SelectGroup>
                    {languages.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldTitle id="live-backend-label">运行模式</FieldTitle>
              <Select value={backend} items={backends} disabled={active} onValueChange={(value) => {
                if (value) setBackend(value);
              }}>
                <SelectTrigger aria-labelledby="live-backend-label" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  <SelectGroup>
                    {backends.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            <Button type="button" disabled={active} onClick={() => void session.start(language, backend)}>
              <MicIcon data-icon="inline-start" aria-hidden /> 开始录音
            </Button>
          </div>
          <p role="status" className="text-sm text-muted-foreground">
            {session.phase === "starting" ? "正在连接麦克风，请允许浏览器使用麦克风。"
              : session.phase === "recording" ? "麦克风已开启，字幕将逐段显示。"
              : session.phase === "stopping" ? "麦克风正在关闭，正在完成剩余字幕。"
              : "音频在当前设备处理，历史记录只保存文字。"}
          </p>
          {session.error && <Alert variant="destructive"><CircleAlertIcon aria-hidden /><AlertDescription>{session.error}</AlertDescription></Alert>}
          {session.status?.stage === "loading" && <TranscriptionStatus status={session.status} />}
          <div ref={output} role="log" aria-label="实时字幕" tabIndex={0}
            className="max-h-[50dvh] min-h-52 overflow-y-auto rounded-md border p-4 text-base leading-relaxed sm:text-lg">
            {session.text ? session.text.split("\n").map((line, index) => (
              <p key={index} className="mb-2 wrap-anywhere last:mb-0">{line}</p>
            )) : <p className="text-muted-foreground">字幕会显示在这里。</p>}
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
