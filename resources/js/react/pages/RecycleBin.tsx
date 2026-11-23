import { useState, useEffect, useCallback } from "react";
import { useToast } from "../contexts/ToastContext";
import { useI18n } from "../contexts/I18nContext";
import { Button, Card } from "../components/ui";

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

type DeletedItem = {
  id: number;
  type: string;
  name: string;
  deleted_at: string;
  data: any;
};

type TableMeta = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

const TYPE_LABELS: Record<string, { fa: string; ps: string; en: string }> = {
  users: { fa: "کاربر / User", ps: "کاروونکی / User", en: "User" },
  companies: { fa: "شرکت / Company", ps: "شرکت / Company", en: "Company" },
  contracts: { fa: "قرارداد / Contract", ps: "قرارداد / Contract", en: "Contract" },
  orders: { fa: "سفارش / Order", ps: "سفارش / Order", en: "Order" },
  vendors: { fa: "فروشنده / Vendor", ps: "وېنډر / Vendor", en: "Vendor" },
  'inventory-items': { fa: "موجودی انبار / Inventory", ps: "موجودی انبار / Inventory", en: "Inventory" },
  'office-categories': { fa: "دسته‌بندی دفتر / Office Category", ps: "دسته دفتر / Office Category", en: "Office Category" },
  offices: { fa: "دفتر / Office", ps: "دفتر / Office", en: "Office" },
  'inventory-locations': { fa: "مکان انبار / Inventory Location", ps: "مکان انبار / Inventory Location", en: "Inventory Location" },
  'rfq-form': { fa: "فرم درخواست قیمت / RFQ Form", ps: "فرم درخواست قیمت / RFQ Form", en: "RFQ Form" },
  'm2-form': { fa: "فرم م-2 / M2 Form", ps: "فرم م-2 / M2 Form", en: "M2 Form" },
  'evaluation-form': { fa: "فرم ارزیابی / Evaluation Form", ps: "فرم ارزیابی / Evaluation Form", en: "Evaluation Form" },
  'm3-form': { fa: "فرم م-3 / M3 Form", ps: "فرم م-3 / M3 Form", en: "M3 Form" },
  'm3h-form': { fa: "فرم م-3(ه) / M3(H) Form", ps: "فرم م-3(ه) / M3(H) Form", en: "M3(H) Form" },
};

const TYPE_ICONS: Record<string, string> = {
  users: "👤",
  companies: "🏢",
  contracts: "📑",
  orders: "📦",
  vendors: "🤝",
  'inventory-items': "📦",
  'office-categories': "📁",
  offices: "🏢",
  'inventory-locations': "📍",
  'rfq-form': "📋",
  'm2-form': "📝",
  'evaluation-form': "📊",
  'm3-form': "📄",
  'm3h-form': "📄",
};

const TYPE_OPTIONS = [
  { value: "all", en: "All Types", fa: "همه انواع", ps: "ټول ډولونه" },
  ...Object.keys(TYPE_LABELS).map((value) => ({
    value,
    en: TYPE_LABELS[value].en,
    fa: TYPE_LABELS[value].fa,
    ps: TYPE_LABELS[value].ps,
  })),
];

