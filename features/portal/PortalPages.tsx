import { useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  Flower2,
  HeartHandshake,
  Info,
  ScrollText,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Link, useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { prayerPrivacy } from "@shared/privacy";
import { getPrayerCard, prayerCards, type DedicationMode, type PrayerCardId } from "./data";
import {
  isBirthdayTemplateId,
  isDeceasedTemplateId,
  selectRandomBirthdayTemplateId,
  selectRandomDeceasedTemplateId,
  type PrayerCardDownloadData,
} from "./cardDownload";
import NotFound from "../../pages/NotFound";
import {
  isRepentanceTemplateId,
  selectRandomRepentanceTemplateId,
} from "./repentanceTemplates";
import { ComposedPrayerCardImage } from "./ComposedPrayerCardImage";

const CARD_SESSION_KEY = "prayer-card-last-card-data";
let lastConfirmedCardData: PrayerCardDownloadData | null = null;

function BackLink({ href = "/portal", children = "返回祈福卡列表" }: { href?: string; children?: string }) {
  return <Link href={href} className="back-link"><ArrowLeft size={16} />{children}</Link>;
}

function Eyebrow({ children }: { children: string }) {
  return <span className="eyebrow">{children}</span>;
}

function Notice({ children }: { children: ReactNode }) {
  return <div className="notice"><Info size={17} /><p>{children}</p></div>;
}

function useApplicationAvailability(cardId: string) {
  const isMonthly = cardId === "repentance";
  const query = trpc.applications.availability.useQuery({ cardId: "repentance" }, {
    enabled: isMonthly,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });
  return {
    isMonthly,
    isSimulation: isMonthly && query.data?.isSimulation === true,
    currentDate: query.data?.currentDate,
    isOpen: !isMonthly || query.data?.isOpen === true,
    label: !isMonthly ? "全年開放申請" : query.isError ? "暫時無法確認申請期間" : !query.data ? "正在確認申請期間…" : query.data.isOpen ? "目前開放申請" : "目前尚未開放申請",
    nextOpenDate: query.data?.nextOpenDate,
  };
}

function ApplicationPeriodNotice({ status }: { status: ReturnType<typeof useApplicationAvailability> }) {
  if (!status.isMonthly) return null;
  return (
    <>
      {status.isSimulation && <SimulationNotice date={status.currentDate} />}
    <div className={`application-period-notice${status.isOpen ? " is-open" : ""}`} role="status">
      <CalendarDays size={19} />
      <div><strong>國曆每月 1～10 日（台灣時間）</strong><p>{status.label}{status.nextOpenDate ? `；下一次開放：${status.nextOpenDate}` : ""}。期間外仍可閱讀卡片說明。</p></div>
    </div>
    </>
  );
}

function SimulationNotice({ date }: { date?: string }) {
  return <aside className="prayer-simulation-notice" role="status"><Info size={19} /><div><strong>模擬測試模式 · {date ?? "2026-12-01"}（台灣時間）</strong><p>僅懺悔法門卡模擬為 12 月 1 日。可以測試申請與下載，但不保存正式紀錄，也不計入後台統計。</p></div></aside>;
}

function StepMarker({ active }: { active: number }) {
  const labels = ["填寫申請", "核對內容", "受理完成"];
  return (
    <ol className="step-marker" aria-label="申請步驟">
      {labels.map((label, index) => {
        const number = index + 1;
        const state = number === active ? "current" : number < active ? "complete" : "upcoming";
        return <li className={state} key={label}><span>{number < active ? <Check size={13} /> : number}</span><small>{label}</small></li>;
      })}
    </ol>
  );
}

export function HomePage() {
  const monthlyAvailability = useApplicationAvailability("repentance");
  return (
    <div className="page-stack home-page">
      {monthlyAvailability.isSimulation && <SimulationNotice date={monthlyAvailability.currentDate} />}
      <section className="hero-panel">
        <div className="hero-ornament hero-ornament-one" />
        <div className="hero-ornament hero-ornament-two" />
        <div className="hero-copy">
          <Eyebrow>PRAYER CARD APPLICATION</Eyebrow>
          <h1>先選一張卡，<br /><span>為祝願找到方向。</span></h1>
          <p>六種常態祈福卡，以及每月 1～10 日開放的懺悔法門祈福卡。依卡片規則，安心完成申請。</p>
          <a href="#cards" className="hero-button">瀏覽七種祈福卡 <ArrowRight size={17} /></a>
        </div>
        <div className="hero-emblem" aria-hidden="true"><Flower2 size={42} strokeWidth={1.25} /></div>
        <div className="hero-caption">一份善願・一份祝福</div>
      </section>

      <section className="intro-strip" aria-label="申請資訊">
        <div><Clock3 size={19} /><span><strong>常態與限期申請</strong><small>六種全年開放・懺悔法門每月 1～10 日</small></span></div>
        <div><ShieldCheck size={19} /><span><strong>資料精簡</strong><small>不需留下聯絡方式</small></span></div>
        <div><HeartHandshake size={19} /><span><strong>依卡片迴向</strong><small>每種卡規則清楚列明</small></span></div>
      </section>

      <section id="cards" className="section-block">
        <div className="section-title-row">
          <div><Eyebrow>CHOOSE A BLESSING</Eyebrow><h2>選擇祈福卡</h2></div>
          <span className="section-count">01 — 07</span>
        </div>
        <p className="section-intro">每張卡的祈福內容、功課與迴向對象不同，請先閱讀說明。</p>
        <div className="card-catalog">
          {prayerCards.map((card, index) => (
            <Link href={`/portal/card/${card.id}`} className={`catalog-card accent-${card.accent}`} key={card.id}>
              <div className="catalog-art"><img src={card.image} alt="" loading="lazy" /></div>
              <div className="catalog-content">
                <div className="catalog-meta"><span className="period-badge">{card.period}</span><span className="catalog-index">0{index + 1}</span></div>
                <h3>{card.title}</h3>
                <p>{card.description}</p>
                {card.id === "repentance" && <p className="catalog-availability">國曆每月 1～10 日 · {monthlyAvailability.label}</p>}
                <span className="catalog-action">查看申請規則 <ChevronRight size={15} /></span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section id="steps" className="section-block process-block">
        <div className="section-title-row"><div><Eyebrow>HOW TO APPLY</Eyebrow><h2>申請流程</h2></div><ScrollText size={22} className="section-icon" /></div>
        <div className="process-list">
          <div className="process-step"><span>01</span><div><strong>選擇祈福卡</strong><p>先確認祈福主題與申請對象。</p></div></div>
          <div className="process-step"><span>02</span><div><strong>閱讀功課與迴向</strong><p>依卡別選擇功課、設定每日功課，或確認已完成一個月修持。</p></div></div>
          <div className="process-step"><span>03</span><div><strong>填寫、確認並送出</strong><p>受理成功後可下載專屬祈福卡圖片。</p></div></div>
        </div>
      </section>

      <section id="privacy" className="privacy-panel">
        <div className="privacy-icon"><ShieldCheck size={20} /></div>
        <div><Eyebrow>資料使用說明</Eyebrow><h2>僅填寫申請所需資料</h2><p>不蒐集電話、Email、LINE聯絡方式或祈福對象生日。本系統不要求身分證字號、病史或住址。{prayerPrivacy.purpose}{prayerPrivacy.retention}如需查詢、更正或刪除資料，請聯絡<a href={prayerPrivacy.contactUrl} target="_blank" rel="noopener noreferrer">{prayerPrivacy.contactLabel}</a>；完整個資告知會在申請表中列明。</p></div>
      </section>
    </div>
  );
}

export function CardDetailPage({ id }: { id: string }) {
  const card = getPrayerCard(id);
  const availability = useApplicationAvailability(id);
  if (!card) return <NotFound />;

  return (
    <div className="page-stack detail-page">
      <BackLink />
      <article className={`card-detail accent-${card.accent}`}>
        <div className="detail-cover"><img src={card.image} alt={`${card.title}卡片示意圖`} /><span className="period-badge">{card.period}</span></div>
        <div className="detail-body">
          <Eyebrow>祈福卡申請說明</Eyebrow>
          <h1>{card.title}</h1>
          <p className="detail-blessing">{card.description}</p>
          <ApplicationPeriodNotice status={availability} />
          <div className="detail-divider" />
          <section className="rule-section">
            <div className="rule-heading"><span className="rule-number">01</span><h2>{card.type === "merit-choice" ? "可複選功課" : card.type === "completed-month" ? "申請前功課" : "每日功課"}</h2></div>
            {card.type === "merit-choice" ? (
              <ol className="merit-list">
                {card.meritOptions.map((option, index) => <li key={option.id}><span>{index + 1}</span><p>{option.text}</p></li>)}
              </ol>
            ) : card.type === "completed-month" ? (
              <div className="daily-practice-card"><Check size={20} /><div><strong>每日都有做懺悔法門，持續 1 個月</strong><p>須於申請前已完成一個月每日修持。</p><small>申請時必須勾選完成確認；不是申請後才開始的承諾。</small></div></div>
            ) : (
              <div className="daily-practice-card"><Sparkles size={20} /><div><strong>滅定業真言</strong><p>本人申請：1000 遍／天<br />代親友申請：108 遍／天</p><small>自行決定功課天數</small></div></div>
            )}
          </section>
          <section className="dedication-panel">
            <div className="rule-heading"><span className="rule-number">02</span><h2>迴向對象</h2></div>
            <p>{card.dedication}</p>
          </section>
          {card.id === "birthday" && <Notice>不需填寫祈福對象的生日；生日祈福卡依送件日期所對應的農曆日期辦理。</Notice>}
          <Notice>{availability.isSimulation ? "目前為模擬測試；仍須符合申請功課條件，但送出後不會建立正式申請紀錄。" : "請依此卡說明選擇功課與迴向方式；送出後資料會建立正式申請紀錄。"}</Notice>
          {availability.isOpen ? <Link href={`/portal/apply/${card.id}`} className="primary-button full-button">開始填寫申請 <ArrowRight size={18} /></Link> : <button className="primary-button full-button" type="button" disabled>{availability.label}</button>}
        </div>
      </article>
    </div>
  );
}

type FormState = {
  applicantName: string;
  recipientType: "self" | "other";
  recipientName: string;
  examName: string;
  note: string;
  practiceOptionIds: string[];
  practiceDays: string;
  dedicationMode: DedicationMode;
  practiceCompleted: boolean;
  consent: boolean;
};

function emptyForm(cardId: PrayerCardId): FormState {
  return {
    applicantName: "",
    recipientType: cardId === "deceased" ? "other" : "self",
    recipientName: "",
    examName: "",
    note: "",
    practiceOptionIds: [],
    practiceDays: "",
    dedicationMode: "self",
    practiceCompleted: false,
    consent: false,
  };
}

function getDedicationSummary(cardId: PrayerCardId, mode: DedicationMode) {
  const card = getPrayerCard(cardId)!;
  if (cardId === "karmic-relief") {
    return mode === "officiant"
      ? "交由當家師父迴向；祈求全球疫情、台灣地震、災難減輕化小化無。"
      : "自行迴向；祈求全球疫情、台灣地震、災難減輕化小化無。";
  }
  return card.dedication;
}

export function ApplicationPage({ id }: { id: string }) {
  const card = getPrayerCard(id);
  const availability = useApplicationAvailability(id);
  const [, setLocation] = useLocation();
  const [form, setForm] = useState<FormState>(() => emptyForm(id as PrayerCardId));
  const [reviewing, setReviewing] = useState(false);
  const [formError, setFormError] = useState("");

  const submitMutation = trpc.applications.submit.useMutation({
    onSuccess: (result) => {
      const cardData: PrayerCardDownloadData = {
        isSimulation: result.isSimulation,
        applicationNo: result.applicationNo,
        applicationDate: result.applicationDate,
        applicationLunarDate: result.applicationLunarDate,
        applicationLunarMonth: result.applicationLunarMonth,
        cardId: result.cardId,
        cardTitle: result.cardTitle,
        prayerContent: result.prayerContent,
        recipientName: result.recipientName,
        ...(result.cardId === "birthday" ? { birthdayTemplateId: selectRandomBirthdayTemplateId() } : {}),
        ...(result.cardId === "deceased" ? { deceasedTemplateId: selectRandomDeceasedTemplateId() } : {}),
        ...(result.cardId === "repentance" ? { repentanceTemplateId: selectRandomRepentanceTemplateId() } : {}),
        practiceTexts: result.practiceTexts,
        dedicationText: result.dedicationText,
      };
      lastConfirmedCardData = cardData;
      try {
        window.sessionStorage.setItem(CARD_SESSION_KEY, JSON.stringify(cardData));
      } catch {
        // The in-memory receipt still allows a download until this page is closed.
      }
      setLocation(`/portal/success/${encodeURIComponent(result.applicationNo)}`);
    },
    onError: (error) => setFormError(error.message || "目前無法送出，請稍後再試。"),
  });

  if (!card) return <NotFound />;
  if (!availability.isOpen) {
    return <div className="page-stack form-page"><BackLink href={`/portal/card/${card.id}`} children="返回卡片說明" /><div className="form-heading"><Eyebrow>申請期間</Eyebrow><h1>{card.title}</h1></div><ApplicationPeriodNotice status={availability} /><p>此卡只在國曆每月 1～10 日接受申請。您可先閱讀功課與卡片規則，待開放期間再填寫。</p></div>;
  }
  const selectedCard = card;
  const selectedPracticeOptions = card.meritOptions.filter((option) => form.practiceOptionIds.includes(option.id));
  const dailyCount = form.recipientType === "self" ? 1000 : 108;

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setFormError("");
  }

  function togglePractice(idToToggle: string) {
    const nextIds = form.practiceOptionIds.includes(idToToggle)
      ? form.practiceOptionIds.filter((optionId) => optionId !== idToToggle)
      : [...form.practiceOptionIds, idToToggle];
    update("practiceOptionIds", nextIds);
  }

  function goToReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!availability.isOpen) {
      setFormError("目前不在申請期間，請於國曆每月 1～10 日申請。");
      return;
    }
    if (!form.applicantName.trim() || !form.recipientName.trim()) {
      setFormError("請填寫申請人稱呼及祈福對象稱呼。");
      return;
    }
    if (selectedCard.type === "merit-choice" && selectedPracticeOptions.length === 0) {
      setFormError("請至少選擇一項功課。");
      return;
    }
    if (selectedCard.type === "daily-chant" && (!Number.isInteger(Number(form.practiceDays)) || Number(form.practiceDays) < 1 || Number(form.practiceDays) > 9999)) {
      setFormError("請填寫 1 至 9999 天的功課天數。");
      return;
    }
    if (selectedCard.type === "completed-month" && !form.practiceCompleted) {
      setFormError("請確認申請前已每日做懺悔法門，持續 1 個月。");
      return;
    }
    if (!form.consent) {
      setFormError("請閱讀並勾選資料使用同意後再繼續。");
      return;
    }
    setReviewing(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function sendApplication() {
    if (!availability.isOpen || (selectedCard.type === "completed-month" && !form.practiceCompleted)) {
      setFormError("請確認申請期間與已完成一個月功課。");
      return;
    }
    const input = {
      cardId: selectedCard.id,
      applicantName: form.applicantName.trim(),
      recipientType: selectedCard.id === "deceased" ? "other" as const : form.recipientType,
      recipientName: form.recipientName.trim(),
      examName: selectedCard.id === "exam" ? form.examName.trim() || undefined : undefined,
      note: selectedCard.id === "deceased" ? form.note.trim() || undefined : undefined,
      practiceOptionIds: selectedCard.type === "merit-choice" ? form.practiceOptionIds : [],
      practiceDays: selectedCard.type === "daily-chant" ? Number(form.practiceDays) : undefined,
      dedicationMode: selectedCard.type === "daily-chant" ? form.dedicationMode : undefined,
      practiceCompleted: selectedCard.type === "completed-month" ? form.practiceCompleted : undefined,
      consent: true as const,
    };
    setFormError("");
    submitMutation.mutate(input);
  }

  if (reviewing) {
    return (
      <div className="page-stack form-page">
        <button className="back-link back-button" type="button" onClick={() => { setReviewing(false); setFormError(""); }}><ArrowLeft size={16} />返回修改資料</button>
        <StepMarker active={2} />
            <div className="form-heading"><Eyebrow>最後確認</Eyebrow><h1>請確認申請內容</h1><p>核對卡片、祈福對象與功課迴向方式。</p></div>
        {availability.isSimulation && <SimulationNotice date={availability.currentDate} />}
        <div className="review-card">
          <div className="review-card-top"><img src={card.image} alt="" /><div><span className="period-badge">{card.period}</span><h2>{card.title}</h2></div></div>
          <dl className="review-list">
            <div><dt>申請人</dt><dd>{form.applicantName}</dd></div>
            <div><dt>申請對象</dt><dd>{card.id === "deceased" ? "故亡親友" : form.recipientType === "self" ? "本人" : "親友"}</dd></div>
            <div><dt>祈福對象</dt><dd>{form.recipientName}</dd></div>
            {card.id === "birthday" && <div><dt>生日祈福日期</dt><dd>依送件日所對應的農曆日期辦理，不需提供祈福對象生日。</dd></div>}
            {card.id === "exam" && form.examName.trim() && <div><dt>考試名稱</dt><dd>{form.examName}</dd></div>}
            {card.id === "deceased" && form.note.trim() && <div><dt>備註</dt><dd>{form.note}</dd></div>}
            <div>
              <dt>{card.type === "daily-chant" ? "每日功課" : "所選功課"}</dt>
              <dd>{card.type === "daily-chant"
                ? `滅定業真言 ${dailyCount} 遍／天，共 ${form.practiceDays} 天`
                : card.type === "completed-month" ? "申請前已完成：每日都有做懺悔法門，持續 1 個月"
                : <ul className="review-practice-list">{selectedPracticeOptions.map((option) => <li key={option.id}>{option.text}</li>)}</ul>}
              </dd>
            </div>
            {card.type === "daily-chant" && <div><dt>迴向方式</dt><dd>{form.dedicationMode === "self" ? "自行迴向" : "交由當家師父迴向"}</dd></div>}
            <div className="review-dedication"><dt>迴向對象</dt><dd>{getDedicationSummary(card.id, form.dedicationMode)}</dd></div>
          </dl>
        </div>
        <Notice>{availability.isSimulation ? "確認送出後僅產生 TEST 測試回條與祈福卡圖片，不保存正式紀錄。" : "確認送出後，申請會保存為「待處理」紀錄；成功受理後可下載祈福卡圖片。"}</Notice>
        {formError && <p className="form-error" role="alert">{formError}</p>}
        <div className="review-actions">
          <button className="secondary-button" type="button" onClick={() => { setReviewing(false); setFormError(""); }}>返回修改</button>
          <button className="primary-button" type="button" onClick={sendApplication} disabled={submitMutation.isPending}>{submitMutation.isPending ? "送出中…" : <>確認送出申請 <ArrowRight size={17} /></>}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="page-stack form-page">
      <BackLink href={`/portal/card/${card.id}`} children="返回卡片說明" />
      <StepMarker active={1} />
      <div className="form-heading"><Eyebrow>ONLINE APPLICATION</Eyebrow><h1>填寫祈福卡申請</h1><p>目前申請：<strong>{card.title}</strong></p></div>
      <ApplicationPeriodNotice status={availability} />
      <Notice>不需填寫聯絡方式或祈福對象生日。祈福內容與固定迴向對象依卡片規則辦理。</Notice>
      <form className="application-form" onSubmit={goToReview}>
        <section className="form-section">
          <div className="form-section-heading"><span>01</span><div><h2>申請人與祈福對象</h2><p>不蒐集電話、Email或LINE聯絡方式。</p></div></div>
          <label className="form-field"><span>申請人稱呼 <b>*</b></span><input autoComplete="name" value={form.applicantName} onChange={(event) => update("applicantName", event.target.value)} maxLength={100} placeholder="請填寫姓名或稱呼" required /></label>
          {card.id !== "deceased" && <fieldset className="form-fieldset"><legend>為誰申請？ <b>*</b></legend><div className="choice-grid">
            <label className={`choice-card${form.recipientType === "self" ? " selected" : ""}`}><input type="radio" name="recipientType" value="self" checked={form.recipientType === "self"} onChange={() => update("recipientType", "self")} /><span className="choice-mark" /><span><strong>為自己</strong><small>本人就是祈福對象</small></span></label>
            <label className={`choice-card${form.recipientType === "other" ? " selected" : ""}`}><input type="radio" name="recipientType" value="other" checked={form.recipientType === "other"} onChange={() => update("recipientType", "other")} /><span className="choice-mark" /><span><strong>代親友申請</strong><small>為其他親友祈福</small></span></label>
          </div></fieldset>}
          {card.id === "deceased" && <div className="fixed-recipient"><Flower2 size={18} /><span><strong>申請對象：故亡親友</strong><small>請在下方填寫故者稱呼。</small></span></div>}
          <label className="form-field"><span>{card.id === "deceased" ? "故亡祈福對象稱呼" : "祈福對象稱呼"} <b>*</b></span><input value={form.recipientName} onChange={(event) => update("recipientName", event.target.value)} maxLength={120} placeholder={card.id === "deceased" ? "例如：故者姓名或稱呼" : "請填寫姓名或稱呼"} required /></label>
        </section>

        {(card.id === "birthday" || card.id === "exam" || card.id === "deceased") && <section className="form-section">
          <div className="form-section-heading"><span>02</span><div><h2>卡片補充資料</h2><p>僅詢問與所選卡片相關的資訊。</p></div></div>
          {card.id === "birthday" && <div className="fixed-recipient"><CalendarDays size={18} /><span><strong>依申請日對應的農曆日期辦理</strong><small>不需填寫祈福對象生日；系統會在受理時自動換算並列於祈福卡。</small></span></div>}
          {card.id === "exam" && <label className="form-field"><span>考試名稱 <small>選填</small></span><input value={form.examName} onChange={(event) => update("examName", event.target.value)} maxLength={160} placeholder="例如：升學考試、證照考試" /></label>}
          {card.id === "deceased" && <label className="form-field"><span>申請備註 <small>選填</small></span><textarea value={form.note} onChange={(event) => update("note", event.target.value)} maxLength={2000} rows={3} placeholder="如有必要補充的資料可填寫；請勿提供身分證字號、住址等敏感資料。" /><small className="field-help">{form.note.length}/2000</small></label>}
        </section>}

        <section className="form-section">
          <div className="form-section-heading"><span>{card.id === "birthday" || card.id === "exam" || card.id === "deceased" ? "03" : "02"}</span><div><h2>{card.type === "merit-choice" ? "選擇功課" : card.type === "completed-month" ? "確認已完成功課" : "設定每日功課"}</h2><p>{card.type === "merit-choice" ? "可複選至少一項；所選功課依卡片規則迴向。" : card.type === "completed-month" ? "須在申請前已完成一個月每日修持，請如實確認。" : "依申請對象自動計算每日遍數。"}</p></div></div>
          {card.type === "merit-choice" ? <fieldset className="merit-choice-set"><legend className="visually-hidden">選擇功課，可複選至少一項</legend><div className="merit-options">
            {card.meritOptions.map((option, index) => {
              const checked = form.practiceOptionIds.includes(option.id);
              return <label className={`merit-option${checked ? " selected" : ""}`} key={option.id}>
                <input type="checkbox" name="practiceOptions" value={option.id} checked={checked} onChange={() => togglePractice(option.id)} />
                <span className="merit-option-num">{index + 1}</span><span className="merit-option-text">{option.text}</span><span className="choice-mark"><Check size={12} /></span>
              </label>;
            })}
          </div></fieldset> : card.type === "completed-month" ? <div className="completed-month-card">
            <p>每日都有做懺悔法門，持續 1 個月。</p>
            <label className="consent-check"><input type="checkbox" name="practiceCompleted" checked={form.practiceCompleted} onChange={(event) => update("practiceCompleted", event.target.checked)} /><span className="check-box"><Check size={14} /></span><span>我確認申請前已每日做懺悔法門，持續 1 個月。<b>*</b></span></label>
            <small>此處確認已完成的功課，不是申請後才開始修持的承諾。</small>
          </div> : <div className="daily-form-card">
            <div className="daily-rule"><Sparkles size={19} /><div><strong>滅定業真言 {dailyCount} 遍／天</strong><p>{form.recipientType === "self" ? "本人申請，依規定持誦 1000 遍／天。" : "代親友申請，依規定持誦 108 遍／天。"}</p></div></div>
            <label className="form-field days-field"><span>自行決定功課天數 <b>*</b></span><div className="number-with-unit"><input type="number" min={1} max={9999} step={1} inputMode="numeric" value={form.practiceDays} onChange={(event) => update("practiceDays", event.target.value)} placeholder="例如：7" required /><span>天</span></div><small className="field-help">請輸入 1 至 9999 的正整數天數。</small></label>
          </div>}
          {card.type === "daily-chant" && <fieldset className="form-fieldset dedication-choice"><legend>功課迴向方式 <b>*</b></legend><div className="choice-grid">
            <label className={`choice-card${form.dedicationMode === "self" ? " selected" : ""}`}><input type="radio" name="dedicationMode" value="self" checked={form.dedicationMode === "self"} onChange={() => update("dedicationMode", "self")} /><span className="choice-mark" /><span><strong>自行迴向</strong><small>由申請人自行迴向</small></span></label>
            <label className={`choice-card${form.dedicationMode === "officiant" ? " selected" : ""}`}><input type="radio" name="dedicationMode" value="officiant" checked={form.dedicationMode === "officiant"} onChange={() => update("dedicationMode", "officiant")} /><span className="choice-mark" /><span><strong>交由當家師父迴向</strong><small>請當家師父代為迴向</small></span></label>
          </div><small className="field-help dedication-note">迴向祈願：全球疫情、台灣地震、災難減輕化小化無。</small></fieldset>}
          {card.type !== "daily-chant" && <div className="fixed-dedication"><HeartHandshake size={17} /><span><strong>{card.type === "completed-month" ? "迴向說明" : "固定迴向對象"}</strong><small>{card.dedication}</small></span></div>}
        </section>

        <section className="consent-section">
          <div className="prayer-privacy-notice"><h3>個人資料告知</h3><dl><div><dt>資料管理單位</dt><dd>{prayerPrivacy.controller}</dd></div><div><dt>蒐集與使用目的</dt><dd>{prayerPrivacy.purpose}</dd></div><div><dt>保存期限</dt><dd>{prayerPrivacy.retention}</dd></div><div><dt>使用人員範圍</dt><dd>{prayerPrivacy.authorizedUsers}</dd></div><div><dt>查詢、更正或刪除</dt><dd>請聯絡<a href={prayerPrivacy.contactUrl} target="_blank" rel="noopener noreferrer">{prayerPrivacy.contactLabel}</a>。</dd></div></dl><p>資料透過本系統登錄及保存。若不提供必填稱呼或不同意資料使用，將無法受理申請。</p></div>
          <label className="consent-check"><input type="checkbox" checked={form.consent} onChange={(event) => update("consent", event.target.checked)} /><span className="check-box"><Check size={14} /></span><span>我同意本表所填資料用於受理、登錄及辦理所選祈福卡申請。<b>*</b></span></label>
          <p>本表不收集聯絡方式或祈福對象生日；請勿填寫身分證字號、病史或住址等非申請所需資料。</p>
        </section>

        {formError && <p className="form-error" role="alert">{formError}</p>}
        <button className="primary-button full-button submit-review" type="submit">確認申請資料 <ArrowRight size={18} /></button>
      </form>
    </div>
  );
}

function getConfirmedCardData(applicationNo: string): PrayerCardDownloadData | null {
  if (lastConfirmedCardData?.applicationNo === applicationNo) return lastConfirmedCardData;
  try {
    const raw = window.sessionStorage.getItem(CARD_SESSION_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as PrayerCardDownloadData;
    if (value.applicationNo !== applicationNo || !Array.isArray(value.practiceTexts)) return null;
    if (value.cardId === "birthday" && !value.applicationLunarMonth) {
      const match = /^農曆(閏)?([一二三四五六七八九十]+)月/.exec(value.applicationLunarDate);
      value.applicationLunarMonth = match ? `${match[1] ?? ""}${match[2]}` : "";
    }
    if (value.cardId === "birthday" && !value.applicationLunarMonth) return null;
    if (value.cardId === "birthday" && !isBirthdayTemplateId(value.birthdayTemplateId)) {
      value.birthdayTemplateId = selectRandomBirthdayTemplateId();
      try {
        window.sessionStorage.setItem(CARD_SESSION_KEY, JSON.stringify(value));
      } catch {
        // The in-memory receipt still keeps the selected template for this page.
      }
    }
    if (value.cardId === "deceased" && !isDeceasedTemplateId(value.deceasedTemplateId)) {
      value.deceasedTemplateId = selectRandomDeceasedTemplateId();
      try {
        window.sessionStorage.setItem(CARD_SESSION_KEY, JSON.stringify(value));
      } catch {
        // The in-memory receipt still keeps the selected template for this page.
      }
    }
    if (value.cardId === "repentance" && !isRepentanceTemplateId(value.repentanceTemplateId)) {
      value.repentanceTemplateId = selectRandomRepentanceTemplateId();
      try {
        window.sessionStorage.setItem(CARD_SESSION_KEY, JSON.stringify(value));
      } catch {
        // Retain the selected artwork in memory if sessionStorage is unavailable.
      }
    }
    lastConfirmedCardData = value;
    return value;
  } catch {
    return null;
  }
}

export function ApplicationSuccessPage({ applicationNo }: { applicationNo: string }) {
  const [cardData] = useState(() => getConfirmedCardData(applicationNo));
  if (!cardData) return <NotFound />;
  const card = getPrayerCard(cardData.cardId);
  if (!card) return <NotFound />;

  return (
    <div className="page-stack success-page">
      <StepMarker active={3} />
      <div className="success-seal"><Check size={33} /></div>
      <Eyebrow>{cardData.isSimulation ? "SIMULATION COMPLETE" : "APPLICATION RECEIVED"}</Eyebrow>
      <h1>{cardData.isSimulation ? "祈福卡模擬測試完成" : "祈福卡申請已受理"}</h1>
      <p className="success-lead">{cardData.isSimulation ? "測試回條與卡片已產生，未保存為正式申請紀錄。" : "感謝您發起這份善願，申請資料已保存。"}</p>
      {cardData.isSimulation && <SimulationNotice date={cardData.applicationDate} />}
      <section className="application-receipt">
        <span>申請編號</span>
        <strong>{applicationNo}</strong>
        <div><span className="pending-dot" />{cardData.isSimulation ? "測試紀錄・未存檔" : "待處理"}</div>
      </section>
      <Notice>{cardData.isSimulation ? "TEST 編號只供本次模擬測試；不會出現在正式申請清單、統計或 Excel 報表。" : <>請保存申請編號以便日後查詢；如需查詢、更正或刪除資料，請聯絡<a href={prayerPrivacy.contactUrl} target="_blank" rel="noopener noreferrer">{prayerPrivacy.contactLabel}</a>。</>}</Notice>
      <ComposedPrayerCardImage cardData={cardData} />
      <p className="download-privacy-note"><ShieldCheck size={15} />下載所需資料只暫存在此瀏覽器分頁，關閉分頁後清除。</p>
      <div className="success-note"><ShieldCheck size={17} /><p>申請資料僅供受理與辦理祈福卡申請使用。</p></div>
      <Link href="/portal" className="primary-button full-button">回到祈福卡列表 <ArrowRight size={17} /></Link>
    </div>
  );
}
