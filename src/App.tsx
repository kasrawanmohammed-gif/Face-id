import { useEffect, useMemo, useState } from "react";
import { Languages, RotateCcw } from "lucide-react";
import { AttendanceLedger } from "./components/AttendanceLedger";
import { CaptureViewport } from "./components/CaptureViewport";
import { EnrollStudentModal } from "./components/EnrollStudentModal";
import { StudentRosterSidebar } from "./components/StudentRosterSidebar";
import { TopBar } from "./components/TopBar";
import { SAMPLE_STUDENTS } from "./data/sampleStudents";
import { translations } from "./i18n";
import type {
  AttendanceLogEntry,
  Language,
  Student,
  VerificationResult,
} from "./types";
import { formatTimestamp, imageUrlToDataUrl } from "./utils/imageUtils";

const STORAGE_STUDENTS_KEY = "faceid_students_v2";
const STORAGE_LOGS_KEY = "faceid_attendance_logs_v2";
const STORAGE_LANG_KEY = "faceid_lang_v1";

function loadInitialStudents(): Student[] {
  try {
    localStorage.removeItem("faceid_students_v1");
    const raw = localStorage.getItem(STORAGE_STUDENTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Student[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Fallback to default student
  }
  return SAMPLE_STUDENTS;
}

function loadInitialLogs(): AttendanceLogEntry[] {
  try {
    localStorage.removeItem("faceid_attendance_logs_v1");
    const raw = localStorage.getItem(STORAGE_LOGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AttendanceLogEntry[];
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to empty logs
  }
  return [];
}

function loadInitialLang(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_LANG_KEY);
    if (saved === "ku" || saved === "en") return saved;
  } catch {
    // Ignore storage error
  }
  return "ku";
}

export default function App() {
  const [lang, setLang] = useState<Language>(loadInitialLang);
  const [students, setStudents] = useState<Student[]>(loadInitialStudents);
  const [logs, setLogs] = useState<AttendanceLogEntry[]>(loadInitialLogs);
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [lastResult, setLastResult] = useState<VerificationResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const t = translations[lang];

  useEffect(() => {
    document.documentElement.dir = lang === "ku" ? "rtl" : "ltr";
    document.documentElement.lang = lang === "ku" ? "ckb" : "en";
    try {
      localStorage.setItem(STORAGE_LANG_KEY, lang);
    } catch {
      // Ignore storage error
    }
  }, [lang]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_STUDENTS_KEY, JSON.stringify(students));
    } catch {
      // Ignore quota errors
    }
  }, [students]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LOGS_KEY, JSON.stringify(logs));
    } catch {
      // Ignore quota errors
    }
  }, [logs]);

  const presentByStudentId = useMemo(() => {
    const map = new Map<string, AttendanceLogEntry>();
    for (const entry of logs) {
      if (entry.studentId && entry.status === "Present" && !map.has(entry.studentId)) {
        map.set(entry.studentId, entry);
      }
    }
    return map;
  }, [logs]);

  const stats = useMemo(() => {
    const total = students.length;
    let present = 0;
    for (const s of students) {
      if (presentByStudentId.has(s.id)) {
        present += 1;
      }
    }
    const absent = Math.max(0, total - present);
    const unknown = logs.filter((l) => l.status === "Unknown").length;
    return { total, present, absent, unknown };
  }, [students, presentByStudentId, logs]);

  const handleVerifyFrame = async (frameDataUrl: string) => {
    const studentsWithPhotos = students.filter((s) => Boolean(s.avatarUrl));
    if (studentsWithPhotos.length === 0) {
      setErrorMessage(t.missingReferencePhotoAlert);
      return;
    }

    setIsVerifying(true);
    setErrorMessage(null);

    try {
      const preparedStudents = await Promise.all(
        studentsWithPhotos.map(async (s) => ({
          id: s.id,
          fullName: s.fullName,
          fullNameEn: s.fullNameEn,
          studentCode: s.studentCode,
          avatarDataUrl: await imageUrlToDataUrl(s.avatarUrl, 512),
        }))
      );

      const response = await fetch("/api/attendance/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          frameDataUrl,
          students: preparedStudents,
          language: lang,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || "Verification request failed.");
      }

      const result = data as VerificationResult;
      setLastResult(result);

      const now = new Date();
      const formattedTime = formatTimestamp(now, lang);
      const newEntries: AttendanceLogEntry[] = [];

      if (result.imageClear && result.recognizedStudents.length > 0) {
        for (const match of result.recognizedStudents) {
          if (match.certainty !== "high") continue;
          const student = students.find((s) => s.id === match.studentId);
          if (!student) continue;

          newEntries.push({
            id: `log-${Date.now()}-${student.id}`,
            studentId: student.id,
            studentName: student.fullName,
            studentNameEn: student.fullNameEn,
            studentCode: student.studentCode,
            time: formattedTime,
            status: "Present",
            certainty: "high",
            confidencePercent: match.confidencePercent,
            noteKu: match.reasonKu,
            noteEn: match.reasonEn,
          });
        }
      }

      // Log Unknown entry when unclear or unrecognized faces exist
      if (
        !result.imageClear ||
        result.recognizedStudents.length === 0 ||
        result.unknownFacesCount > 0
      ) {
        newEntries.push({
          id: `log-unknown-${Date.now()}`,
          studentId: null,
          studentName: "نەناسراو",
          studentNameEn: "Unknown",
          studentCode: null,
          time: formattedTime,
          status: "Unknown",
          certainty: "none",
          noteKu:
            result.clarityIssueKu ||
            result.messageKu ||
            "ڕووخسار نەناسرایەوە، تکایە وێنەی ڕوونتر بنێرە.",
          noteEn:
            result.clarityIssueEn ||
            result.messageEn ||
            "Unrecognized face or unclear photo; please provide a clearer image.",
        });
      }

      if (newEntries.length > 0) {
        setLogs((prev) => {
          const matchedIds = new Set(
            newEntries.filter((e) => e.studentId && e.status === "Present").map((e) => e.studentId!)
          );
          const filteredPrev = prev.filter(
            (e) => !(e.studentId && e.status === "Present" && matchedIds.has(e.studentId))
          );
          return [...newEntries, ...filteredPrev];
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to verify image.";
      setErrorMessage(msg);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleToggleStudentStatus = (student: Student) => {
    const isCurrentlyPresent = presentByStudentId.has(student.id);
    if (isCurrentlyPresent) {
      setLogs((prev) =>
        prev.filter((l) => !(l.studentId === student.id && l.status === "Present"))
      );
    } else {
      const entry: AttendanceLogEntry = {
        id: `manual-${Date.now()}-${student.id}`,
        studentId: student.id,
        studentName: student.fullName,
        studentNameEn: student.fullNameEn,
        studentCode: student.studentCode,
        time: formatTimestamp(new Date(), lang),
        status: "Present",
        certainty: "high",
        confidencePercent: 100,
        noteKu: "تۆمارکردنی دەستی لەلایەن مامۆستاوە",
        noteEn: "Manually marked Present by instructor",
      };
      setLogs((prev) => [entry, ...prev]);
    }
  };

  const handleEnrollSave = (student: Student) => {
    setStudents((prev) => {
      const exists = prev.some((s) => s.id === student.id);
      if (exists) {
        return prev.map((s) => (s.id === student.id ? student : s));
      }
      return [student, ...prev];
    });
    setErrorMessage(null);
  };

  const handleDeleteStudent = (studentId: string) => {
    setStudents((prev) => prev.filter((s) => s.id !== studentId));
    setLogs((prev) => prev.filter((l) => l.studentId !== studentId));
  };

  const handleResetSamples = () => {
    setStudents(SAMPLE_STUDENTS);
    setLogs([]);
    setLastResult(null);
    setErrorMessage(null);
  };

  const handleClearSession = () => {
    setLogs([]);
    setLastResult(null);
    setErrorMessage(null);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <TopBar
        lang={lang}
        onOpenEnroll={() => {
          setEditingStudent(null);
          setEnrollOpen(true);
        }}
      />

      <main className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-6">
        {/* Workspace Title Bar & Language Switcher */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="max-w-2xl">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {t.pageTitle}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              {t.pageSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === "ku" ? "en" : "ku"))}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Languages className="h-4 w-4 text-teal-700 shrink-0" aria-hidden="true" />
              <span>{t.switchLanguageLabel}</span>
            </button>

            <button
              type="button"
              onClick={handleClearSession}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
              <span>{t.clearSession}</span>
            </button>
          </div>
        </div>

        {/* 4-Column Summary Metric Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
            <div className="text-xs font-medium text-slate-500">{t.statTotal}</div>
            <div className="mt-1 text-2xl font-bold text-slate-900 font-mono-tabular">
              {stats.total}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
            <div className="text-xs font-medium text-emerald-700">{t.statPresent}</div>
            <div className="mt-1 text-2xl font-bold text-emerald-700 font-mono-tabular">
              {stats.present}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
            <div className="text-xs font-medium text-rose-700">{t.statAbsent}</div>
            <div className="mt-1 text-2xl font-bold text-rose-700 font-mono-tabular">
              {stats.absent}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
            <div className="text-xs font-medium text-amber-700">{t.statUnknown}</div>
            <div className="mt-1 text-2xl font-bold text-amber-700 font-mono-tabular">
              {stats.unknown}
            </div>
          </div>
        </div>

        {/* Main Workspace Split: Roster Sidebar + Scanner & Attendance Ledger */}
        <div className="flex flex-col lg:flex-row items-start gap-6">
          <StudentRosterSidebar
            lang={lang}
            students={students}
            presentByStudentId={presentByStudentId}
            onDeleteStudent={handleDeleteStudent}
            onEditStudent={(student) => {
              setEditingStudent(student);
              setEnrollOpen(true);
            }}
            onResetSamples={handleResetSamples}
          />

          <div className="w-full min-w-0 flex-1 flex flex-col gap-6">
            <CaptureViewport
              lang={lang}
              students={students}
              isVerifying={isVerifying}
              lastResult={lastResult}
              errorMessage={errorMessage}
              onVerifyFrame={handleVerifyFrame}
            />

            <AttendanceLedger
              lang={lang}
              students={students}
              logs={logs}
              onToggleStudentStatus={handleToggleStudentStatus}
            />
          </div>
        </div>
      </main>

      <EnrollStudentModal
        lang={lang}
        isOpen={enrollOpen}
        editingStudent={editingStudent}
        onClose={() => {
          setEnrollOpen(false);
          setEditingStudent(null);
        }}
        onSave={handleEnrollSave}
      />
    </div>
  );
}
