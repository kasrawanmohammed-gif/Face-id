import { useState } from "react";
import { Camera, CheckCircle2, RotateCcw, Search, Trash2, User, XCircle } from "lucide-react";
import { translations } from "../i18n";
import type { AttendanceLogEntry, Language, Student } from "../types";

interface StudentRosterSidebarProps {
  lang: Language;
  students: Student[];
  presentByStudentId: Map<string, AttendanceLogEntry>;
  onDeleteStudent: (studentId: string) => void;
  onEditStudent: (student: Student) => void;
  onResetSamples: () => void;
}

export function StudentRosterSidebar({
  lang,
  students,
  presentByStudentId,
  onDeleteStudent,
  onEditStudent,
  onResetSamples,
}: StudentRosterSidebarProps) {
  const t = translations[lang];
  const [query, setQuery] = useState("");
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const filtered = students.filter((s) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      s.fullName.toLowerCase().includes(q) ||
      s.fullNameEn.toLowerCase().includes(q) ||
      s.studentCode.toLowerCase().includes(q) ||
      s.department.toLowerCase().includes(q) ||
      s.departmentEn.toLowerCase().includes(q)
    );
  });

  return (
    <aside
      id="roster"
      className="w-full lg:w-[300px] shrink-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col gap-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-900 truncate">
            {t.rosterTitle}
          </h2>
          <p className="text-xs text-slate-500 tabular-nums">
            {students.length}{" "}
            {lang === "ku" ? "قوتابی تۆمارکراو" : "registered"}
          </p>
        </div>
        <button
          type="button"
          onClick={onResetSamples}
          title={t.resetSamples}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t.resetSamples}</span>
        </button>
      </div>

      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 -translate-y-1/2 start-3 h-4 w-4 text-slate-400"
          aria-hidden="true"
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.rosterSearchPlaceholder}
          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 ps-9 pe-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
        />
      </div>

      <div className="flex flex-col divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500">
            {t.rosterEmpty}
          </div>
        ) : (
          filtered.map((student) => {
            const presentRecord = presentByStudentId.get(student.id);
            const isPresent = Boolean(presentRecord);
            const displayName =
              lang === "ku" ? student.fullName : student.fullNameEn || student.fullName;
            const displayDept =
              lang === "ku" ? student.department : student.departmentEn || student.department;
            const imgFailed = failedImages[student.id];
            const hasPhoto = Boolean(student.avatarUrl) && !imgFailed;

            return (
              <div
                key={student.id}
                className="flex items-center gap-3 py-3 first:pt-1 last:pb-1 group"
              >
                <button
                  type="button"
                  onClick={() => onEditStudent(student)}
                  title={hasPhoto ? t.updateFacePhoto : t.addFacePhoto}
                  className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center hover:border-teal-600 transition-colors cursor-pointer"
                >
                  {!hasPhoto ? (
                    <User className="h-5 w-5 text-slate-400" aria-hidden="true" />
                  ) : (
                    <img
                      src={student.avatarUrl}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [student.id]: true }))
                      }
                      className="h-full w-full object-cover"
                    />
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-slate-900 truncate">
                    {displayName}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 truncate">
                    <span className="font-mono-tabular">{student.studentCode}</span>
                    {displayDept ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{displayDept}</span>
                      </>
                    ) : null}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                    {isPresent ? (
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{lang === "ku" ? "هاتوو" : "Present"}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <XCircle className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                        <span>{lang === "ku" ? "نەهاتوو" : "Absent"}</span>
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => onEditStudent(student)}
                      className={`inline-flex items-center gap-1 font-medium transition-colors cursor-pointer ${
                        hasPhoto
                          ? "text-slate-500 hover:text-teal-700"
                          : "text-teal-700 hover:text-teal-800 underline underline-offset-2"
                      }`}
                    >
                      <Camera className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>{hasPhoto ? t.updateFacePhoto : t.addFacePhoto}</span>
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onDeleteStudent(student.id)}
                  aria-label={`${t.deleteStudent} ${displayName}`}
                  title={t.deleteStudent}
                  className="rounded-md p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors shrink-0 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
