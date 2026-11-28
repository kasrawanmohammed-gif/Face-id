import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Loader2,
  ScanFace,
  Upload,
  X,
} from "lucide-react";
import { UNKNOWN_TEST_IMAGE_URL } from "../data/sampleStudents";
import { translations } from "../i18n";
import type { Language, Student, VerificationResult } from "../types";
import { captureVideoFrame, fileToDataUrl, imageUrlToDataUrl } from "../utils/imageUtils";

interface CaptureViewportProps {
  lang: Language;
  students: Student[];
  isVerifying: boolean;
  lastResult: VerificationResult | null;
  errorMessage: string | null;
  onVerifyFrame: (frameDataUrl: string) => Promise<void>;
}

export function CaptureViewport({
  lang,
  students,
  isVerifying,
  lastResult,
  errorMessage,
  onVerifyFrame,
}: CaptureViewportProps) {
  const t = translations[lang];
  const [inputMode, setInputMode] = useState<"webcam" | "upload">("webcam");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
      }
    };
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    setPreviewDataUrl(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(t.cameraErrorPermission);
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError(t.cameraErrorPermission);
      setCameraActive(false);
    }
  };

  const handleModeSwitch = (mode: "webcam" | "upload") => {
    setInputMode(mode);
    setCameraError(null);
    if (mode === "upload") {
      stopCamera();
    }
  };

  const handleWebcamVerify = async () => {
    if (!videoRef.current || !cameraActive) return;
    const frame = captureVideoFrame(videoRef.current, 960);
    setPreviewDataUrl(frame);
    await onVerifyFrame(frame);
  };

  const handleFileSelected = async (file: File | null | undefined) => {
    if (!file || !file.type.startsWith("image/")) return;
    const dataUrl = await fileToDataUrl(file, 960);
    setPreviewDataUrl(dataUrl);
    setInputMode("upload");
    stopCamera();
  };

  const handleTestPreset = async (preset: "registered" | "unknown" | "blurry") => {
    stopCamera();
    setInputMode("upload");
    setCameraError(null);

    let frameUrl: string;
    const studentWithPhoto = students.find((s) => Boolean(s.avatarUrl));
    if (preset === "registered" && studentWithPhoto) {
      frameUrl = await imageUrlToDataUrl(studentWithPhoto.avatarUrl, 720, { zoom: 1.18 });
    } else if (preset === "unknown") {
      frameUrl = await imageUrlToDataUrl(UNKNOWN_TEST_IMAGE_URL, 840);
    } else {
      const fallbackSrc = studentWithPhoto?.avatarUrl || UNKNOWN_TEST_IMAGE_URL;
      frameUrl = await imageUrlToDataUrl(fallbackSrc, 480, {
        blurPx: 14,
        brightness: 0.45,
      });
    }

    setPreviewDataUrl(frameUrl);
    await onVerifyFrame(frameUrl);
  };

  const handleRetryClearer = () => {
    setPreviewDataUrl(null);
    if (inputMode === "webcam") {
      startCamera();
    } else {
      fileInputRef.current?.click();
    }
  };

  const hasRecognized =
    lastResult !== null &&
    lastResult.imageClear &&
    lastResult.recognizedStudents.length > 0;

  const needsClearerPhoto =
    lastResult !== null &&
    (!lastResult.imageClear ||
      lastResult.recognizedStudents.length === 0 ||
      lastResult.unknownFacesCount > 0);

  return (
    <section
      id="scanner"
      className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 flex flex-col gap-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <ScanFace className="h-5 w-5 text-teal-700 shrink-0" aria-hidden="true" />
          <h2 className="text-base sm:text-lg font-semibold text-slate-900">
            {t.captureTitle}
          </h2>
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => handleModeSwitch("webcam")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              inputMode === "webcam"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.tabWebcam}</span>
          </button>
          <button
            type="button"
            onClick={() => handleModeSwitch("upload")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              inputMode === "upload"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.tabUpload}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Left/Start: Camera or Upload Viewport */}
        <div className="xl:col-span-7 flex flex-col gap-3">
          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-900 flex items-center justify-center">
            {inputMode === "webcam" ? (
              cameraActive ? (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="h-full w-full object-cover"
                  />
                  {/* Subtle face alignment reticle */}
                  <div
                    className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    aria-hidden="true"
                  >
                    <div className="h-48 w-40 sm:h-56 sm:w-44 rounded-2xl border-2 border-dashed border-white/60" />
                  </div>
                </>
              ) : previewDataUrl ? (
                <img
                  src={previewDataUrl}
                  alt="Captured frame"
                  className="h-full w-full object-contain bg-slate-950"
                />
              ) : (
                <div className="flex flex-col items-center justify-center px-6 text-center text-slate-200 max-w-md gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-800 text-teal-400">
                    <Camera className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <div className="text-sm sm:text-base font-medium text-white">
                    {t.cameraIdleTitle}
                  </div>
                  <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                    {cameraError || t.cameraIdleDesc}
                  </p>
                  <button
                    type="button"
                    onClick={startCamera}
                    className="mt-1 inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t.startCamera}</span>
                  </button>
                </div>
              )
            ) : previewDataUrl ? (
              <div className="relative h-full w-full bg-slate-950 flex items-center justify-center">
                <img
                  src={previewDataUrl}
                  alt="Uploaded frame preview"
                  className="h-full w-full object-contain"
                />
                <button
                  type="button"
                  onClick={() => setPreviewDataUrl(null)}
                  aria-label={t.clearImage}
                  title={t.clearImage}
                  className="absolute top-3 end-3 rounded-lg bg-slate-900/80 p-2 text-white hover:bg-slate-900 transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  handleFileSelected(e.dataTransfer.files?.[0]);
                }}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`flex h-full w-full cursor-pointer flex-col items-center justify-center gap-3 px-6 text-center transition-colors ${
                  dragOver
                    ? "bg-teal-950/60 text-white"
                    : "bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-white text-teal-700">
                  <Upload className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="text-sm font-medium text-slate-900 max-w-sm">
                  {t.uploadPrompt}
                </div>
                <p className="text-xs text-slate-500 max-w-sm">{t.uploadHint}</p>
                <span className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800">
                  {t.chooseFile}
                </span>
              </div>
            )}

            {isVerifying && (
              <div className="absolute inset-0 bg-slate-950/65 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 text-white">
                <Loader2 className="h-8 w-8 animate-spin text-teal-400" aria-hidden="true" />
                <span className="text-sm font-medium">{t.verifying}</span>
              </div>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              handleFileSelected(e.target.files?.[0]);
              e.target.value = "";
            }}
          />

          {/* Primary Camera / Verify Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {inputMode === "webcam" ? (
                cameraActive ? (
                  <>
                    <button
                      type="button"
                      disabled={isVerifying}
                      onClick={handleWebcamVerify}
                      className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <ScanFace className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{t.captureAndVerify}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isVerifying}
                      onClick={stopCamera}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <CameraOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{t.stopCamera}</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={isVerifying}
                    onClick={startCamera}
                    className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t.startCamera}</span>
                  </button>
                )
              ) : (
                <>
                  <button
                    type="button"
                    disabled={!previewDataUrl || isVerifying}
                    onClick={() => previewDataUrl && onVerifyFrame(previewDataUrl)}
                    className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <ScanFace className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t.verifyImage}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isVerifying}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t.chooseFile}</span>
                  </button>
                </>
              )}
            </div>

            {/* Quick Sample Test Frames */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-500 me-1">{t.quickTestLabel}</span>
              <button
                type="button"
                disabled={isVerifying || !students.some((s) => Boolean(s.avatarUrl))}
                onClick={() => handleTestPreset("registered")}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                {t.testRegistered}
              </button>
              <button
                type="button"
                disabled={isVerifying}
                onClick={() => handleTestPreset("unknown")}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                {t.testUnknown}
              </button>
              <button
                type="button"
                disabled={isVerifying}
                onClick={() => handleTestPreset("blurry")}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                {t.testBlurry}
              </button>
            </div>
          </div>
        </div>

        {/* Right/End: Verification Outcome Panel */}
        <div className="xl:col-span-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <h3 className="text-sm font-semibold text-slate-900">{t.outcomeTitle}</h3>
              {lastResult ? (
                <span className="text-xs text-slate-500 font-mono-tabular">
                  {t.facesDetectedLabel}: {lastResult.facesDetected}
                </span>
              ) : null}
            </div>

            {errorMessage ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-rose-600" aria-hidden="true" />
                <div>
                  <span className="font-semibold">{t.errorPrefix} </span>
                  <span>{errorMessage}</span>
                </div>
              </div>
            ) : !lastResult ? (
              <div className="py-10 text-center text-sm text-slate-500 leading-relaxed">
                {t.outcomeIdle}
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {/* High-Certainty Present Matches */}
                {hasRecognized && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/80 p-4 flex flex-col gap-3">
                    <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
                      <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
                      <span>{t.outcomePresentBadge}</span>
                    </div>

                    <div className="flex flex-col gap-2">
                      {lastResult.recognizedStudents.map((match) => {
                        const student = students.find((s) => s.id === match.studentId);
                        const name =
                          lang === "ku"
                            ? student?.fullName || match.studentName
                            : student?.fullNameEn || match.studentName;
                        const reason = lang === "ku" ? match.reasonKu : match.reasonEn;
                        return (
                          <div
                            key={match.studentId}
                            className="flex items-center gap-3 rounded-lg border border-emerald-200/80 bg-white p-2.5"
                          >
                            {student?.avatarUrl ? (
                              <img
                                src={student.avatarUrl}
                                alt={name}
                                referrerPolicy="no-referrer"
                                className="h-10 w-10 rounded-md object-cover border border-slate-200 shrink-0"
                              />
                            ) : null}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-semibold text-slate-900 truncate">
                                  {name}
                                </span>
                                <span className="text-xs font-mono-tabular font-medium text-emerald-700 shrink-0">
                                  {match.confidencePercent}%
                                </span>
                              </div>
                              <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                                {reason}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Unknown / Unclear Image Prompt */}
                {needsClearerPhoto && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 flex flex-col gap-2.5">
                    <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                      <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
                      <span>{t.requestClearerImageTitle}</span>
                    </div>
                    <p className="text-xs sm:text-sm text-amber-900/90 leading-relaxed">
                      {lang === "ku"
                        ? lastResult.clarityIssueKu || lastResult.messageKu || t.requestClearerImageBody
                        : lastResult.clarityIssueEn || lastResult.messageEn || t.requestClearerImageBody}
                    </p>
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={handleRetryClearer}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100/60 transition-colors cursor-pointer"
                      >
                        <Camera className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{t.retryClearerBtn}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Summary message when clear & matched */}
                {hasRecognized && !needsClearerPhoto && (
                  <p className="text-xs text-slate-600 leading-relaxed px-1">
                    {lang === "ku" ? lastResult.messageKu : lastResult.messageEn}
                  </p>
                )}
              </div>
            )}
          </div>

          {lastResult ? (
            <div className="border-t border-slate-200 pt-3 flex items-center justify-between text-xs text-slate-500">
              <span>{lang === "ku" ? "کاتی پشکنین" : "Verified at"}</span>
              <span className="font-mono-tabular">
                {new Date(lastResult.verifiedAt).toLocaleTimeString(
                  lang === "ku" ? "en-GB" : "en-US",
                  { hour: "2-digit", minute: "2-digit", second: "2-digit" }
                )}
              </span>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
