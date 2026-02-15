
export type FixType = 'TRIM' | 'SWAP_AUDIO' | 'BLEEP' | 'BLUR' | 'NONE';

export interface CopyrightRisk {
  id: string;
  timestamp: string; // Format e.g. "00:12"
  startTimeSeconds?: number;
  endTimeSeconds?: number;
  type: 'Audio' | 'Visual' | 'Legal' | 'Speech';
  severity: 'Low' | 'Medium' | 'High';
  description: string;
  suggestion: string;
  fixType: FixType;
  fixLabel?: string;
  isFixed?: boolean;
  ffmpegCommand?: string; // Simulated command for UI
}

export interface AnalysisResult {
  overallScore: number;
  status: 'Safe' | 'Caution' | 'High Risk';
  summary: string;
  risks: CopyrightRisk[];
  detectedBrands: string[];
  isSigned?: boolean;
  signatureHash?: string;
  certifiedAt?: string;
}

export enum AnalysisStatus {
  IDLE = 'IDLE',
  UPLOADING = 'UPLOADING',
  SAMPLING = 'SAMPLING',
  ANALYZING = 'ANALYZING',
  FIXING = 'FIXING',
  SIGNING = 'SIGNING',
  COMPLETED = 'COMPLETED',
  ERROR = 'ERROR'
}
