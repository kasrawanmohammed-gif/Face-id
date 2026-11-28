import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Search,
  Table2,
  XCircle,
} from "lucide-react";
import { formatStatusLabel, translations } from "../i18n";
import type { AttendanceLogEntry, AttendanceStatus, Language, Student } from "../types";

interface AttendanceLedgerProps {
  lang: Language;
  students: Student[];
  logs: AttendanceLogEntry[];
  onToggleStudentStatus: (student: Student) => void;
}

export function AttendanceLedger({
  lang,
  students,
  logs,
  onToggleStudentStatus,
}: AttendanceLedgerProps) {
  const t = translations[lang];
  const [outputMode, setOutputMode] = useState<"table" | "json">("table");
  const [filter, setFilter] = useState<"all" | AttendanceStatus>("all");
  const [search, setSearch] = useState("");
  const [copied, setCopied] = useState(false);

  // Build unified roll rows:
  // 1) Every registered student (latest Present record if matched, else Absent)
  // 2) Every Unknown scan event recorded in logs
  const unifiedRows = useMemo(() => {
    const latestByStudent = new Map<string, AttendanceLogEntry>();
    const unknownLogs: AttendanceLogEntry[] = [];

    for (const entry of logs) {
      if (entry.status === "Unknown" || !entry.studentId) {
        unknownLogs.push(entry);
      } else if (!latestByStudent.has(entry.studentId)) {
        latestByStudent.set(entry.studentId, entry);
      }
    }

    const rosterRows: AttendanceLogEntry[] = students.map((student) => {
      const existing = latestByStudent.get(student.id);
      if (existing) return existing;
      return {
        id: `absent-${student.id}`,
        studentId: student.id,
        studentName: student.fullName,
        studentNameEn: student.fullNameEn,
        studentCode: student.studentCode,
        time: t.notRecordedYet,
        status: "Absent",
        certainty: "none",
      };
    });

    return [...unknownLogs, ...rosterRows];
  }, [students, logs, t.notRecordedYet]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return unifiedRows.filter((row) => {
      if (filter !== "all" && row.status !== filter) return false;
      if (!q) return true;
      return (
        row.studentName.toLowerCase().includes(q) ||
        row.studentNameEn.toLowerCase().includes(q) ||
        (row.studentCode ?? "").toLowerCase().includes(q)
      );
    });
  }, [unifiedRows, filter, search]);

  const structuredJsonData = useMemo(() => {
    return filteredRows.map((row) => ({
      studentName:
        row.status === "Unknown"
          ? lang === "ku"
            ? "نەناسراو"
            : "Unknown"
          : lang === "ku"
            ? row.studentName
            : row.studentNameEn || row.studentName,
      studentCode: row.studentCode ?? null,
      time: row.time,
      status: formatStatusLabel(row.status, lang),
      certainty: row.certainty,
      ...(row.confidencePercent !== undefined
        ? { confidencePercent: row.confidencePercent }
        : {}),
      ...(row.noteKu || row.noteEn
        ? { note: lang === "ku" ? row.noteKu : row.noteEn }
        : {}),
    }));
  }, [filteredRows, lang]);

  const jsonString = useMemo(
    () => JSON.stringify(structuredJsonData, null, 2),
    [structuredJsonData]
  );

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(jsonString);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([jsonString], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadCsv = () => {
    const header = ["Student Name", "Student Code", "Time", "Status", "Certainty"];
    const lines = [
      header.join(","),
      ...structuredJsonData.map((r) =>
        [
          `"${String(r.studentName).replace(/"/g, '""')}"`,
          `"${String(r.studentCode ?? "").replace(/"/g, '""')}"`,
          `"${String(r.time).replace(/"/g, '""')}"`,
          `"${String(r.status).replace(/"/g, '""')}"`,
          `"${String(r.certainty).replace(/"/g, '""')}"`,
        ].join(",")
      ),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      id="ledger"
      className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-base sm:text-lg font-semibold text-slate-900">
          {t.ledgerTitle}
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          {/* Table vs JSON Switcher */}
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setOutputMode("table")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                outputMode === "table"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Table2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t.viewTable}</span>
            </button>
            <button
              type="button"
              onClick={() => setOutputMode("json")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                outputMode === "json"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Code2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t.viewJson}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t.downloadJson}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t.downloadCsv}</span>
          </button>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(["all", "Present", "Absent", "Unknown"] as const).map((tab) => {
            const label =
              tab === "all"
                ? t.filterAll
                : tab === "Present"
                  ? t.filterPresent
                  : tab === "Absent"
                    ? t.filterAbsent
                    : t.filterUnknown;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === tab
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute top-1/2 -translate-y-1/2 start-3 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.rosterSearchPlaceholder}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 ps-9 pe-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {outputMode === "table" ? (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-sm text-start border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4 text-start whitespace-nowrap">{t.colStudent}</th>
                <th className="py-2.5 px-4 text-start whitespace-nowrap">{t.colCode}</th>
                <th className="py-2.5 px-4 text-start whitespace-nowrap">{t.colTime}</th>
                <th className="py-2.5 px-4 text-start whitespace-nowrap">{t.colStatus}</th>
                <th className="py-2.5 px-4 text-start whitespace-nowrap">{t.colCertainty}</th>
                <th className="py-2.5 px-4 text-end whitespace-nowrap">{t.colAction}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
                    {t.noRecordsMatch}
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const student = row.studentId
                    ? students.find((s) => s.id === row.studentId)
                    : undefined;
                  const displayName =
                    row.status === "Unknown"
                      ? t.unknownPersonLabel
                      : lang === "ku"
                        ? row.studentName
                        : row.studentNameEn || row.studentName;

                  const certaintyText =
                    row.certainty === "high"
                      ? `${t.certaintyHigh}${row.confidencePercent ? ` (${row.confidencePercent}%)` : ""}`
                      : row.status === "Unknown"
                        ? (lang === "ku" ? row.noteKu : row.noteEn) || t.certaintyNone
                        : "—";

                  return (
                    <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {displayName}
                      </td>
                      <td className="py-2.5 px-4 font-mono-tabular text-xs text-slate-600 whitespace-nowrap">
                        {row.studentCode ?? "—"}
                      </td>
                      <td className="py-2.5 px-4 font-mono-tabular text-xs text-slate-600 whitespace-nowrap">
                        {row.time}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        {row.status === "Present" ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{formatStatusLabel("Present", lang)}</span>
                          </span>
                        ) : row.status === "Absent" ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-rose-700">
                            <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{formatStatusLabel("Absent", lang)}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 font-medium text-amber-700">
                            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{formatStatusLabel("Unknown", lang)}</span>
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-600 max-w-xs truncate">
                        {certaintyText}
                      </td>
                      <td className="py-2.5 px-4 text-end whitespace-nowrap">
                        {student ? (
                          <button
                            type="button"
                            onClick={() => onToggleStudentStatus(student)}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                          >
                            {row.status === "Present" ? t.markAbsent : t.markPresent}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative rounded-lg border border-slate-200 bg-slate-950 text-slate-100">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
            <span className="font-mono-tabular text-xs text-slate-400">
              attendance-output.json · {structuredJsonData.length}{" "}
              {lang === "ku" ? "تۆمار" : "records"}
            </span>
            <button
              type="button"
              onClick={handleCopyJson}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  <span>{t.copiedJson}</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.copyJson}</span>
                </>
              )}
            </button>
          </div>
          <pre
            dir="ltr"
            className="max-h-[420px] overflow-auto p-4 text-xs leading-relaxed font-mono-tabular text-emerald-300 text-left"
          >
            {jsonString}
          </pre>
        </div>
      )}
    </section>
  );
}
