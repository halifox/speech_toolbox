import { useEffect, useRef } from "react";
import { Field, FieldDescription, FieldError, FieldTitle } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export function FileField({ file, error, onChoose }: {
  file?: File;
  error: string;
  onChoose: (files: FileList | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const control = input.current;
    if (control && file && !control.files?.length) {
      // The form remounts when returning from the progress dialog.
      const transfer = new DataTransfer();
      transfer.items.add(file);
      control.files = transfer.files;
    }
  }, [file]);

  return (
    <Field data-invalid={Boolean(error) || undefined}>
      <FieldTitle id="transcription-file-label">音视频文件</FieldTitle>
      <Input
        ref={input}
        id="transcription-file"
        name="file"
        type="file"
        accept=".mp3,.mp4"
        required
        aria-labelledby="transcription-file-label"
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? "file-requirements file-error" : "file-requirements"}
        onInvalid={(event) => {
          if (event.currentTarget.validity.valueMissing && !error) onChoose(null);
        }}
        onChange={(event) => onChoose(event.currentTarget.files)}
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes("Files")) event.preventDefault();
        }}
        onDrop={(event) => {
          event.preventDefault();
          const files = event.dataTransfer.files;
          if (files.length === 1) event.currentTarget.files = files;
          else event.currentTarget.value = "";
          onChoose(files);
        }}
      />
      <FieldDescription id="file-requirements">可直接拖入文件 · MP3 或 MP4 · 最大 100 MB · 最长 20 分钟</FieldDescription>
      {error && <FieldError id="file-error">{error}</FieldError>}
    </Field>
  );
}
