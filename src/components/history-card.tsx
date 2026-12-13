import { CircleAlertIcon, FileTextIcon, HistoryIcon } from "lucide-react";
import { backendName } from "@/components/transcription-status";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import type { Transcript } from "@/lib/transcription-history";

const dateFormat = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" });

export function HistoryCard({ records, error, disabled, onOpen }: {
  records: Transcript[];
  error: string;
  disabled: boolean;
  onOpen: (record: Transcript) => void;
}) {
  return (
    <section aria-labelledby="history-title">
      <Card>
        <CardHeader>
          <CardTitle><h2 id="history-title">历史记录</h2></CardTitle>
          <CardDescription>转写完成后自动保存文字，记录保存在当前浏览器。</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {error && (
            <Alert variant="destructive">
              <CircleAlertIcon aria-hidden />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {records.length ? (
            <ItemGroup className="gap-2">
              {records.map((record) => (
                <Item key={record.id} role="listitem" variant="outline">
                  <ItemMedia variant="icon"><FileTextIcon aria-hidden /></ItemMedia>
                  <ItemContent className="min-w-0">
                    <ItemTitle className="block truncate" title={record.fileName}>{record.fileName}</ItemTitle>
                    <ItemDescription>{dateFormat.format(record.createdAt)} · {backendName[record.backend]}</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <Button type="button" variant="outline" disabled={disabled} onClick={() => onOpen(record)}
                      aria-label={`打开历史记录 ${record.fileName}`}>
                      打开
                    </Button>
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          ) : (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon"><HistoryIcon aria-hidden /></EmptyMedia>
                <EmptyTitle>暂无历史记录</EmptyTitle>
              </EmptyHeader>
            </Empty>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
