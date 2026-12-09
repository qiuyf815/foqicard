import { useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, FileSpreadsheet, RefreshCw, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type AdminDeletionPreview = {
  token: string;
  count: number;
  confirmationText: string;
  expiresAt: Date;
  rows: Array<{
    applicationNo: string;
    cardTitle: string;
    applicantName: string;
    recipientName: string;
    createdAt: Date;
  }>;
};

type Props = {
  preview: AdminDeletionPreview;
  busy: boolean;
  error: string;
  exporting: boolean;
  onCancel: () => void;
  onConfirm: (confirmationText: string) => void;
  onExport: () => void;
};

export function AdminDeleteDialog({ preview, busy, error, exporting, onCancel, onConfirm, onExport }: Props) {
  const [confirmationText, setConfirmationText] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [expired, setExpired] = useState(() => Date.now() >= new Date(preview.expiresAt).getTime());

  useEffect(() => {
    const timeout = setTimeout(() => setExpired(true), Math.max(0, new Date(preview.expiresAt).getTime() - Date.now()));
    return () => clearTimeout(timeout);
  }, [preview.expiresAt]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || expired || !acknowledged || confirmationText !== preview.confirmationText) return;
    onConfirm(confirmationText);
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onCancel(); }}>
      <DialogContent className="admin-delete-dialog" showCloseButton={!busy} onInteractOutside={(event) => event.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="admin-delete-title"><AlertTriangle size={21} />永久刪除 {preview.count} 筆申請？</DialogTitle>
          <DialogDescription>只刪除下方列出的紀錄，不會刪除其他頁或所有符合篩選的資料。此操作無法復原。</DialogDescription>
        </DialogHeader>
        <form className="admin-delete-form" onSubmit={submit}>
          <div className="admin-delete-warning">姓名、功課、迴向與受理紀錄將永久移除，統計與後續 Excel 也會扣除這些申請。已下載的報表或卡片不會被撤回。</div>
          <div className="admin-delete-targets" aria-label="將被永久刪除的申請">
            {preview.rows.map((row) => (
              <article key={row.applicationNo}>
                <strong>{row.applicationNo}</strong>
                <span>{row.cardTitle}</span>
                <small>申請人：{row.applicantName} ／祈福對象：{row.recipientName}</small>
              </article>
            ))}
          </div>
          <div className="admin-delete-backup"><span>建議先匯出目前篩選的 Excel 報表留存，再確認刪除。</span><button className="admin-secondary-button" disabled={busy || exporting} onClick={onExport} type="button"><FileSpreadsheet size={15} />{exporting ? "匯出中…" : "先匯出 Excel"}</button></div>
          <label className="admin-delete-confirm-field"><span>請完整輸入「<b>{preview.confirmationText}</b>」</span><input autoComplete="off" autoFocus disabled={busy || expired} maxLength={40} onChange={(event) => setConfirmationText(event.target.value)} placeholder={preview.confirmationText} value={confirmationText} /></label>
          <label className="admin-delete-ack"><input checked={acknowledged} disabled={busy || expired} onChange={(event) => setAcknowledged(event.target.checked)} type="checkbox" /><span>我已核對上述申請，了解刪除無法復原。</span></label>
          {error && <div className="admin-error" role="alert">{error}</div>}
          {expired && <div className="admin-error" role="alert">確認已過期，請取消後重新選取紀錄並開啟刪除確認。</div>}
          <div className="admin-delete-actions"><button className="admin-secondary-button" disabled={busy} onClick={onCancel} type="button">取消，不刪除</button><button className="admin-danger-button" disabled={busy || expired || !acknowledged || confirmationText !== preview.confirmationText} type="submit">{busy ? <RefreshCw className="admin-spin" size={15} /> : <Trash2 size={15} />}{busy ? "刪除中…" : `永久刪除 ${preview.count} 筆`}</button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
