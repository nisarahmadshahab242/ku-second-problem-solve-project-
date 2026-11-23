import { useState, useEffect, useCallback } from "react";
import { useToast } from "../../contexts/ToastContext";
import { useI18n } from "../../contexts/I18nContext";
import { Button, Card, Badge, EmptyState, Modal } from "../../components/ui";

const API_URL = "/api/v1";
const TOKEN_KEY = "pms_access_token";

const api = async (path: string, init: RequestInit = {}): Promise<any> => {
  const token = sessionStorage.getItem(TOKEN_KEY);
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(init.headers as Record<string, string> || {})
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init.body && !(init.body instanceof FormData)) headers["Content-Type"] = "application/json";

  const res = await fetch(`${API_URL}${path}`, { ...init, headers });
  if (res.status === 204) return null;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.error?.message || `API request failed: ${res.status}`);
  }
  return body;
};

type SavedForm = {
  id: number;
  source: string;
  type: string;
  form_type?: string;
  type_label: string;
  number: string;
  title: string;
  date: string | null;
  status: string;
  created_by: string;
  created_at: string;
};

type TableMeta = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

const TYPE_ICONS: Record<string, string> = {
  rfq: "📋",
  cash_po: "💰",
  purchase_order: "📑",
  custom: "🧩",
};

const TYPE_OPTIONS = [
  { value: "all", en: "All Types", fa: "همه انواع", ps: "ټول ډولونه" },
  { value: "rfq", en: "RFQ", fa: "RFQ", ps: "RFQ" },
  { value: "cash_po", en: "م-2 Cash PO", fa: "م-2 امر خریداری", ps: "م-2 امر خریداری" },
  { value: "purchase_order", en: "م-3 Purchase Order", fa: "م-3 امر خریداری", ps: "م-3 امر خریداری" },
  { value: "custom", en: "Custom Forms", fa: "فرم‌های سفارشی", ps: "دودیز فورمونه" },
];

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-slate-100 text-slate-700",
  submitted: "bg-blue-100 text-blue-700",
  published: "bg-green-100 text-green-700",
  under_review: "bg-yellow-100 text-yellow-700",
  approved: "bg-green-100 text-green-700",
  rejected: "bg-red-100 text-red-700",
  cancelled: "bg-red-100 text-red-700",
  closed: "bg-slate-100 text-slate-700",
};

const STATUS_LABELS: Record<string, { fa: string; ps: string; en: string }> = {
  draft: { fa: "پیش‌نویس", ps: "پیش‌نویس", en: "Draft" },
  submitted: { fa: "ارسال شده", ps: "ارسال شده", en: "Submitted" },
  published: { fa: "منتشر شده", ps: "منتشر شده", en: "Published" },
  under_review: { fa: "در حال بررسی", ps: "در حال بررسی", en: "Under Review" },
  approved: { fa: "تایید شده", ps: "تایید شده", en: "Approved" },
  rejected: { fa: "رد شده", ps: "رد شده", en: "Rejected" },
  cancelled: { fa: "لغو شده", ps: "لغو شده", en: "Cancelled" },
  closed: { fa: "بسته شده", ps: "بسته شده", en: "Closed" },
};

const STATUS_OPTIONS = Object.keys(STATUS_LABELS);

