import { useEffect, useRef, useState } from "react";
import { decodeAudio, validateFile } from "./audio";
import type { Backend, Job, Language, Status, WhisperModel, WorkerReply } from "./protocol";
import { type Transcript, useTranscriptionHistory } from "./transcription-history";

export function useTranscription() {
  const [file, setFile] = useState<File>();
  const [language, setLanguage] = useState<Language>("auto");
  const [backend, setBackend] = useState<Backend>("webgpu");
  const [model, setModel] = useState<WhisperModel>("small");
  const [diarize, setDiarize] = useState(false);
  const [status, setStatus] = useState<Status>();
  const [fileError, setFileError] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [result, setResult] = useState<Transcript>();
  const { history, historyError, save, remove } = useTranscriptionHistory();
  const worker = useRef<Worker | null>(null);
  const current = useRef<{ id: number; controller: AbortController; worker?: Worker } | null>(null);
  const sequence = useRef(0);

  useEffect(() => () => {
    current.current?.controller.abort();
    current.current = null;
    worker.current?.terminate();
    worker.current = null;
  }, []);

  function cancel() {
    const job = current.current;
    job?.controller.abort();
    current.current = null;
    // An idle worker may have a reusable model and does not need terminating.
    if (job?.worker) {
      job.worker.terminate();
      worker.current = null;
    }
    setStatus(undefined);
    setNotice("已取消转写。");
  }

  function choose(files: FileList | null) {
    if (current.current) return;
    setNotice("");
    if (files?.length !== 1) {
      setFile(undefined);
      setFileError(files?.length ? "每次请选择一个文件。" : "请选择音视频文件。");
      return;
    }
    const candidate = files[0];
    setFileError(validateFile(candidate) ?? "");
    setFile(candidate);
    setResult(undefined);
    setError("");
  }

  async function start(file: File, options: Pick<Job, "language" | "backend" | "model" | "diarize">) {
    if (current.current) return;
    setFile(file);
    const id = ++sequence.current;
    const controller = new AbortController();
    current.current = { id, controller };
    setFileError("");
    setError("");
    setNotice("");
    setResult(undefined);

    function finish(issue?: string) {
      if (current.current?.id !== id) return false;
      current.current = null;
      setStatus(undefined);
      if (issue) setError(issue);
      return true;
    }

    try {
      const audio = await decodeAudio(file, controller.signal, setStatus);
      if (current.current?.id !== id) return;
      const instance = worker.current ?? new Worker(new URL("../transcribe.worker.ts", import.meta.url), { type: "module" });
      worker.current = instance;
      current.current.worker = instance;
      instance.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
        if (data.id !== id || current.current?.id !== id) return;
        if ("status" in data) setStatus(data.status);
        else if ("error" in data) finish(data.error);
        else if (finish()) {
          const transcript = {
            id: crypto.randomUUID(),
            fileName: file.name,
            text: data.text,
            backend: data.backend,
            model: options.model,
            createdAt: Date.now(),
          };
          setResult(transcript);
          save(transcript);
        }
      };
      instance.onerror = () => {
        if (!finish("转写组件无法运行。请刷新页面或使用最新版 Chrome 后重试。")) return;
        instance.terminate();
        worker.current = null;
      };
      setStatus({ stage: "starting" });
      instance.postMessage({ id, audio, ...options } satisfies Job, [audio.buffer]);
    } catch (cause) {
      finish(cause instanceof Error ? cause.message : "无法处理该文件，请重试。");
    }
  }

  function reset() {
    if (current.current) return;
    setFile(undefined);
    setLanguage("auto");
    setBackend("webgpu");
    setModel("small");
    setDiarize(false);
    setFileError("");
    setError("");
    setNotice("");
    setResult(undefined);
  }

  function openTranscript(transcript: Transcript) {
    if (current.current) return;
    setFile(undefined);
    setFileError("");
    setError("");
    setNotice("");
    setResult(transcript);
  }

  function deleteTranscript(id: string) {
    if (!remove(id)) return false;
    setResult((previous) => previous?.id === id ? undefined : previous);
    return true;
  }

  function edit(text: string) {
    if (!result) return;
    const transcript = { ...result, text };
    setResult(transcript);
    save(transcript);
  }

  return { file, language, setLanguage, backend, setBackend, model, setModel, diarize, setDiarize, status, fileError, error, notice, result, history, historyError, saveTranscript: save, choose, start, cancel, edit, openTranscript, deleteTranscript, reset };
}
