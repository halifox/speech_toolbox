import { useRef, useState, type DragEvent } from "react";
import { ArrowUpFromLineIcon, FileAudioIcon, FileVideoIcon, RefreshCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription, FieldError } from "@/components/ui/field";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";

function formatSize(bytes: number) {
  return bytes < 1024 ** 2
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

export function FileField({ file, disabled, error, onChoose }: {
  file?: File;
  disabled: boolean;
  error: string;
  onChoose: (files: FileList | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const FileIcon = file && /\.mp4$/i.test(file.name) ? FileVideoIcon : FileAudioIcon;
  const description = error ? "file-requirements file-error" : "file-requirements";

  function drop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    if (!disabled) onChoose(event.dataTransfer.files);
  }

  return (
    <Field data-invalid={Boolean(error) || undefined} data-disabled={disabled || undefined}>
      <input
        ref={input}
        type="file"
        accept=".mp3,.mp4"
        hidden
        disabled={disabled}
        aria-invalid={Boolean(error) || undefined}
        onChange={(event) => {
          onChoose(event.currentTarget.files);
          event.currentTarget.value = "";
        }}
      />
      <div
        onDragEnter={(event) => {
          event.preventDefault();
          if (disabled || !event.dataTransfer.types.includes("Files")) return;
          setDragging(true);
        }}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
          setDragging(false);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = disabled ? "none" : "copy";
        }}
        onDrop={drop}
      >
        {file ? (
          <ItemGroup>
            <Item variant="outline" data-drop-target="" data-dragging={dragging && !disabled}>
              <ItemMedia variant="icon"><FileIcon aria-hidden /></ItemMedia>
              <ItemContent className="min-w-0">
                <ItemTitle className="block truncate" title={file.name}>{file.name}</ItemTitle>
                <ItemDescription>{formatSize(file.size)}</ItemDescription>
              </ItemContent>
              <ItemActions>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`更换文件，当前文件 ${file.name}`}
                  aria-describedby={description}
                  aria-invalid={Boolean(error) || undefined}
                  disabled={disabled}
                  onClick={() => input.current?.click()}
                >
                  <RefreshCwIcon data-icon="inline-start" aria-hidden />
                </Button>
              </ItemActions>
            </Item>
          </ItemGroup>
        ) : (
          <Empty data-drop-target="" data-dragging={dragging && !disabled} className="gap-4 p-5 md:p-7">
            <EmptyHeader>
              <EmptyMedia variant="icon"><ArrowUpFromLineIcon aria-hidden /></EmptyMedia>
              <EmptyTitle>拖放音视频文件</EmptyTitle>
            </EmptyHeader>
            <EmptyContent>
              <Button
                type="button"
                variant="outline"
                aria-describedby={description}
                aria-invalid={Boolean(error) || undefined}
                disabled={disabled}
                onClick={() => input.current?.click()}
              >
                选择音视频文件
              </Button>
            </EmptyContent>
          </Empty>
        )}
      </div>
      <FieldDescription id="file-requirements">MP3 或 MP4 · 最大 100 MB · 最长 20 分钟</FieldDescription>
      {error && <FieldError id="file-error">{error}</FieldError>}
    </Field>
  );
}
