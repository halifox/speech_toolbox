import { HistoryIcon } from "lucide-react";
import { backendName } from "@/components/transcription-status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Transcript } from "@/lib/transcription-history";

const dateFormat = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" });

export function HistoryTable({ records, onOpen }: {
  records: Transcript[];
  onOpen: (record: Transcript, trigger: HTMLButtonElement) => void;
}) {
  return (
    <Table aria-labelledby="history-title">
      <TableHeader>
        <TableRow>
          <TableHead scope="col">文件名</TableHead>
          <TableHead scope="col">完成时间</TableHead>
          <TableHead scope="col">运行方式</TableHead>
          <TableHead scope="col" className="text-right">操作</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {records.length === 0 && (
          <TableRow>
            <TableCell colSpan={4} className="whitespace-normal">
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon"><HistoryIcon aria-hidden /></EmptyMedia>
                  <EmptyTitle>暂无历史记录</EmptyTitle>
                </EmptyHeader>
              </Empty>
            </TableCell>
          </TableRow>
        )}
        {records.map((record) => (
          <TableRow key={record.id}>
            <TableCell className="min-w-28 max-w-xs whitespace-normal wrap-anywhere">{record.fileName}</TableCell>
            <TableCell><time dateTime={new Date(record.createdAt).toISOString()}>{dateFormat.format(record.createdAt)}</time></TableCell>
            <TableCell><Badge variant="secondary">{backendName[record.backend]}</Badge></TableCell>
            <TableCell className="text-right">
              <Button type="button" variant="outline" size="sm"
                aria-label={`查看转写结果 ${record.fileName}`}
                onClick={(event) => onOpen(record, event.currentTarget)}>
                查看
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