export default function SavedForms() {
  const { toast } = useToast();
  const { lang } = useI18n();
  const [forms, setForms] = useState<SavedForm[]>([]);
  const [meta, setMeta] = useState<TableMeta>({ page: 1, pageSize: 10, total: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [selectedForm, setSelectedForm] = useState<any>(null);
  const [showModal, setShowModal] = useState(false);

  const fetchForms = useCallback(async (targetPage = page) => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: String(targetPage),
        pageSize: "10",
      });
      if (search.trim()) params.set("q", search.trim());
      if (filterType !== "all") params.set("type", filterType);
      if (filterStatus !== "all") params.set("status", filterStatus);

      const body = await api(`/procurement-workflow/all-saved-forms?${params.toString()}`);
      const data = Array.isArray(body?.data) ? body.data : [];
      setForms(data);
      if (body?.meta) setMeta(body.meta);
    } catch (error) {
      toast('Failed to load saved forms', 'error');
      console.error(error);
    } finally {
      setLoading(false);
    }
  }, [page, search, filterType, filterStatus, toast]);

  useEffect(() => {
    fetchForms(1);
    setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, filterType, filterStatus]);

  useEffect(() => {
    fetchForms(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const handleViewForm = async (form: SavedForm) => {
    try {
      if (form.source === "custom" || form.type === "custom" || (form.form_type && form.type !== "custom")) {
        const formData = await api(`/procurement-workflow/custom-forms/${form.id}`);
        setSelectedForm(formData?.data ?? formData);
        setShowModal(true);
      } else {
        toast(`Viewing ${form.type_label}`, 'info');
      }
    } catch (error) {
      toast('Failed to load form details', 'error');
      console.error(error);
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {lang === "en" ? "Saved Procurement Forms" : lang === "ps" ? "ذخیره شوی فورم‌های تدارکاتی" : "فرم‌های تدارکاتی ذخیره شده"}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === "en" ? `${meta.total} saved forms` : lang === "ps" ? `${meta.total} ذخیره شوی فورمونه` : `${meta.total} فرم ذخیره شده`}
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lang === "en" ? "Search..." : lang === "ps" ? "لټون..." : "جستجو..."}
            className="px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm"
          />
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm"
          >
            {TYPE_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>{opt[lang] || opt.en}</option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm"
          >
            <option value="all">{lang === "en" ? "All Status" : lang === "ps" ? "ټول حالتونه" : "همه وضعیت‌ها"}</option>
            {STATUS_OPTIONS.map(status => (
              <option key={status} value={status}>{STATUS_LABELS[status]?.[lang] || status}</option>
            ))}
          </select>
          <Button
            size="sm"
            onClick={() => fetchForms(page)}
            disabled={loading}
          >
            🔄 {lang === "en" ? "Refresh" : lang === "ps" ? "تازه کول" : "تازه کردن"}
          </Button>
        </div>
      </Card>

      {loading ? (
        <Card className="p-12 text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-600 mx-auto mb-4"></div>
          <p className="text-slate-600 dark:text-slate-400">{lang === "en" ? "Loading..." : lang === "ps" ? "در حال بارگذاری..." : "در حال بارگذاری..."}</p>
        </Card>
      ) : forms.length === 0 ? (
        <Card className="p-12 text-center">
          <EmptyState
            icon="📄"
            title={lang === "en" ? "No saved forms" : lang === "ps" ? "هیڅ ذخیره شوی فورم نشته" : "هیچ فرم ذخیره شده‌ای وجود ندارد"}
          />
        </Card>
      ) : (
        <div className="grid gap-4">
          {forms.map((form) => (
            <Card key={`${form.source}-${form.type}-${form.id}`} className="p-4 hover:shadow-md transition-shadow">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-4 flex-1">
                  <div className="text-3xl">{TYPE_ICONS[form.type] || TYPE_ICONS.custom}</div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className="px-2 py-0.5 text-xs font-medium bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-400 rounded">
                        {form.type_label}
                      </span>
                      <Badge tone={STATUS_COLORS[form.status] as any || "bg-slate-100 text-slate-700"}>
                        {STATUS_LABELS[form.status]?.[lang] || form.status}
                      </Badge>
                    </div>
                    <h3 className="font-bold text-slate-900 dark:text-slate-100 mb-1">{form.title}</h3>
                    <div className="text-sm text-slate-600 dark:text-slate-400 flex flex-wrap gap-x-4 gap-y-1">
                      <span>{lang === "en" ? `Number: ${form.number}` : lang === "ps" ? `نمبر: ${form.number}` : `شماره: ${form.number}`}</span>
                      {form.date && <span>{lang === "en" ? `Date: ${new Date(form.date).toLocaleDateString()}` : lang === "ps" ? `ناریخ: ${new Date(form.date).toLocaleDateString()}` : `تاریخ: ${new Date(form.date).toLocaleDateString()}`}</span>}
                      <span>{lang === "en" ? `By: ${form.created_by}` : lang === "ps" ? `لخوا: ${form.created_by}` : `توسط: ${form.created_by}`}</span>
                      <span>{lang === "en" ? `Created: ${new Date(form.created_at).toLocaleDateString()}` : lang === "ps" ? `جوړ شو: ${new Date(form.created_at).toLocaleDateString()}` : `ایجاد شده: ${new Date(form.created_at).toLocaleDateString()}`}</span>
                    </div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => handleViewForm(form)}
                  >
                    {lang === "en" ? "View" : lang === "ps" ? "لیدل" : "مشاهده"}
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination */}
      {meta.totalPages > 1 && (
        <div className="flex items-center justify-between mt-4 px-2">
          <div className="text-sm text-slate-600 dark:text-slate-400">
            {lang === "en"
              ? `Page ${meta.page} of ${meta.totalPages} - Total ${meta.total}`
              : lang === "ps"
                ? `پاڼه ${meta.page} له ${meta.totalPages} - ټول ${meta.total}`
                : `صفحه ${meta.page} از ${meta.totalPages} - مجموع ${meta.total}`}
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setPage(Math.max(1, page - 1))}
              disabled={page === 1 || loading}
            >
              {lang === "en" ? "Previous" : lang === "ps" ? "مخکینی" : "قبلی"}
            </Button>
            {Array.from({ length: Math.min(meta.totalPages, 10) }, (_, i) => {
              const p = meta.totalPages <= 10 ? i + 1 : Math.min(Math.max(page - 4, 1) + i, meta.totalPages);
              return (
                <button
                  key={p}
                  onClick={() => setPage(p)}
                  className={`px-3 py-1 text-sm rounded transition-colors ${
                    p === page
                      ? "bg-brand-600 text-white"
                      : "bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-300"
                  }`}
                >
                  {p}
                </button>
              );
            })}
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setPage(Math.min(meta.totalPages, page + 1))}
              disabled={page === meta.totalPages || loading}
            >
              {lang === "en" ? "Next" : lang === "ps" ? "بل afterward" : "بعدی"}
            </Button>
          </div>
        </div>
      )}

      {/* Modal to view saved form details */}
      {showModal && selectedForm && (
        <Modal
          open={showModal}
          onClose={() => setShowModal(false)}
          title={selectedForm.title || 'Form Details'}
          size="lg"
          footer={
            <Button variant="secondary" onClick={() => setShowModal(false)}>
              {lang === "en" ? "Close" : lang === "ps" ? "بستن" : "بستن"}
            </Button>
          }
        >
          <div className="space-y-4">
            <div className="bg-slate-50 dark:bg-slate-800 p-4 rounded-lg">
              <h3 className="font-semibold mb-2">{lang === "en" ? "Form Type" : lang === "ps" ? "ډول فورم" : "نوع فرم"}</h3>
              <p className="text-slate-600 dark:text-slate-400">{selectedForm.form_type}</p>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800 p-4 rounded-lg">
              <h3 className="font-semibold mb-2">{lang === "en" ? "Status" : lang === "ps" ? "حالت" : "وضعیت"}</h3>
              <p className="text-slate-600 dark:text-slate-400">{selectedForm.status}</p>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800 p-4 rounded-lg">
              <h3 className="font-semibold mb-2">{lang === "en" ? "Form Data" : lang === "ps" ? "دیتا فورم" : "داده‌های فرم"}</h3>
              <pre className="text-xs text-slate-600 dark:text-slate-400 overflow-auto max-h-96">
                {JSON.stringify(typeof selectedForm.form_data === "string" ? JSON.parse(selectedForm.form_data) : selectedForm.form_data, null, 2)}
              </pre>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
