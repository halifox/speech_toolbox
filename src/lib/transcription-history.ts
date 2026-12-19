import { useState } from "react";
import type { Backend, WhisperModel } from "./protocol";

const keyPrefix = "transcribe:history:v1:";

export type Transcript = {
  id: string;
  fileName: string;
  text: string;
  backend: Backend;
  model?: WhisperModel;
  source?: "microphone";
  createdAt: number;
};

function isTranscript(value: unknown): value is Transcript {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Partial<Transcript>;
  return typeof record.id === "string" &&
    typeof record.fileName === "string" &&
    typeof record.text === "string" &&
    (record.backend === "wasm" || record.backend === "webgpu") &&
    (record.model === undefined || record.model === "tiny" || record.model === "small") &&
    (record.source === undefined || record.source === "microphone") &&
    typeof record.createdAt === "number" &&
    Number.isFinite(new Date(record.createdAt).getTime());
}

function readHistory() {
  const records: Transcript[] = [];
  try {
    const storage = window.localStorage;
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (!key?.startsWith(keyPrefix)) continue;
      try {
        const value: unknown = JSON.parse(storage.getItem(key) ?? "null");
        if (isTranscript(value) && key === keyPrefix + value.id) records.push(value);
      } catch {
        // An invalid entry should not prevent opening other transcripts.
      }
    }
    records.sort((a, b) => b.createdAt - a.createdAt);
    return { records, error: "" };
  } catch {
    return { records, error: "无法读取本地历史记录。请检查浏览器的存储设置。" };
  }
}

export function useTranscriptionHistory() {
  const [history, setHistory] = useState(readHistory);

  function save(record: Transcript) {
    let error = "";
    try {
      // Each recording has its own key so independent saves cannot overwrite each other.
      window.localStorage.setItem(keyPrefix + record.id, JSON.stringify(record));
    } catch {
      error = "无法保存到本地历史。可复制文字或下载 TXT 保留当前结果。";
    }

    setHistory((previous) => ({
      error,
      records: previous.records.some(({ id }) => id === record.id)
        ? previous.records.map((entry) => entry.id === record.id ? record : entry)
        : [record, ...previous.records],
    }));
  }

  function remove(id: string) {
    try {
      window.localStorage.removeItem(keyPrefix + id);
    } catch {
      return false;
    }
    setHistory((previous) => ({
      ...previous,
      records: previous.records.filter((record) => record.id !== id),
    }));
    return true;
  }

  return { history: history.records, historyError: history.error, save, remove };
}
