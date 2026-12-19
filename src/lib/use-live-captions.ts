import { useEffect, useRef, useState } from "react";
import recorderUrl from "../microphone.worklet.js?url&no-inline";
import { MAX_SECONDS, SAMPLE_RATE, type Backend, type Job, type Language, type Status, type WorkerReply } from "./protocol";
import type { Transcript } from "./transcription-history";

type Session = {
  record: Transcript;
  worker?: Worker;
  context?: AudioContext;
  stream?: MediaStream;
  recorder?: AudioWorkletNode;
  stopTimer?: ReturnType<typeof setTimeout>;
  queue: Float32Array[];
  sequence: number;
  pending?: number;
  captured: boolean;
  settled: Promise<void>;
  resolve: () => void;
};

function releaseMicrophone(session: Session) {
  clearTimeout(session.stopTimer);
  session.stream?.getTracks().forEach((track) => track.stop());
  session.recorder?.port.close();
  session.recorder?.disconnect();
  if (session.context && session.context.state !== "closed") {
    void session.context.close().catch(() => {});
  }
}

export function useLiveCaptions(save: (record: Transcript) => void) {
  const current = useRef<Session | null>(null);
  const [phase, setPhase] = useState<"idle" | "starting" | "recording" | "stopping">("idle");
  const [status, setStatus] = useState<Status>();
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    function cleanup() {
      const session = current.current;
      if (!session) return;
      current.current = null;
      releaseMicrophone(session);
      session.worker?.terminate();
      session.resolve();
    }
    function onPageHide(event: PageTransitionEvent) {
      if (!current.current) return;
      cleanup();
      if (event.persisted) {
        setPhase("idle");
        setStatus(undefined);
      }
    }
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      cleanup();
    };
  }, []);

  function finish(session: Session, issue = "") {
    if (current.current !== session) return;
    current.current = null;
    releaseMicrophone(session);
    session.worker?.terminate();
    setPhase("idle");
    setStatus(undefined);
    setError(issue);
    session.resolve();
  }

  async function start(language: Language, backend: Backend) {
    if (current.current) return;
    setError("");
    setText("");
    if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) {
      setError("当前浏览器无法访问麦克风。请使用支持 AudioWorklet 的浏览器，并通过 HTTPS 或 localhost 打开。");
      return;
    }

    let resolve = () => {};
    const settled = new Promise<void>((done) => { resolve = done; });
    const createdAt = Date.now();
    const session: Session = {
      record: {
        id: crypto.randomUUID(),
        fileName: "麦克风字幕",
        source: "microphone",
        model: "tiny",
        text: "",
        backend,
        createdAt,
      },
      queue: [],
      sequence: 0,
      captured: false,
      settled,
      resolve,
    };
    current.current = session;
    setPhase("starting");

    function submitNext() {
      if (session.pending !== undefined) return;
      const audio = session.queue.shift();
      if (!audio) {
        if (session.captured) {
          finish(session, session.record.text ? "" : "本次没有识别到可保存的字幕。");
        }
        return;
      }
      const id = ++session.sequence;
      session.pending = id;
      session.worker?.postMessage({
        id, audio, language, backend, model: "tiny", diarize: false, live: true,
      } satisfies Job, [audio.buffer]);
    }

    try {
      const context = new AudioContext();
      session.context = context;
      const resume = context.resume();
      // Resume from the button gesture while the microphone permission prompt opens.
      void resume.catch(() => {});
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 }, video: false });
      if (current.current !== session) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      session.stream = stream;
      await Promise.all([resume, context.audioWorklet.addModule(recorderUrl)]);
      if (current.current !== session) return;

      const worker = new Worker(new URL("../transcribe.worker.ts", import.meta.url), { type: "module" });
      session.worker = worker;
      worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
        if (current.current !== session || data.id !== session.pending) return;
        if ("status" in data) {
          setStatus(data.status);
          return;
        }
        if ("error" in data) {
          finish(session, data.error.replace("返回表单", "返回字幕设置"));
          return;
        }
        if (data.text) {
          const transcript = session.record.text ? session.record.text + "\n" + data.text : data.text;
          session.record = { ...session.record, text: transcript };
          setText(transcript);
          // Keep recognized text recoverable even if the tab is closed mid-session.
          save(session.record);
        }
        session.pending = undefined;
        setStatus(undefined);
        submitNext();
      };
      worker.onerror = () => finish(session, "字幕组件无法运行，请重试。");

      const recorder = new AudioWorkletNode(context, "caption-recorder", {
        channelCount: 1,
        channelCountMode: "explicit",
        processorOptions: { targetRate: SAMPLE_RATE, maxSeconds: MAX_SECONDS },
      });
      session.recorder = recorder;
      recorder.port.onmessage = ({ data }: MessageEvent<{ audio: Float32Array } | { done: true }>) => {
        if (current.current !== session) return;
        if ("audio" in data) {
          session.queue.push(data.audio);
        } else {
          session.captured = true;
          releaseMicrophone(session);
          setPhase("stopping");
        }
        submitNext();
      };
      recorder.onprocessorerror = () => finish(session, "麦克风音频处理已中断，请重试。");
      stream.getTracks().forEach((track) => {
        track.onended = () => { void stop(); };
      });
      context.createMediaStreamSource(stream).connect(recorder);
      // The worklet emits only silence to its output, so the microphone is never monitored.
      recorder.connect(context.destination);
      setPhase("recording");
    } catch (cause) {
      finish(session, cause instanceof DOMException && cause.name === "NotAllowedError"
        ? "麦克风权限未开启。请在浏览器站点设置中允许使用麦克风后重试。"
        : "无法启动麦克风。请确认设备已连接且浏览器可以使用。");
    }
  }

  function stop() {
    const session = current.current;
    if (!session) return Promise.resolve();
    if (!session.recorder) {
      finish(session);
    } else if (!session.captured && session.stopTimer === undefined) {
      setPhase("stopping");
      session.recorder.port.postMessage("stop");
      session.stopTimer = setTimeout(() => finish(session, "麦克风已停止，已识别的字幕已保留。"), 3000);
    }
    return session.settled;
  }

  function reset() {
    setText("");
    setError("");
  }

  return { phase, status, text, error, start, stop, reset };
}
