
import { GoogleGenAI, Type } from "@google/genai";
import { AnalysisResult } from "../types";

// Always initialize with the environment variable as per requirements
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });

const analysisSchema = {
  type: Type.OBJECT,
  properties: {
    overallScore: { 
      type: Type.NUMBER, 
      description: "A safety score from 0-100 where 100 means no issues detected." 
    },
    status: { 
      type: Type.STRING, 
      description: "Monetization status: 'Safe', 'Caution', or 'High Risk'." 
    },
    summary: { 
      type: Type.STRING, 
      description: "Executive summary of the video compliance." 
    },
    risks: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          timestamp: { type: Type.STRING, description: "Format MM:SS where the issue is most prominent." },
          startTimeSeconds: { type: Type.NUMBER, description: "Calculated start time in seconds for ffmpeg processing." },
          endTimeSeconds: { type: Type.NUMBER, description: "Calculated end time in seconds for ffmpeg processing." },
          type: { type: Type.STRING, description: "Audio, Visual, Legal, or Speech" },
          severity: { type: Type.STRING, description: "Low, Medium, or High" },
          description: { type: Type.STRING },
          suggestion: { type: Type.STRING },
          fixType: { type: Type.STRING, description: "One of: TRIM, BLUR, SWAP_AUDIO, BLEEP, NONE" },
          fixLabel: { type: Type.STRING, description: "Actionable label like 'Apply Blur' or 'Cut Clip'" },
          ffmpegCommand: { type: Type.STRING, description: "A simulated ffmpeg command string to fix this specific segment." }
        },
        required: ["id", "timestamp", "type", "severity", "description", "suggestion", "fixType", "startTimeSeconds", "endTimeSeconds", "ffmpegCommand"]
      }
    },
    detectedBrands: {
      type: Type.ARRAY,
      items: { type: Type.STRING }
    }
  },
  required: ["overallScore", "status", "summary", "risks", "detectedBrands"]
};

export async function analyzeVideoCompliance(frames: string[], fileName: string): Promise<AnalysisResult> {
  const model = "gemini-3-flash-preview";

  // Clean frames to ensure they are properly formatted base64
  const parts = frames.map(base64 => {
    const data = base64.includes(',') ? base64.split(',')[1] : base64;
    return {
      inlineData: {
        data: data,
        mimeType: "image/jpeg"
      }
    };
  });

  const prompt = `
    Analyze these sampled video frames for copyright, monetization risks, and brand safety.
    
    Identify issues and map them to FFmpeg-based corrections:
    1. Fair Use Trimmer (TRIM): For segments that appear to be non-transformative clips from movies/TV > 10s.
    2. Visual Brand Blur (BLUR): For prominent third-party logos (Nike, Disney, Coca-Cola) that could cause ad-suitability flags.
    3. Magic Audio Swap (SWAP_AUDIO): For segments where background visuals imply copyrighted music.
    4. Bleep/Mute (BLEEP): For potential speech violations or profanity based on context.

    Determine PRECISE timestamps (MM:SS) for these issues.
    
    Context: Analyzing file "${fileName}".
    
    For each risk, provide:
    - id: Unique string.
    - timestamp (MM:SS)
    - fixType (TRIM, BLUR, SWAP_AUDIO, BLEEP, or NONE)
    - ffmpegCommand (e.g., "-i input.mp4 -vf 'delogo=x=100:y=100:w=50:h=50' -c:a copy output.mp4")

    CRITICAL: Respond ONLY with a valid JSON object matching the schema. No markdown backticks.
  `;

  try {
    const response = await ai.models.generateContent({
      model: model,
      contents: { parts: [...parts, { text: prompt }] },
      config: {
        responseMimeType: "application/json",
        responseSchema: analysisSchema,
        temperature: 0.1,
      },
    });

    const text = response.text;
    if (!text) {
      throw new Error("Gemini returned an empty response.");
    }

    // Clean text in case model adds markdown backticks despite instructions
    const jsonStr = text.replace(/```json/g, '').replace(/```/g, '').trim();
    return JSON.parse(jsonStr) as AnalysisResult;
  } catch (error) {
    console.error("Analysis Error:", error);
    throw error;
  }
}
