import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Progress, ProgressLabel, ProgressValue } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import type { Backend, Status } from "@/lib/protocol";

export const backendName: Record<Backend, string> = { webgpu: "WebGPU", wasm: "WASM" };

export function TranscriptionStatus({ status }: { status: Status }) {
  let title: string;
  let description: string | undefined;
  let progress: number | undefined;

  switch (status.stage) {
    case "reading":
      title = "正在读取文件";
      break;
    case "decoding":
      title = "正在解码音频";
      break;
    case "starting":
      title = "正在启动转写组件";
      break;
    case "detecting-speech":
      title = "正在检测人声";
      break;
    case "diarizing":
      title = "正在区分说话人";
      break;
    case "loading":
      title = `正在下载或加载模型 · ${backendName[status.backend]}`;
      description = status.file;
      progress = status.percent;
      break;
    case "transcribing":
      title = `正在转写 · ${backendName[status.backend]}`;
      description = `已完成 ${status.done} / ${status.total} 段`;
      progress = status.done / status.total * 100;
      break;
  }

  const percent = progress === undefined ? undefined : Math.round(Math.max(0, Math.min(100, progress)));

  return (
    <Alert role="status">
      <Spinner aria-hidden />
      <AlertTitle>{title}</AlertTitle>
      {(description || percent !== undefined) && (
        <AlertDescription className="flex flex-col gap-2">
          {percent === undefined ? (
            <span className="break-all">{description}</span>
          ) : (
            <Progress className="w-full" value={percent}>
              <ProgressLabel className="min-w-0 break-all">{description ?? title}</ProgressLabel>
              <ProgressValue />
            </Progress>
          )}
        </AlertDescription>
      )}
    </Alert>
  );
}
