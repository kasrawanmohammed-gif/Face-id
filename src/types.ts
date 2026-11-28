export type Language = "ku" | "en";

export type AttendanceStatus = "Present" | "Absent" | "Unknown";

export type CertaintyLevel = "high" | "uncertain" | "none";

export interface Student {
  id: string;
  fullName: string;
  fullNameEn: string;
  studentCode: string;
  department: string;
  departmentEn: string;
  avatarUrl: string;
  createdAt: string;
}

export interface AttendanceLogEntry {
  id: string;
  studentId: string | null;
  studentName: string;
  studentNameEn: string;
  studentCode: string | null;
  time: string;
  status: AttendanceStatus;
  certainty: CertaintyLevel;
  confidencePercent?: number;
  noteKu?: string;
  noteEn?: string;
}

export interface RecognizedMatch {
  studentId: string;
  studentName: string;
  certainty: "high" | "uncertain";
  confidencePercent: number;
  reasonKu: string;
  reasonEn: string;
}

export interface VerificationResult {
  imageClear: boolean;
  clarityIssueKu: string;
  clarityIssueEn: string;
  facesDetected: number;
  recognizedStudents: RecognizedMatch[];
  unknownFacesCount: number;
  messageKu: string;
  messageEn: string;
  verifiedAt: string;
}
