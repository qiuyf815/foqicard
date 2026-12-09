import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useLocation } from "wouter";
import {
  Activity,
  BarChart3,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileSpreadsheet,
  KeyRound,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { adminApplicationStatuses } from "@shared/admin";
import { prayerCards } from "@shared/prayerCards";
import { prayerPrivacy } from "@shared/privacy";
import { trpc } from "@/lib/trpc";
import { AdminDeleteDialog, type AdminDeletionPreview } from "./AdminDeleteDialog";

const STATUS_LABELS: Record<(typeof adminApplicationStatuses)[number], string> = {
  pending: "待處理",
  processing: "處理中",
  completed: "已完成",
  cancelled: "已取消",
};
const STATUS_COLORS: Record<(typeof adminApplicationStatuses)[number], string> = {
  pending: "#b27b31",
  processing: "#55758a",
  completed: "#668263",
  cancelled: "#998f84",
};
const CHART_COLORS = ["#9e5148", "#51728c", "#ae704e", "#718365", "#a5874c", "#82597b"];

function taipeiDateTime(value: Date | string) {
  return new Intl.DateTimeFormat("zh-TW-u-ca-gregory", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(value));
}

function ErrorBanner({ message }: { message: string }) {
  return <div className="admin-error" role="alert">{message}</div>;
}

export function AdminLoginPage() {
  const [, navigate] = useLocation();
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const utils = trpc.useUtils();
  const login = trpc.admin.login.useMutation({
    onSuccess: async () => {
      setPassword("");
      setMessage("");
      await utils.admin.me.invalidate();
      navigate("/admin");
    },
    onError: (error) => setMessage(error.message),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    login.mutate({ loginId, password });
  }

  return (
    <main className="admin-login-page">
      <section className="admin-login-card">
        <a className="admin-back-link" href="/portal">← 返回祈福卡申請</a>
        <div className="admin-login-seal"><ShieldCheck size={25} aria-hidden="true" /></div>
        <p className="admin-eyebrow">FOGUANG PRAYER CARD · ADMIN</p>
        <h1>管理員登入</h1>
        <p className="admin-login-intro">請以管理員帳號登入，查看申請資料與統計報表。</p>
        <form className="admin-login-form" onSubmit={submit}>
          <label>
            <span>管理員 ID</span>
            <input
              autoComplete="username"
              maxLength={160}
              name="username"
              onChange={(event) => setLoginId(event.target.value)}
              required
              value={loginId}
            />
          </label>
          <label>
            <span>密碼（至少 12 個字元）</span>
            <input
              autoComplete="current-password"
              maxLength={160}
              minLength={12}
              name="password"
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </label>
          {message && <ErrorBanner message={message} />}
          <button className="admin-primary-button" disabled={login.isPending} type="submit">
            <KeyRound size={16} aria-hidden="true" />
            {login.isPending ? "驗證中…" : "登入管理後台"}
          </button>
        </form>
        <div className="admin-login-footnote"><ShieldCheck size={14} aria-hidden="true" /> 管理資料僅限授權管理人員檢視</div>
      </section>
    </main>
  );
}

type FilterState = {
  search?: string;
  cardId?: (typeof prayerCards)[number]["id"];
  status?: (typeof adminApplicationStatuses)[number];
  from?: string;
  to?: string;
  page: number;
  pageSize: number;
};

export function AdminDashboardPage() {
  const [, navigate] = useLocation();
  const [filters, setFilters] = useState<FilterState>({ page: 1, pageSize: 20 });
  const [expandedApplication, setExpandedApplication] = useState<string | null>(null);
  const [exportMessage, setExportMessage] = useState("");
  const [exporting, setExporting] = useState(false);
  const [selectedApplicationNos, setSelectedApplicationNos] = useState<string[]>([]);
  const [deletionPreview, setDeletionPreview] = useState<AdminDeletionPreview | null>(null);
  const [deletionError, setDeletionError] = useState("");
  const [deletionMessage, setDeletionMessage] = useState("");
  const filterKey = JSON.stringify(filters);
  const currentFilterKey = useRef(filterKey);
  currentFilterKey.current = filterKey;
  const auth = trpc.admin.me.useQuery(undefined, { retry: false, refetchOnWindowFocus: false });
  const stats = trpc.admin.statistics.useQuery(undefined, { enabled: !!auth.data?.authenticated, retry: false });
  const applications = trpc.admin.applications.useQuery(filters, {
    enabled: !!auth.data?.authenticated,
    retry: false,
    placeholderData: (previous) => previous,
  });
  const utils = trpc.useUtils();
  const previewDeletion = trpc.admin.previewDeletion.useMutation();
  const deleteApplications = trpc.admin.deleteApplications.useMutation({
    onSuccess: async (result) => {
      setDeletionPreview(null);
      setSelectedApplicationNos([]);
      setExpandedApplication(null);
      setFilters((current) => ({ ...current, page: 1 }));
      setDeletionMessage(`已永久刪除 ${result.deletedCount} 筆申請；清單與統計已更新，重新匯出的 Excel 將反映目前資料。`);
      await Promise.all([utils.admin.applications.invalidate(), utils.admin.statistics.invalidate()]);
    },
    onError: (error) => {
      setDeletionError(error.message);
      if (error.data?.code === "UNAUTHORIZED") navigate("/admin/login");
    },
  });
  const logout = trpc.admin.logout.useMutation({
    onSuccess: async () => {
      await utils.admin.me.invalidate();
      navigate("/admin/login");
    },
  });

  useEffect(() => {
    if (auth.error?.data?.code === "UNAUTHORIZED") navigate("/admin/login");
  }, [auth.error, navigate]);

  useEffect(() => {
    setSelectedApplicationNos([]);
    setDeletionPreview(null);
    setDeletionError("");
  }, [filterKey]);

  useEffect(() => {
    if (!applications.data) return;
    const visible = new Set(applications.data.rows.map((row) => row.applicationNo));
    setSelectedApplicationNos((current) => current.filter((applicationNo) => visible.has(applicationNo)));
  }, [applications.data]);

  async function openDeletion(applicationNos: string[]) {
    if (!applicationNos.length || applications.isFetching || deleteApplications.isPending || previewDeletion.isPending) return;
    const requestedFilterKey = currentFilterKey.current;
    setDeletionError("");
    setDeletionMessage("");
    try {
      const preview = await previewDeletion.mutateAsync({ applicationNos });
      if (requestedFilterKey === currentFilterKey.current) setDeletionPreview(preview);
    } catch (error) {
      const failure = error as { message?: string; data?: { code?: string } };
      if (failure.data?.code === "UNAUTHORIZED") navigate("/admin/login");
      else setDeletionError(failure.message ?? "無法取得刪除預覽，請重新整理後再試。");
    }
  }

  function cancelDeletion() {
    if (deleteApplications.isPending) return;
    setDeletionPreview(null);
    setDeletionError("");
  }

  const statusCounts = useMemo(() => {
    const values = new Map(stats.data?.statuses.map((item) => [item.status, item.total]) ?? []);
    return values;
  }, [stats.data?.statuses]);

  async function exportExcel() {
    setExporting(true);
    setExportMessage("");
    try {
      const { page: _page, pageSize: _pageSize, ...activeFilters } = filters;
      const response = await fetch("/api/admin/export.xlsx", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(activeFilters),
      });
      if (response.status === 401) {
        navigate("/admin/login");
        return;
      }
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(result?.error ?? "報表下載失敗，請稍後再試。");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `祈福卡申請報表-${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())}.xlsx`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setExportMessage("Excel 報表已開始下載。");
    } catch (error) {
      setExportMessage(error instanceof Error ? error.message : "報表下載失敗，請稍後再試。");
    } finally {
      setExporting(false);
    }
  }

  if (auth.isLoading || (!auth.data && !auth.error)) {
    return <main className="admin-state-page"><div className="admin-loading"><RefreshCw size={18} /> 正在確認管理員登入狀態…</div></main>;
  }
  if (auth.error?.data?.code === "UNAUTHORIZED") {
    return <main className="admin-state-page"><div className="admin-loading">正在前往管理員登入頁…</div></main>;
  }
  if (auth.isError) {
    return <main className="admin-state-page"><div className="admin-login-card"><ErrorBanner message="目前無法連線到後台，請重新整理頁面。" /><button className="admin-secondary-button" onClick={() => auth.refetch()}>重新連線</button></div></main>;
  }

  const rows = applications.data?.rows ?? [];
  const total = applications.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / filters.pageSize));

  return (
    <div className="admin-app">
      <header className="admin-header">
        <div className="admin-header-inner">
          <a href="/portal" className="admin-brand">
            <img src="/lotus-mark.svg" alt="" />
            <span><strong>佛光普照</strong><small>祈福卡管理後台</small></span>
          </a>
          <div className="admin-header-actions">
            <span className="admin-secure-badge"><ShieldCheck size={14} /> 管理員工作區</span>
            <button className="admin-logout-button" disabled={logout.isPending} onClick={() => logout.mutate()}>
              <LogOut size={15} /> 登出
            </button>
          </div>
        </div>
      </header>

      <main className="admin-main">
        <section className="admin-page-heading">
          <div>
            <p className="admin-eyebrow">APPLICATION OVERVIEW</p>
            <h1>申請總覽</h1>
            <p>查看正式送件與祈福卡申請趨勢。個人資料僅向已登入管理員顯示。</p>
          </div>
          <button className="admin-primary-button admin-export-button" disabled={exporting} onClick={exportExcel}>
            {exporting ? <RefreshCw size={16} className="admin-spin" /> : <FileSpreadsheet size={17} />}
            {exporting ? "產生報表中…" : "匯出 Excel"}
          </button>
        </section>
        {exportMessage && <div className="admin-inline-message" role="status">{exportMessage}</div>}
        {deletionMessage && <div className="admin-inline-message" role="status">{deletionMessage}</div>}
        {deletionError && !deletionPreview && <ErrorBanner message={deletionError} />}
        <div className="admin-inline-message">資料保存期限：{prayerPrivacy.retention}請核對欲清理的紀錄後使用單筆或勾選多筆刪除；系統不會自動清空資料。</div>

        <section className="admin-kpi-grid" aria-label="申請摘要">
          <article className="admin-kpi-card"><span className="admin-kpi-icon"><ClipboardList size={18} /></span><small>累積申請</small><strong>{stats.data?.total ?? "—"}</strong><em>筆正式送件</em></article>
          <article className="admin-kpi-card"><span className="admin-kpi-icon pending"><Activity size={18} /></span><small>待處理</small><strong>{statusCounts.get("pending") ?? "—"}</strong><em>等待後續辦理</em></article>
          <article className="admin-kpi-card"><span className="admin-kpi-icon processing"><RefreshCw size={18} /></span><small>處理中</small><strong>{statusCounts.get("processing") ?? "—"}</strong><em>正在辦理</em></article>
          <article className="admin-kpi-card"><span className="admin-kpi-icon completed"><ShieldCheck size={18} /></span><small>已完成</small><strong>{statusCounts.get("completed") ?? "—"}</strong><em>已完成祈福辦理</em></article>
        </section>

        {stats.isError && <ErrorBanner message="統計資料暫時無法載入，請稍後重新整理。" />}
        <section className="admin-chart-grid" aria-label="申請統計圖表">
          <article className="admin-panel admin-chart-panel">
            <div className="admin-panel-heading"><span><BarChart3 size={17} /></span><div><h2>各類祈福卡申請分布</h2><p>依卡片類型統計累積正式申請</p></div></div>
            {stats.isLoading ? <div className="admin-chart-loading">載入統計資料…</div> : <div className="admin-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={stats.data?.cards ?? []} margin={{ top: 12, right: 8, left: -16, bottom: 36 }}><CartesianGrid stroke="#eee7db" vertical={false} /><XAxis dataKey="title" angle={-22} textAnchor="end" interval={0} height={54} tick={{ fill: "#746d61", fontSize: 10 }} axisLine={{ stroke: "#ded6c8" }} tickLine={false} /><YAxis allowDecimals={false} tick={{ fill: "#888072", fontSize: 10 }} axisLine={false} tickLine={false} /><Tooltip formatter={(value) => [`${value} 件`, "申請數"]} contentStyle={{ border: "1px solid #e7dfd1", borderRadius: 8, fontSize: 12 }} /><Bar dataKey="total" name="申請數" radius={[5, 5, 0, 0]} maxBarSize={38}>{(stats.data?.cards ?? []).map((entry, index) => <Cell key={entry.cardId} fill={CHART_COLORS[index % CHART_COLORS.length]} />)}</Bar></BarChart></ResponsiveContainer></div>}
          </article>
          <article className="admin-panel admin-chart-panel">
            <div className="admin-panel-heading"><span><Activity size={17} /></span><div><h2>處理狀態分布</h2><p>顯示所有申請目前狀態</p></div></div>
            {stats.isLoading ? <div className="admin-chart-loading">載入統計資料…</div> : <div className="admin-chart admin-donut-layout"><div className="admin-donut"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={stats.data?.statuses ?? []} dataKey="total" nameKey="status" innerRadius="58%" outerRadius="82%" paddingAngle={3} stroke="none">{(stats.data?.statuses ?? []).map((entry) => <Cell key={entry.status} fill={STATUS_COLORS[entry.status]} />)}</Pie><Tooltip formatter={(value, name) => [`${value} 件`, STATUS_LABELS[name as keyof typeof STATUS_LABELS] ?? name]} /></PieChart></ResponsiveContainer><div className="admin-donut-center"><strong>{stats.data?.total ?? 0}</strong><span>總申請</span></div></div><ul className="admin-chart-legend">{(stats.data?.statuses ?? []).map((entry) => <li key={entry.status}><span style={{ background: STATUS_COLORS[entry.status] }} />{STATUS_LABELS[entry.status]}<strong>{entry.total}</strong></li>)}</ul></div>}
          </article>
          <article className="admin-panel admin-chart-panel admin-chart-wide">
            <div className="admin-panel-heading"><span><TrendingUp size={17} /></span><div><h2>近六個月申請趨勢</h2><p>依伺服器資料庫送件日期統計</p></div></div>
            {stats.isLoading ? <div className="admin-chart-loading">載入統計資料…</div> : <div className="admin-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={stats.data?.monthly ?? []} margin={{ top: 12, right: 12, left: -14, bottom: 0 }}><CartesianGrid stroke="#eee7db" vertical={false} /><XAxis dataKey="month" tick={{ fill: "#746d61", fontSize: 10 }} axisLine={{ stroke: "#ded6c8" }} tickLine={false} /><YAxis allowDecimals={false} tick={{ fill: "#888072", fontSize: 10 }} axisLine={false} tickLine={false} /><Tooltip formatter={(value) => [`${value} 件`, "申請數"]} contentStyle={{ border: "1px solid #e7dfd1", borderRadius: 8, fontSize: 12 }} /><Line type="monotone" dataKey="total" name="申請數" stroke="#842c24" strokeWidth={3} dot={{ r: 4, fill: "#ab8245", stroke: "#fffefa", strokeWidth: 2 }} activeDot={{ r: 6 }} /></LineChart></ResponsiveContainer></div>}
          </article>
        </section>

        <section className="admin-panel admin-applications-panel">
          <div className="admin-list-heading">
            <div className="admin-panel-heading"><span><ClipboardList size={17} /></span><div><h2>祈福卡申請清單</h2><p>{applications.isLoading ? "載入中…" : `符合條件 ${total.toLocaleString("zh-TW")} 筆`}</p></div></div>
            <div className="admin-list-tools"><span>{selectedApplicationNos.length ? `已選取 ${selectedApplicationNos.length} 筆（當頁）` : "勾選當頁紀錄，或使用單筆刪除"}</span><button className="admin-danger-button" disabled={!selectedApplicationNos.length || applications.isFetching || previewDeletion.isPending || deleteApplications.isPending} onClick={() => openDeletion(selectedApplicationNos)}><Trash2 size={14} />{previewDeletion.isPending ? "取得確認中…" : `刪除選取${selectedApplicationNos.length ? ` ${selectedApplicationNos.length} 筆` : ""}`}</button><button className="admin-secondary-button admin-refresh-button" disabled={applications.isFetching} onClick={() => applications.refetch()}><RefreshCw size={14} className={applications.isFetching ? "admin-spin" : ""} /> 重新整理</button></div>
          </div>
          <div className="admin-filter-grid">
            <label className="admin-search-field"><span>關鍵字</span><div><Search size={15} /><input aria-label="搜尋申請編號或姓名" onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value || undefined, page: 1 }))} placeholder="申請編號、申請人或祈福對象" value={filters.search ?? ""} /></div></label>
            <label><span>卡片類型</span><select aria-label="依卡片類型篩選" onChange={(event) => setFilters((current) => ({ ...current, cardId: (event.target.value || undefined) as FilterState["cardId"], page: 1 }))} value={filters.cardId ?? ""}><option value="">全部卡片</option>{prayerCards.map((card) => <option key={card.id} value={card.id}>{card.shortTitle}</option>)}</select></label>
            <label><span>處理狀態</span><select aria-label="依處理狀態篩選" onChange={(event) => setFilters((current) => ({ ...current, status: (event.target.value || undefined) as FilterState["status"], page: 1 }))} value={filters.status ?? ""}><option value="">全部狀態</option>{adminApplicationStatuses.map((status) => <option key={status} value={status}>{STATUS_LABELS[status]}</option>)}</select></label>
            <label><span>起始日期</span><div className="admin-date-input"><CalendarDays size={14} /><input aria-label="起始日期" onChange={(event) => setFilters((current) => ({ ...current, from: event.target.value || undefined, page: 1 }))} type="date" value={filters.from ?? ""} /></div></label>
            <label><span>結束日期</span><div className="admin-date-input"><CalendarDays size={14} /><input aria-label="結束日期" onChange={(event) => setFilters((current) => ({ ...current, to: event.target.value || undefined, page: 1 }))} type="date" value={filters.to ?? ""} /></div></label>
            <label><span>每頁筆數</span><select aria-label="每頁筆數" onChange={(event) => setFilters((current) => ({ ...current, pageSize: Number(event.target.value), page: 1 }))} value={filters.pageSize}><option value={20}>20 筆</option><option value={50}>50 筆</option><option value={100}>100 筆</option></select></label>
          </div>
          {applications.isError && <ErrorBanner message={applications.error.data?.code === "UNAUTHORIZED" ? "登入狀態已到期，請重新登入。" : "申請清單載入失敗，請重新整理。"} />}
          <div className="admin-table-scroll">
            <table className="admin-table">
              <thead><tr><th className="admin-select-cell"><input aria-label="選取當頁全部申請，不包含其他頁" type="checkbox" checked={rows.length > 0 && rows.every((row) => selectedApplicationNos.includes(row.applicationNo))} disabled={!rows.length || applications.isFetching || previewDeletion.isPending || deleteApplications.isPending} onChange={(event) => setSelectedApplicationNos(event.target.checked ? rows.map((row) => row.applicationNo) : [])} /></th><th>申請編號／送件時間</th><th>祈福卡</th><th>申請人</th><th>祈福對象</th><th>功課摘要</th><th>狀態</th><th>資料／刪除</th></tr></thead>
              <tbody>
                {rows.map((row) => <Fragment key={row.applicationNo}>
                  <tr className="admin-application-row" key={row.applicationNo}>
                    <td className="admin-select-cell"><input aria-label={`選取申請 ${row.applicationNo}`} type="checkbox" checked={selectedApplicationNos.includes(row.applicationNo)} disabled={applications.isFetching || previewDeletion.isPending || deleteApplications.isPending} onChange={(event) => setSelectedApplicationNos((current) => event.target.checked ? [...current, row.applicationNo] : current.filter((value) => value !== row.applicationNo))} /></td>
                    <td><strong className="admin-application-no">{row.applicationNo}</strong><small>{taipeiDateTime(row.createdAt)}</small></td>
                    <td><span className="admin-card-chip">{row.cardTitle}</span></td>
                    <td>{row.applicantName}<small>{row.recipientType === "self" ? "本人申請" : "代親友申請"}</small></td>
                    <td>{row.recipientName}</td>
                    <td className="admin-practice-cell">{row.practiceText}{row.practiceDays ? <small>{row.practiceDays} 天 × 每日 {row.dailyRecitations} 遍</small> : null}</td>
                    <td><span className={`admin-status-pill status-${row.status}`}><i />{STATUS_LABELS[row.status]}</span></td>
                    <td><div className="admin-row-actions"><button className="admin-row-expand" aria-expanded={expandedApplication === row.applicationNo} onClick={() => setExpandedApplication((current) => current === row.applicationNo ? null : row.applicationNo)}>{expandedApplication === row.applicationNo ? "收合" : "詳細"}<ChevronDown size={13} /></button><button className="admin-row-delete" aria-label={`刪除申請 ${row.applicationNo}`} disabled={applications.isFetching || previewDeletion.isPending || deleteApplications.isPending} onClick={() => openDeletion([row.applicationNo])}><Trash2 size={13} />刪除</button></div></td>
                  </tr>
                  {expandedApplication === row.applicationNo && <tr className="admin-detail-row" key={`${row.applicationNo}-details`}><td colSpan={8}><div className="admin-detail-grid"><div><small>迴向內容</small><p>{row.dedicationText}</p></div>{row.examName && <div><small>考試名稱</small><p>{row.examName}</p></div>}{row.note && <div><small>備註</small><p>{row.note}</p></div>}{row.applicationLunarDate && <div><small>申請日農曆</small><p>{row.applicationLunarDate}</p></div>}{row.dedicationMode && <div><small>迴向方式</small><p>{row.dedicationMode === "self" ? "自行迴向" : "交由當家師父迴向"}</p></div>}</div></td></tr>}
                </Fragment>)}
                {!applications.isLoading && rows.length === 0 && <tr><td className="admin-empty-cell" colSpan={8}><ClipboardList size={22} /><strong>目前沒有符合條件的申請</strong><span>調整篩選條件，或等待新的申請送件。</span></td></tr>}
                {applications.isLoading && <tr><td className="admin-empty-cell" colSpan={8}><RefreshCw size={19} className="admin-spin" /><span>正在載入申請資料…</span></td></tr>}
              </tbody>
            </table>
          </div>
          <div className="admin-pagination"><span>第 {filters.page} / {pageCount} 頁</span><div><button aria-label="上一頁" className="admin-page-button" disabled={filters.page <= 1 || applications.isFetching} onClick={() => setFilters((current) => ({ ...current, page: Math.max(1, current.page - 1) }))}><ChevronLeft size={17} /></button><button aria-label="下一頁" className="admin-page-button" disabled={filters.page >= pageCount || applications.isFetching} onClick={() => setFilters((current) => ({ ...current, page: Math.min(pageCount, current.page + 1) }))}><ChevronRight size={17} /></button></div></div>
        </section>
        <footer className="admin-footer"><span>佛光普照祈福卡管理後台</span><span>資料限授權管理人員使用</span></footer>
      </main>
      {deletionPreview && <AdminDeleteDialog key={deletionPreview.token} preview={deletionPreview} busy={deleteApplications.isPending} error={deletionError} exporting={exporting} onCancel={cancelDeletion} onExport={exportExcel} onConfirm={(confirmationText) => deleteApplications.mutate({ token: deletionPreview.token, confirmationText, acknowledged: true })} />}
    </div>
  );
}