export default function RecycleBin() {
  const { toast } = useToast();
  const { lang } = useI18n();
  const [selectedType, setSelectedType] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<DeletedItem[]>([]);
  const [meta, setMeta] = useState<TableMeta>({ page: 1, pageSize: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(false);

  const fetchDeletedItems = useCallback(async (targetPage = page, type = selectedType, q = search) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(targetPage),
        pageSize: "10",
        type,
      });
      if (q.trim()) params.set("q", q.trim());
      const body = await api(`/recycle-bin?${params.toString()}`);
      setItems(Array.isArray(body?.data) ? body.data : []);
      if (body?.meta) setMeta(body.meta);
    } catch (error) {
      console.error("Failed to load recycle bin:", error);
      toast("Failed to load recycle bin", "error");
    } finally {
      setLoading(false);
    }
  }, [page, selectedType, search, toast]);

  useEffect(() => {
    fetchDeletedItems(1);
    setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedType, search]);

  useEffect(() => {
    fetchDeletedItems(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const handleRestore = async (item: DeletedItem) => {
    try {
      await api(`/recycle-bin/restore/${item.type}/${item.id}`, { method: "POST" });
      toast(`${item.name} restored successfully`, "success");
      await fetchDeletedItems(page);
    } catch (error) {
      toast(`Failed to restore ${item.name}`, "error");
    }
  };

  const handlePermanentDelete = async (item: DeletedItem) => {
    if (confirm(`Are you sure you want to permanently delete ${item.name}? This action cannot be undone.`)) {
      try {
        await api(`/recycle-bin/force-delete/${item.type}/${item.id}`, { method: "DELETE" });
        toast(`${item.name} permanently deleted`, "success");
        await fetchDeletedItems(page);
      } catch (error) {
        toast(`Failed to permanently delete ${item.name}`, "error");
      }
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex justify-between items-center flex-wrap gap-3">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{lang === "en" ? "Recycle Bin" : lang === "ps" ? "سطل زباله" : "سطل زباله"}</h1>
        <div className="flex gap-2 flex-wrap">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lang === "en" ? "Search..." : lang === "ps" ? "لټون..." : "جستجو..."}
            className="px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm"
          />
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="px-4 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            {TYPE_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>{opt[lang] || opt.en}</option>
            ))}
          </select>
          <Button
            size="sm"
            onClick={() => fetchDeletedItems(page)}
            disabled={loading}
          >
            🔄 {lang === "en" ? "Refresh" : lang === "ps" ? "تازه کول" : "تازه کردن"}
          </Button>
        </div>
      </div>

      {loading ? (
        <Card className="p-12 text-center">
          <p className="text-slate-600 dark:text-slate-400">Loading...</p>
        </Card>
      ) : items.length === 0 ? (
        <Card className="p-12 text-center">
          <div className="text-6xl mb-4">🗑️</div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 mb-2">{lang === "en" ? "Recycle bin is empty" : lang === "ps" ? "سطل زباله خالی دی" : "سطل زباله خالی است"}</h2>
          <p className="text-slate-600 dark:text-slate-400">{lang === "en" ? "The recycle bin is empty" : lang === "ps" ? "سطل زباله خالی دی" : "سطل زباله خالی است"}</p>
        </Card>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <Card key={`${item.type}-${item.id}`} className="p-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-4 flex-1">
                  <div className="text-3xl">{TYPE_ICONS[item.type] || "📄"}</div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="px-2 py-0.5 text-xs font-medium bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-400 rounded">
                        {TYPE_LABELS[item.type]?.[lang] || item.type}
                      </span>
                      <h3 className="font-bold text-slate-900 dark:text-slate-100">{item.name}</h3>
                    </div>
                    <div className="text-sm text-slate-600 dark:text-slate-400">
                      <span>{lang === "en" ? `Deleted on: ${new Date(item.deleted_at).toLocaleDateString()}` : lang === "ps" ? `حذف شو: ${new Date(item.deleted_at).toLocaleDateString()}` : `حذف شده در: ${new Date(item.deleted_at).toLocaleDateString()}`}</span>
                    </div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => handleRestore(item)}
                    className="text-green-600 hover:text-green-700"
                  >
                    {lang === "en" ? "Restore" : lang === "ps" ? "بیا رغول" : "بازیابی"}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handlePermanentDelete(item)}
                    className="text-red-600 hover:text-red-700"
                  >
                    {lang === "en" ? "Delete Permanently" : lang === "ps" ? "دایمي حذف" : "حذف دائمی"}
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
              {lang === "en" ? "Next" : "بعدی"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
