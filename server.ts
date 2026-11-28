import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface StudentPayload {
  id: string;
  fullName: string;
  fullNameEn: string;
  studentCode: string;
  avatarDataUrl: string;
}

interface VerifyRequestBody {
  frameDataUrl?: string;
  students?: StudentPayload[];
  language?: "ku" | "en";
}

interface RawMatch {
  studentId?: string;
  studentName?: string;
  certainty?: string;
  confidencePercent?: number;
  reasonKu?: string;
  reasonEn?: string;
}

interface RawGeminiVerification {
  imageClear?: boolean;
  clarityIssueKu?: string;
  clarityIssueEn?: string;
  facesDetected?: number;
  recognizedStudents?: RawMatch[];
  unknownFacesCount?: number;
  messageKu?: string;
  messageEn?: string;
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl);
  if (!match) {
    return null;
  }
  return {
    mimeType: match[1],
    data: match[2],
  };
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: "25mb" }));

  app.post("/api/attendance/verify", async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error:
            "GEMINI_API_KEY is not configured on the server. Please check Settings > Secrets.",
        });
      }

      const body = req.body as VerifyRequestBody;
      if (!body?.frameDataUrl || typeof body.frameDataUrl !== "string") {
        return res.status(400).json({ error: "A valid camera frame or image is required." });
      }

      const parsedFrame = parseDataUrl(body.frameDataUrl);
      if (!parsedFrame) {
        return res.status(400).json({ error: "Invalid image data URL format for target frame." });
      }

      const students = Array.isArray(body.students) ? body.students : [];
      if (students.length === 0) {
        return res.status(400).json({
          error: "No registered students in the roster to compare against.",
        });
      }

      const validStudents: Array<StudentPayload & { parsed: { mimeType: string; data: string } }> =
        [];
      for (const s of students) {
        if (!s?.id || !s?.avatarDataUrl) continue;
        const parsed = parseDataUrl(s.avatarDataUrl);
        if (parsed) {
          validStudents.push({ ...s, parsed });
        }
      }

      if (validStudents.length === 0) {
        return res.status(400).json({
          error: "Registered students do not have valid portrait images.",
        });
      }

      const parts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [
        {
          text: [
            "You are a strict, conservative Face ID student attendance verification engine.",
            "First, inspect the TARGET CAMERA FRAME / UPLOADED PHOTO below.",
            "Next, compare every visible face in the TARGET PHOTO against the REGISTERED STUDENT REFERENCE PORTRAITS provided afterward.",
            "",
            "STRICT RULES:",
            "1. Clarity & Face Visibility Check: First evaluate whether the TARGET PHOTO is clear enough for reliable facial recognition (sharp focus, adequate lighting, unobstructed eyes/nose/mouth, and at least one visible human face). If there are NO visible faces, OR the image is blurry, heavily pixelated, too dark, backlit, or obscured, set imageClear=false, explain why in clarityIssueKu and clarityIssueEn, set recognizedStudents=[], and politely ask in messageKu and messageEn for a clearer image ('نەناسراو' / 'Unknown').",
            "2. Strict Certainty Gate: ONLY mark certainty='high' and confidencePercent >= 80 when facial geometry (eye spacing, eyebrows, nose bridge, mouth, jawline, overall likeness) unmistakably matches a specific registered student portrait. Never guess or force a match.",
            "3. Unknown Faces: If a clear face is visible in the TARGET PHOTO (imageClear=true) that does NOT match any registered student with high certainty, do NOT include them as certainty='high'; instead increment unknownFacesCount for each unrecognized face and state 'نەناسراو' (Unknown) in messageKu and 'Unknown' in messageEn, asking for a clearer photo if visibility could be improved.",
            "4. Never match two different students to the same face, and never match a student whose face is not clearly visible in the target image.",
            "5. Always write natural Central Kurdish Sorani in messageKu, clarityIssueKu, and reasonKu, and clear English in messageEn, clarityIssueEn, and reasonEn.",
          ].join("\n"),
        },
        { text: "=== TARGET CAMERA FRAME / UPLOADED PHOTO TO VERIFY ===" },
        {
          inlineData: {
            mimeType: parsedFrame.mimeType,
            data: parsedFrame.data,
          },
        },
        { text: "=== REGISTERED STUDENT REFERENCE PORTRAITS ===" },
      ];

      for (const student of validStudents) {
        parts.push({
          text: `Student Reference -> studentId: "${student.id}", fullName: "${student.fullName}", fullNameEn: "${student.fullNameEn}", studentCode: "${student.studentCode}"`,
        });
        parts.push({
          inlineData: {
            mimeType: student.parsed.mimeType,
            data: student.parsed.data,
          },
        });
      }

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: { parts },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              imageClear: {
                type: Type.BOOLEAN,
                description:
                  "True only if at least one face is clearly visible with sharp focus and sufficient lighting for biometric comparison.",
              },
              clarityIssueKu: {
                type: Type.STRING,
                description:
                  "Empty string if clear, or Kurdish Sorani explanation of why the image is blurry, dark, occluded, or has no face.",
              },
              clarityIssueEn: {
                type: Type.STRING,
                description:
                  "Empty string if clear, or English explanation of why the image is unclear or has no face.",
              },
              facesDetected: {
                type: Type.INTEGER,
                description: "Number of human faces visible in the target photo.",
              },
              recognizedStudents: {
                type: Type.ARRAY,
                description:
                  "Registered students matched in the target photo. Only set certainty='high' when unmistakably certain.",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    studentId: { type: Type.STRING },
                    studentName: { type: Type.STRING },
                    certainty: {
                      type: Type.STRING,
                      description: "Must be 'high' or 'uncertain'.",
                    },
                    confidencePercent: {
                      type: Type.INTEGER,
                      description: "Integer from 0 to 100.",
                    },
                    reasonKu: { type: Type.STRING },
                    reasonEn: { type: Type.STRING },
                  },
                },
              },
              unknownFacesCount: {
                type: Type.INTEGER,
                description:
                  "Count of faces in the target photo that could not be matched with high certainty to any registered student.",
              },
              messageKu: {
                type: Type.STRING,
                description:
                  "Concise Central Kurdish Sorani summary stating Present ('هاتوو') matches or 'نەناسراو' with a request for a clearer photo.",
              },
              messageEn: {
                type: Type.STRING,
                description:
                  "Concise English summary stating Present matches or 'Unknown' with a request for a clearer photo.",
              },
            },
          },
        },
      });

      const rawText = (response.text ?? "{}").trim();
      let parsedResult: RawGeminiVerification;
      try {
        parsedResult = JSON.parse(rawText) as RawGeminiVerification;
      } catch {
        return res.status(502).json({
          error: "Verification model returned malformed JSON.",
        });
      }

      const studentById = new Map(validStudents.map((s) => [s.id, s]));
      const imageClear = Boolean(parsedResult.imageClear);
      const rawMatches = Array.isArray(parsedResult.recognizedStudents)
        ? parsedResult.recognizedStudents
        : [];

      const verifiedMatches: Array<{
        studentId: string;
        studentName: string;
        certainty: "high";
        confidencePercent: number;
        reasonKu: string;
        reasonEn: string;
      }> = [];

      let extraUncertainCount = 0;
      const seenStudentIds = new Set<string>();

      for (const m of rawMatches) {
        if (!m?.studentId || !studentById.has(m.studentId) || seenStudentIds.has(m.studentId)) {
          continue;
        }
        const confidence = Number(m.confidencePercent ?? 0);
        if (imageClear && m.certainty === "high" && confidence >= 78) {
          seenStudentIds.add(m.studentId);
          const matchedStudent = studentById.get(m.studentId)!;
          verifiedMatches.push({
            studentId: matchedStudent.id,
            studentName: matchedStudent.fullName,
            certainty: "high",
            confidencePercent: Math.min(100, Math.round(confidence)),
            reasonKu: m.reasonKu || "هاوشێوەیی ڕووخسار بە دڵنیایی بەرز پشتڕاستکرایەوە.",
            reasonEn: m.reasonEn || "Facial features matched reference portrait with high certainty.",
          });
        } else {
          extraUncertainCount += 1;
        }
      }

      const unknownFacesCount = Math.max(
        0,
        Number(parsedResult.unknownFacesCount ?? 0) + extraUncertainCount
      );

      let messageKu = parsedResult.messageKu || "";
      let messageEn = parsedResult.messageEn || "";

      if (!imageClear || (verifiedMatches.length === 0 && unknownFacesCount >= 0)) {
        if (!imageClear) {
          messageKu =
            messageKu ||
            "نەناسراو: وێنەکە ناڕوونە یان ڕووخسار بە باشی دیار نییە. تکایە وێنەیەکی ڕوونتر بنێرە.";
          messageEn =
            messageEn ||
            "Unknown: The image is unclear or no clear face was detected. Please provide a clearer photo.";
        } else if (verifiedMatches.length === 0) {
          messageKu =
            messageKu ||
            "نەناسراو: ئەم ڕووخسارە لە لیستی قوتابیە تۆمارکراوەکاندا نییە یان بە دڵنیایی نەناسرایەوە. تکایە وێنەی ڕوونتر تاقیبکەرەوە.";
          messageEn =
            messageEn ||
            "Unknown: Face did not match any registered student with certainty. Please provide a clearer photo.";
        }
      }

      return res.json({
        imageClear,
        clarityIssueKu: parsedResult.clarityIssueKu || "",
        clarityIssueEn: parsedResult.clarityIssueEn || "",
        facesDetected: Number(parsedResult.facesDetected ?? verifiedMatches.length + unknownFacesCount),
        recognizedStudents: verifiedMatches,
        unknownFacesCount,
        messageKu,
        messageEn,
        verifiedAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const status = typeof errorObj?.status === "number" ? errorObj.status : 500;
      console.error("Face verification error:", err);

      if (status === 403 || status === 400) {
        return res.status(status).json({
          error:
            errorObj?.message ||
            "Gemini API key error. Please verify your API key in Settings > Secrets.",
        });
      }
      if (status === 429) {
        return res.status(429).json({
          error: "Rate limit exceeded. Please wait a moment before scanning again.",
        });
      }
      return res.status(500).json({
        error: errorObj?.message || "Failed to verify faces against the student roster.",
      });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(port, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
