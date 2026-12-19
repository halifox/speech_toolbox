import { useRef, useState } from "react";
import { CircleAlertIcon, HistoryIcon } from "lucide-react";
import { backendName } from "@/components/transcription-status";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Transcript } from "@/lib/transcription-history";

const dateFormat = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" });

export function HistoryTable({ records, onOpen, onDelete, microphone = false }: {
  records: Transcript[];
  microphone?: boolean;
  onOpen: (record: Transcript, trigger: HTMLButtonElement) => void;
  onDelete: (id: string) => boolean;
}) {
  const [pending, setPending] = useState<Transcript>();
  const [deleteError, setDeleteError] = useState(false);
  const deleteTrigger = useRef<HTMLButtonElement>(null);

  return (
    <>
      <Table aria-labelledby="history-title">
        <TableHeader>
          <TableRow>
            <TableHead scope="col">{microphone ? "录音" : "文件名"}</TableHead>
            <TableHead scope="col">{microphone ? "录音时间" : "完成时间"}</TableHead>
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
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" size="sm"
                    aria-label={`查看转写结果 ${record.fileName}`}
                    onClick={(event) => onOpen(record, event.currentTarget)}>
                    查看
                  </Button>
                  <Button type="button" variant="destructive" size="sm"
                    aria-label={`删除历史记录 ${record.fileName}`}
                    onClick={(event) => {
                      deleteTrigger.current = event.currentTarget;
                      setDeleteError(false);
                      setPending(record);
                    }}>
                    删除
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <AlertDialog open={Boolean(pending)} onOpenChange={(open) => {
        if (!open) setPending(undefined);
      }}>
        <AlertDialogContent finalFocus={() => deleteTrigger.current?.isConnected
          ? deleteTrigger.current
          : document.getElementById("new-transcription")}>
          <AlertDialogHeader>
            <AlertDialogTitle>删除历史记录？</AlertDialogTitle>
            <AlertDialogDescription className="wrap-anywhere">
              将从当前浏览器删除「{pending?.fileName}」的转写记录。删除后无法恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && <Alert variant="destructive"><CircleAlertIcon aria-hidden /><AlertDescription>无法删除。请检查浏览器存储设置后重试。</AlertDescription></Alert>}
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => {
              if (!pending) return;
              if (onDelete(pending.id)) setPending(undefined);
              else setDeleteError(true);
            }}>确认删除</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
