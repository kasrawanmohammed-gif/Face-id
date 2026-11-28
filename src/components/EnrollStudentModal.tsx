import { useEffect, useRef, useState } from "react";
import { Camera, Upload, User, X } from "lucide-react";
import { translations } from "../i18n";
import type { Language, Student } from "../types";
import { captureVideoFrame, fileToDataUrl } from "../utils/imageUtils";

interface EnrollStudentModalProps {
  lang: Language;
  isOpen: boolean;
  editingStudent?: Student | null;
  onClose: () => void;
  onSave: (student: Student) => void;
}

export function EnrollStudentModal({
  lang,
  isOpen,
  editingStudent,
  onClose,
  onSave,
}: EnrollStudentModalProps) {
  const t = translations[lang];
  const [fullName, setFullName] = useState("");
  const [fullNameEn, setFullNameEn] = useState("");
  const [studentCode, setStudentCode] = useState("");
  const [department, setDepartment] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [camActive, setCamActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCam = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCamActive(false);
  };

  useEffect(() => {
    if (isOpen) {
      if (editingStudent) {
        setFullName(editingStudent.fullName);
        setFullNameEn(editingStudent.fullNameEn);
        setStudentCode(editingStudent.studentCode);
        setDepartment(editingStudent.department);
        setAvatarUrl(editingStudent.avatarUrl);
      } else {
        setFullName("");
        setFullNameEn("");
        setStudentCode("");
        setDepartment("");
        setAvatarUrl("");
      }
      setError(null);
    } else {
      stopCam();
      setError(null);
    }
  }, [isOpen, editingStudent]);

  if (!isOpen) return null;

  const startCam = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 640 } },
        audio: false,
      });
      streamRef.current = stream;
      setCamActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setError(t.cameraErrorPermission);
    }
  };

  const snapPhoto = () => {
    if (!videoRef.current) return;
    const dataUrl = captureVideoFrame(videoRef.current, 640);
    setAvatarUrl(dataUrl);
    stopCam();
  };

  const handleFile = async (file: File | undefined) => {
    if (!file || !file.type.startsWith("image/")) return;
    const dataUrl = await fileToDataUrl(file, 640);
    setAvatarUrl(dataUrl);
    stopCam();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = fullName.trim();
    const trimmedCode = studentCode.trim();
    if (!trimmedName || !trimmedCode || !avatarUrl) {
      setError(t.enrollValidationError);
      return;
    }

    const savedStudent: Student = {
      id: editingStudent ? editingStudent.id : `stu-${Date.now()}`,
      fullName: trimmedName,
      fullNameEn: fullNameEn.trim() || trimmedName,
      studentCode: trimmedCode,
      department: department.trim() || (lang === "ku" ? "گشتی" : "General"),
      departmentEn: editingStudent?.departmentEn || department.trim() || "General",
      avatarUrl,
      createdAt: editingStudent ? editingStudent.createdAt : new Date().toISOString(),
    };

    onSave(savedStudent);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="enroll-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 id="enroll-modal-title" className="text-base font-semibold text-slate-900">
            {editingStudent ? t.editModalTitle : t.enrollModalTitle}
          </h2>
          <button
            type="button"
            onClick={() => {
              stopCam();
              onClose();
            }}
            aria-label={t.enrollCancel}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.enrollNameKu} *
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={lang === "ku" ? "نموونە: هێمن سەردار" : "e.g. Hemn Sardar"}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.enrollNameEn}
              </label>
              <input
                type="text"
                dir="ltr"
                value={fullNameEn}
                onChange={(e) => setFullNameEn(e.target.value)}
                placeholder="e.g. Hemn Sardar"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.enrollCode} *
              </label>
              <input
                type="text"
                dir="ltr"
                value={studentCode}
                onChange={(e) => setStudentCode(e.target.value)}
                placeholder="CS-2026-099"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-tabular text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.enrollDept}
              </label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder={lang === "ku" ? "زانستی کۆمپیوتەر" : "Computer Science"}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-2">
              {t.enrollPhoto} *
            </label>
            <div className="flex flex-col sm:flex-row items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="h-28 w-28 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white flex items-center justify-center">
                {camActive ? (
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="h-full w-full object-cover"
                  />
                ) : avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt="Reference preview"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <User className="h-10 w-10 text-slate-300" aria-hidden="true" />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {camActive ? (
                  <button
                    type="button"
                    onClick={snapPhoto}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-xs font-medium text-white hover:bg-teal-800 cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.enrollSnap}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startCam}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.enrollUseCam}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.enrollUpload}</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleFile(e.target.files?.[0])}
                />
              </div>
            </div>
          </div>

          {error ? <p className="text-xs font-medium text-rose-600">{error}</p> : null}

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => {
                stopCam();
                onClose();
              }}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {t.enrollCancel}
            </button>
            <button
              type="submit"
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 cursor-pointer"
            >
              {t.enrollSave}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
