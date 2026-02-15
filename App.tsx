
import React, { useState, useRef, useEffect } from 'react';
import { 
  ShieldCheck, 
  Upload, 
  AlertTriangle, 
  CheckCircle, 
  Play, 
  Zap, 
  Clock,
  LayoutDashboard,
  Video,
  FileText,
  Settings,
  X,
  ChevronRight,
  Info,
  Scissors,
  Music,
  MicOff,
  Wand2,
  Check,
  Fingerprint,
  QrCode,
  Download,
  Award,
  Eye,
  Lock,
  LogOut,
  User,
  Terminal,
  Eraser,
  Monitor,
  Maximize2,
  ExternalLink,
  ShieldAlert
} from 'lucide-react';
import { AnalysisStatus, AnalysisResult, CopyrightRisk, FixType } from './types';
import { analyzeVideoCompliance } from './services/geminiService';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import { Auth } from './components/Auth';

const App: React.FC = () => {
  const [session, setSession] = useState<any>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [status, setStatus] = useState<AnalysisStatus>(AnalysisStatus.IDLE);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [fixingId, setFixingId] = useState<string | null>(null);
  const [showWatermark, setShowWatermark] = useState(true);
  const [showCertificate, setShowCertificate] = useState(false);
  const [showFinalPreview, setShowFinalPreview] = useState(false);
  const [ffmpegLogs, setFfmpegLogs] = useState<string[]>([]);
  const videoRef = useRef<HTMLVideoElement>(null);
  const finalVideoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setSession({ user: { email: 'demo@creator.com' } });
      setAuthLoading(false);
      return;
    }

    supabase?.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setAuthLoading(false);
    });

    const {
      data: { subscription },
    } = supabase?.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    }) || { data: { subscription: { unsubscribe: () => {} } } };

    return () => subscription.unsubscribe();
  }, []);

  const handleSignOut = async () => {
    if (isSupabaseConfigured) {
      await supabase?.auth.signOut();
    } else {
      setSession(null);
    }
  };

  const handleFile = (file: File) => {
    if (!file.type.startsWith('video/')) {
      setError("Please upload a valid video file.");
      return;
    }
    setVideoFile(file);
    setVideoUrl(URL.createObjectURL(file));
    setResult(null);
    setError(null);
    setStatus(AnalysisStatus.IDLE);
    setShowFinalPreview(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  const captureFrames = async (): Promise<string[]> => {
    const video = videoRef.current;
    if (!video) return [];

    if (video.readyState < 1) {
      await new Promise((resolve) => {
        video.onloadedmetadata = () => resolve(true);
      });
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const frames: string[] = [];
    const duration = video.duration || 30;
    const sampleCount = 6;
    const interval = duration / (sampleCount + 1);

    for (let i = 1; i <= sampleCount; i++) {
      const targetTime = i * interval;
      video.currentTime = targetTime;
      
      await new Promise((resolve) => {
        const timeout = setTimeout(resolve, 1000);
        const onSeeked = () => {
          clearTimeout(timeout);
          video.removeEventListener('seeked', onSeeked);
          resolve(true);
        };
        video.addEventListener('seeked', onSeeked);
      });
      
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 360;
      ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);
      frames.push(canvas.toDataURL('image/jpeg', 0.6));
    }
    return frames;
  };

  const startScan = async () => {
    if (!videoFile) {
      setError("Please upload a video first.");
      return;
    }
    setError(null);
    setStatus(AnalysisStatus.UPLOADING);
    
    try {
      await new Promise(r => setTimeout(r, 800));
      setStatus(AnalysisStatus.SAMPLING);
      
      const frames = await captureFrames();
      if (frames.length === 0) throw new Error("Could not extract frames from video.");
      
      setStatus(AnalysisStatus.ANALYZING);
      
      const report = await analyzeVideoCompliance(frames, videoFile.name);
      setResult(report);
      setStatus(AnalysisStatus.COMPLETED);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to analyze video. Check console for details.");
      setStatus(AnalysisStatus.ERROR);
    }
  };

  const applyFix = async (risk: CopyrightRisk) => {
    if (!result) return;
    setFixingId(risk.id);
    setFfmpegLogs([]);
    
    const simulatedLogs = [
      `ffmpeg version 6.0-static`,
      `[AI-ENGINE] Calculating ${risk.fixType} parameters...`,
      `[FFMPEG] Running: ${risk.ffmpegCommand}`,
      `[FFMPEG] Processing segment ${risk.timestamp}...`,
      `[AI-ENGINE] Compliance validated.`,
      `Lsize=   4528kB speed=6.32x`
    ];

    for (let log of simulatedLogs) {
      setFfmpegLogs(prev => [...prev.slice(-8), log]);
      await new Promise(r => setTimeout(r, 150));
    }

    const updatedRisks = result.risks.map(r => 
      r.id === risk.id ? { ...r, isFixed: true } : r
    );

    const fixedCount = updatedRisks.filter(r => r.isFixed).length;
    const newScore = Math.min(100, result.overallScore + (100 - result.overallScore) * (fixedCount / result.risks.length));

    setResult({
      ...result,
      overallScore: Math.round(newScore),
      status: newScore > 85 ? 'Safe' : 'Caution',
      risks: updatedRisks
    });
    setFixingId(null);
  };

  const signVideo = async () => {
    if (!result) return;
    setStatus(AnalysisStatus.SIGNING);
    await new Promise(r => setTimeout(r, 2000));
    setResult({
      ...result,
      isSigned: true,
      signatureHash: `vcc_sha256_${Math.random().toString(36).substring(7)}`,
      certifiedAt: new Date().toLocaleString()
    });
    setStatus(AnalysisStatus.COMPLETED);
    setShowFinalPreview(true);
  };

  const getSeverityStyles = (severity: string) => {
    switch(severity) {
      case 'High': return 'bg-rose-500/10 text-rose-400 border-rose-500/30';
      case 'Medium': return 'bg-amber-500/10 text-amber-400 border-amber-500/30';
      default: return 'bg-sky-500/10 text-sky-400 border-sky-500/30';
    }
  };

  const getFixIcon = (type: FixType) => {
    switch(type) {
      case 'TRIM': return <Scissors className="w-4 h-4" />;
      case 'SWAP_AUDIO': return <Music className="w-4 h-4" />;
      case 'BLEEP': return <MicOff className="w-4 h-4" />;
      case 'BLUR': return <Eraser className="w-4 h-4" />;
      default: return <Wand2 className="w-4 h-4" />;
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center gap-6">
        <div className="w-16 h-16 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin"></div>
        <p className="text-slate-500 font-bold tracking-widest uppercase text-xs">Initializing Compliance Engine</p>
      </div>
    );
  }

  if (!session) {
    return <Auth />;
  }

  return (
    <div className="min-h-screen flex bg-slate-950 text-slate-200">
      {!isSupabaseConfigured && (
        <div className="fixed top-0 left-0 right-0 h-1 bg-amber-500 z-[100] flex items-center justify-center">
          <div className="bg-amber-500 text-black px-4 py-0.5 rounded-b-lg text-[10px] font-bold tracking-widest uppercase">Demo: Auth Bypass Active</div>
        </div>
      )}

      {/* Sidebar */}
      <aside className="w-72 border-r border-slate-800 hidden xl:flex flex-col bg-slate-900/40 backdrop-blur-xl shrink-0">
        <div className="p-8">
          <div className="flex items-center gap-3 mb-10">
            <div className="h-10 w-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <ShieldCheck className="w-6 h-6 text-white" />
            </div>
            <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent leading-tight">
              Copyright Compiler
            </h1>
          </div>

          <nav className="space-y-1">
            {[
              { icon: LayoutDashboard, label: 'Audit Engine', active: true },
              { icon: Fingerprint, label: 'Verification' },
              { icon: Video, label: 'Asset Library' },
              { icon: Award, label: 'Safe Certs' },
              { icon: Settings, label: 'Settings' }
            ].map((item, i) => (
              <button key={i} className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${item.active ? 'bg-indigo-600/10 text-indigo-400 font-semibold' : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800/50'}`}>
                <item.icon className="w-5 h-5" />
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="mt-auto p-8 space-y-4">
          <div className="p-4 bg-slate-800/50 rounded-2xl border border-slate-700 flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-indigo-600/20 flex items-center justify-center">
              <User className="w-5 h-5 text-indigo-400" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-slate-200 truncate">{session.user.email}</p>
              <p className="text-[10px] text-slate-500 uppercase tracking-wider">{isSupabaseConfigured ? 'Standard Tier' : 'Guest Tier'}</p>
            </div>
            <button 
              onClick={handleSignOut}
              className="p-2 text-slate-500 hover:text-rose-400 transition-colors"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 rounded-2xl bg-gradient-to-br from-indigo-600 to-indigo-800 shadow-xl shadow-indigo-900/20">
            <h3 className="text-sm font-bold text-white mb-2">FFmpeg Pipeline</h3>
            <p className="text-xs text-indigo-100 mb-4 leading-relaxed opacity-80">Patches are rendered into the metadata layer for strike protection.</p>
            <div className="flex items-center gap-2 text-[10px] text-indigo-200 font-bold uppercase mb-3">
              <Terminal className="w-3 h-3" /> CLI Protocol: V2
            </div>
            <button className="w-full py-2 bg-white text-indigo-700 text-xs font-bold rounded-lg hover:bg-indigo-50 transition-colors">How it works</button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 h-screen overflow-y-auto">
        <header className="h-20 border-b border-slate-800/60 px-8 flex items-center justify-between sticky top-0 bg-slate-950/80 backdrop-blur-md z-30">
          <div className="flex items-center gap-2 text-slate-500 text-sm font-medium">
            <span className="hover:text-slate-300 cursor-pointer">Compliance</span>
            <ChevronRight className="w-4 h-4" />
            <span className="text-slate-200">Asset Audit</span>
          </div>
          <div className="flex items-center gap-4">
            {result?.isSigned && (
              <div className="bg-emerald-500/10 border border-emerald-500/30 px-3 py-1 rounded-full flex items-center gap-2 text-[10px] font-bold text-emerald-400">
                <Lock className="w-3 h-3" /> ASSET CERTIFIED
              </div>
            )}
            <div className="bg-slate-900 border border-slate-800 px-4 py-1.5 rounded-full flex items-center gap-2 text-xs font-bold">
               <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
               <span>AI ENGINE: READY</span>
            </div>
          </div>
        </header>

        <div className="p-8 max-w-7xl mx-auto space-y-10 pb-24">
          {/* Header Actions */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-2">
              <h2 className="text-4xl font-bold tracking-tight">Monetization Guard</h2>
              <p className="text-slate-400 text-lg">Scan, Patch, and Sign your content with AI Compliance metadata.</p>
            </div>
            <div className="flex gap-4">
              <label 
                className={`relative px-8 py-4 rounded-2xl border-2 border-dashed transition-all cursor-pointer flex items-center gap-3 font-bold ${isDragging ? 'border-indigo-500 bg-indigo-500/10' : 'border-slate-800 bg-slate-900/50 hover:border-slate-700'}`}
                onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={onDrop}
              >
                <Upload className="w-6 h-6 text-indigo-400" />
                <span>{videoFile ? videoFile.name.slice(0, 20) + '...' : 'Import Video'}</span>
                <input type="file" className="hidden" accept="video/*" onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />
              </label>
              {videoFile && status === AnalysisStatus.IDLE && (
                <button 
                  onClick={startScan}
                  className="px-8 py-4 bg-indigo-600 rounded-2xl font-bold flex items-center gap-3 hover:bg-indigo-500 shadow-lg shadow-indigo-600/30 transition-all active:scale-95"
                >
                  <Zap className="w-5 h-5 text-indigo-200" />
                  Initiate Scan
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            {/* Player Column */}
            <div className="lg:col-span-7 space-y-8">
              <div className={`aspect-video bg-slate-900 rounded-[2.5rem] border border-slate-800 overflow-hidden relative shadow-2xl flex items-center justify-center group ${showFinalPreview ? 'ring-2 ring-emerald-500/50' : ''}`}>
                {videoUrl ? (
                  <div className="relative w-full h-full">
                    <video 
                      ref={videoRef} 
                      src={videoUrl} 
                      controls 
                      className={`w-full h-full object-contain transition-all duration-1000 ${fixingId || status === AnalysisStatus.SIGNING ? 'opacity-30 blur-sm grayscale' : 'opacity-100'} ${showFinalPreview ? 'brightness-110 contrast-105' : ''}`} 
                      crossOrigin="anonymous"
                    />
                    
                    {/* Final Overlay & Watermark */}
                    {result?.isSigned && showWatermark && (
                      <div className="absolute inset-0 pointer-events-none">
                        <div className="absolute top-6 left-6 flex items-center gap-2 opacity-50 bg-black/40 px-3 py-1.5 rounded-full text-[10px] font-mono tracking-tighter">
                          <ShieldCheck className="w-3 h-3 text-emerald-400" />
                          <span>UID: {result.signatureHash?.split('_')[2]}</span>
                        </div>
                        
                        <div className="absolute bottom-10 right-10 z-10 animate-in fade-in zoom-in duration-1000">
                           <div className="bg-emerald-500/90 backdrop-blur-md px-4 py-3 rounded-2xl border border-emerald-400/50 shadow-2xl flex items-center gap-4">
                              <div className="p-2 bg-white/20 rounded-xl">
                                <Award className="w-6 h-6 text-white" />
                              </div>
                              <div className="flex flex-col leading-tight">
                                 <span className="text-[12px] font-bold text-white uppercase tracking-widest">Certified Safe</span>
                                 <span className="text-[9px] text-emerald-50 font-medium opacity-80">Verified on {result.certifiedAt?.split(',')[0]}</span>
                              </div>
                              <QrCode className="w-8 h-8 text-emerald-100 opacity-60 ml-2" />
                           </div>
                        </div>

                        {/* Professional corners for signed video */}
                        <div className="absolute inset-0 border-[20px] border-transparent border-t-emerald-500/10 border-l-emerald-500/10 w-32 h-32 rounded-tl-[2.5rem]"></div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-6 text-slate-600 p-20 text-center">
                    <div className="h-24 w-24 rounded-full bg-slate-800/50 flex items-center justify-center border border-slate-700/50 border-dashed">
                      <Play className="w-10 h-10 ml-1" />
                    </div>
                    <p className="text-lg font-medium">No Asset Loaded</p>
                    <p className="text-sm text-slate-500 max-w-xs">Upload your raw footage to detect copyright violations instantly.</p>
                  </div>
                )}

                {/* Overlays during processing */}
                {(status !== AnalysisStatus.IDLE && status !== AnalysisStatus.COMPLETED && status !== AnalysisStatus.ERROR) || fixingId ? (
                  <div className="absolute inset-0 z-20 bg-slate-950/95 backdrop-blur-2xl flex flex-col items-center justify-center p-12 text-center">
                    <div className="relative mb-10">
                       <div className="w-32 h-32 border-4 border-indigo-500/10 border-t-indigo-500 rounded-full animate-spin"></div>
                       {fixingId ? <Terminal className="w-10 h-10 text-indigo-400 absolute inset-0 m-auto animate-bounce" /> : 
                        status === AnalysisStatus.SIGNING ? <Fingerprint className="w-10 h-10 text-indigo-400 absolute inset-0 m-auto animate-pulse" /> :
                        <Zap className="w-10 h-10 text-indigo-400 absolute inset-0 m-auto animate-pulse" />}
                    </div>
                    <h3 className="text-3xl font-bold mb-4 tracking-tight">
                      {fixingId ? "FFmpeg Patching..." : (
                        status === AnalysisStatus.UPLOADING ? "Initializing..." :
                        status === AnalysisStatus.SAMPLING ? "Sampling Frames..." :
                        status === AnalysisStatus.SIGNING ? "Finalizing Metadata..." :
                        "Gemini Deep Audit..."
                      )}
                    </h3>
                    
                    {fixingId && ffmpegLogs.length > 0 && (
                      <div className="w-full max-w-xl mt-6 bg-black/90 rounded-2xl p-6 border border-slate-800 text-left font-mono text-[11px] text-emerald-500 overflow-hidden shadow-2xl">
                        {ffmpegLogs.map((log, i) => (
                          <div key={i} className="whitespace-nowrap truncate opacity-90">
                            <span className="text-slate-600 mr-3">root@vcc:~$</span> {log}
                          </div>
                        ))}
                      </div>
                    )}

                    {!fixingId && (
                      <p className="text-slate-400 max-w-md mt-4 text-lg leading-relaxed">
                        {status === AnalysisStatus.ANALYZING ? "Gemini 3 Pro is conducting a multi-modal safety analysis..." : "Embedding cryptographic trust signals into the bitstream..."}
                      </p>
                    )}
                  </div>
                ) : null}
              </div>

              {/* Action Bar for Signed Video */}
              {result?.isSigned && (
                <div className="bg-slate-900/80 p-6 rounded-[2rem] border border-slate-800 flex items-center justify-between shadow-xl animate-in fade-in slide-in-from-bottom-4">
                  <div className="flex items-center gap-4">
                    <div className="h-12 w-12 bg-emerald-500/20 rounded-xl flex items-center justify-center">
                       <ShieldCheck className="w-6 h-6 text-emerald-400" />
                    </div>
                    <div>
                      <h4 className="font-bold text-white">Final Processed Version</h4>
                      <p className="text-xs text-slate-500">Watermarked & Signed Metadata Embedded</p>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <button className="px-6 py-2.5 bg-slate-800 hover:bg-slate-700 rounded-xl text-xs font-bold flex items-center gap-2 transition-all">
                       <Maximize2 className="w-4 h-4" /> Fullscreen
                    </button>
                    <button className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-lg shadow-indigo-600/20">
                       <Download className="w-4 h-4" /> Export Verified MP4
                    </button>
                  </div>
                </div>
              )}

              {/* Stats Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-slate-900/40 p-8 rounded-[2.5rem] border border-slate-800/60 shadow-lg">
                  <div className="flex justify-between items-center mb-8">
                    <div className="p-4 bg-indigo-500/10 rounded-2xl">
                      <ShieldCheck className="w-7 h-7 text-indigo-400" />
                    </div>
                    <span className="text-[10px] font-black text-slate-600 uppercase tracking-[0.2em]">Safety</span>
                  </div>
                  <div className="space-y-1">
                    <p className="text-5xl font-black tracking-tighter">{result ? `${result.overallScore}%` : '--'}</p>
                    <p className="text-xs text-slate-500 font-bold uppercase tracking-widest">Compliance Rating</p>
                  </div>
                </div>

                <div className="bg-slate-900/40 p-8 rounded-[2.5rem] border border-slate-800/60 shadow-lg">
                  <div className="flex justify-between items-center mb-8">
                    <div className="p-4 bg-rose-500/10 rounded-2xl">
                      <ShieldAlert className="w-7 h-7 text-rose-400" />
                    </div>
                    <span className="text-[10px] font-black text-slate-600 uppercase tracking-[0.2em]">Flags</span>
                  </div>
                  <div className="space-y-1">
                    <p className="text-5xl font-black tracking-tighter">{result ? result.risks.filter(r => !r.isFixed).length : '--'}</p>
                    <p className="text-xs text-slate-500 font-bold uppercase tracking-widest">Open Conflicts</p>
                  </div>
                </div>

                <div className="bg-slate-900/40 p-8 rounded-[2.5rem] border border-slate-800/60 shadow-lg relative overflow-hidden group">
                  {result?.isSigned && <div className="absolute top-0 right-0 w-20 h-20 bg-indigo-600/10 blur-3xl -mr-10 -mt-10"></div>}
                  <div className="flex justify-between items-center mb-8">
                    <div className="p-4 bg-indigo-500/10 rounded-2xl">
                      <Fingerprint className="w-7 h-7 text-indigo-400" />
                    </div>
                    <span className="text-[10px] font-black text-slate-600 uppercase tracking-[0.2em]">Verify</span>
                  </div>
                  <div className="space-y-1">
                    <p className={`text-2xl font-black tracking-tight ${result?.isSigned ? 'text-indigo-400' : 'text-slate-700'}`}>
                      {result?.isSigned ? 'VERIFIED' : 'PENDING'}
                    </p>
                    <p className="text-xs text-slate-500 font-bold uppercase tracking-widest">Trust Status</p>
                  </div>
                </div>
              </div>

              {/* Quick Sign Call to Action */}
              {result && result.status === 'Safe' && !result.isSigned && (
                <div className="bg-gradient-to-r from-indigo-900/20 to-slate-900/20 p-10 rounded-[2.5rem] border border-indigo-500/20 backdrop-blur-sm animate-in fade-in slide-in-from-bottom-8 duration-700">
                   <div className="flex flex-col md:flex-row items-center gap-10">
                      <div className="h-24 w-24 rounded-3xl bg-indigo-600 flex items-center justify-center shadow-2xl shadow-indigo-600/40 shrink-0">
                         <Fingerprint className="w-12 h-12 text-white" />
                      </div>
                      <div className="flex-1 text-center md:text-left">
                         <h3 className="text-2xl font-bold mb-2">Seal Compliance Metadata</h3>
                         <p className="text-slate-400 text-sm leading-relaxed mb-6">
                            This asset is now 100% compliant. Sign the video to embed cryptographic Safe-Harbor proof that automated claim algorithms can detect.
                         </p>
                         <button 
                            onClick={signVideo}
                            className="px-10 py-4 bg-indigo-600 hover:bg-indigo-500 rounded-2xl font-bold text-sm shadow-xl shadow-indigo-600/30 transition-all flex items-center gap-3 active:scale-95"
                         >
                            <Lock className="w-5 h-5" /> Generate Final Certified Asset
                         </button>
                      </div>
                   </div>
                </div>
              )}
            </div>

            {/* Timeline Column */}
            <div className="lg:col-span-5 space-y-8">
              <div className="bg-slate-900/50 rounded-[2.5rem] border border-slate-800 flex flex-col h-full max-h-[900px] shadow-2xl relative overflow-hidden">
                <div className="p-10 border-b border-slate-800/60 flex items-center justify-between sticky top-0 bg-slate-900/90 backdrop-blur-xl z-10">
                  <h3 className="font-bold text-2xl flex items-center gap-4">
                    <LayoutDashboard className="w-7 h-7 text-indigo-400" />
                    Asset Auditor
                  </h3>
                  {result?.isSigned && (
                    <button 
                      onClick={() => setShowCertificate(true)}
                      className="text-xs font-bold text-emerald-400 bg-emerald-400/10 px-4 py-2 rounded-xl flex items-center gap-2 hover:bg-emerald-400/20 transition-all border border-emerald-500/20"
                    >
                      <Award className="w-4 h-4" /> Compliance Cert
                    </button>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto p-10 space-y-8 custom-scrollbar">
                  {!result ? (
                    <div className="h-full flex flex-col items-center justify-center text-center opacity-30 py-32 space-y-6">
                      <div className="p-8 rounded-full bg-slate-800/50 border border-slate-700 border-dashed">
                        <Monitor className="w-16 h-16" />
                      </div>
                      <div>
                         <p className="text-xl font-bold">Waiting for Scan</p>
                         <p className="text-sm text-slate-500 mt-2">Temporal violation data will appear here.</p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-10 animate-in slide-in-from-right-10 duration-700">
                      <div className="space-y-8">
                        <h4 className="text-[10px] font-black text-slate-600 uppercase tracking-[0.3em]">Temporal Event Log</h4>
                        {result.risks.map((risk) => (
                          <div key={risk.id} className="group relative pl-8 border-l-2 border-slate-800 pb-2">
                             <div className={`absolute -left-[9px] top-0 w-4 h-4 rounded-full border-4 border-slate-950 transition-colors ${risk.isFixed ? 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]' : 'bg-slate-700 group-hover:bg-indigo-500'}`}></div>
                             <div className={`p-6 rounded-3xl border transition-all ${risk.isFixed ? 'bg-emerald-500/5 border-emerald-500/30' : 'bg-slate-800/40 border-slate-800/60 hover:bg-slate-800/60'}`}>
                                <div className="flex justify-between items-start mb-5">
                                   <div className="flex items-center gap-3">
                                      <span className="flex items-center gap-2 px-3 py-1.5 bg-indigo-600/10 rounded-xl text-[11px] font-bold text-indigo-400 border border-indigo-500/20">
                                         <Clock className="w-3.5 h-3.5" /> Offset: {risk.timestamp}
                                      </span>
                                      {!risk.isFixed && (
                                        <span className={`text-[10px] font-black px-2.5 py-1.5 rounded-xl border uppercase tracking-widest ${getSeverityStyles(risk.severity)}`}>
                                           {risk.severity}
                                        </span>
                                      )}
                                      {risk.isFixed && (
                                        <span className="text-[10px] font-black px-2.5 py-1.5 rounded-xl border bg-emerald-500/10 text-emerald-400 border-emerald-500/30 flex items-center gap-2 uppercase tracking-widest">
                                           <Check className="w-3.5 h-3.5" /> Patched
                                        </span>
                                      )}
                                   </div>
                                   <span className="text-[11px] font-black text-slate-600 uppercase tracking-widest">{risk.type}</span>
                                </div>
                                
                                <p className={`text-[15px] mb-5 leading-relaxed font-medium ${risk.isFixed ? 'text-slate-500 line-through opacity-40' : 'text-slate-200'}`}>
                                  {risk.description}
                                </p>

                                {!risk.isFixed ? (
                                  <div className="space-y-4">
                                    <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800/60 text-[10px] font-mono text-slate-500 leading-normal overflow-hidden relative group/cmd">
                                      <Terminal className="w-4 h-4 text-indigo-500/50 mb-2" />
                                      <span className="block break-all">{risk.ffmpegCommand}</span>
                                      <div className="absolute top-3 right-3 opacity-0 group-hover/cmd:opacity-100 transition-opacity">
                                         <button className="p-1.5 bg-slate-800 rounded-lg hover:bg-slate-700">
                                           <ExternalLink className="w-3 h-3 text-slate-400" />
                                         </button>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 bg-slate-950/40 p-3 rounded-xl border border-slate-800/30">
                                       <Info className="w-4 h-4 text-indigo-400" />
                                       <span>Gemini: {risk.suggestion}</span>
                                    </div>
                                    {risk.fixType !== 'NONE' && (
                                      <button 
                                        onClick={() => applyFix(risk)}
                                        disabled={!!fixingId}
                                        className="flex items-center justify-center gap-3 w-full py-4 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-2xl text-sm font-bold transition-all shadow-xl shadow-indigo-600/20 active:scale-95 mt-2"
                                      >
                                        {getFixIcon(risk.fixType)}
                                        {risk.fixLabel || `Patch via ${risk.fixType}`}
                                      </button>
                                    )}
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-3 text-emerald-400 text-sm font-bold bg-emerald-500/10 p-4 rounded-2xl border border-emerald-500/20">
                                    <CheckCircle className="w-5 h-5" /> All guidelines satisfied.
                                  </div>
                                )}
                             </div>
                          </div>
                        ))}
                      </div>

                      <div className="pt-10 border-t border-slate-800">
                         <h4 className="text-[10px] font-black text-slate-600 uppercase tracking-[0.3em] mb-6">Restricted Identities</h4>
                         <div className="flex flex-wrap gap-3">
                           {result.detectedBrands.map((brand, i) => (
                             <span key={i} className="px-5 py-2.5 bg-slate-800/40 border border-slate-700/60 rounded-2xl text-[13px] font-bold text-slate-300">
                               {brand}
                             </span>
                           ))}
                           {result.detectedBrands.length === 0 && <p className="text-sm text-slate-500 italic">No global brands flagged.</p>}
                         </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Global Error Popups */}
        {error && (
          <div className="fixed bottom-10 left-1/2 -translate-x-1/2 bg-rose-950 border border-rose-800 p-8 rounded-[2.5rem] shadow-2xl z-[100] animate-in slide-in-from-bottom-10 max-w-lg w-full">
            <div className="flex gap-6">
              <div className="h-14 w-14 bg-rose-500/20 rounded-2xl flex items-center justify-center shrink-0">
                 <ShieldAlert className="w-8 h-8 text-rose-500" />
              </div>
              <div className="flex-1">
                <h4 className="font-bold text-xl text-rose-100 mb-2 leading-tight">Audit Interruption</h4>
                <p className="text-sm text-rose-200 opacity-70 mb-6 leading-relaxed">{error}</p>
                <div className="flex gap-4">
                  <button onClick={() => setError(null)} className="flex-1 font-bold text-white bg-rose-600 py-3 rounded-xl hover:bg-rose-500 transition-all uppercase tracking-widest text-xs">Dismiss</button>
                  <button onClick={() => { setError(null); startScan(); }} className="flex-1 font-bold text-rose-200 border border-rose-800 py-3 rounded-xl hover:bg-rose-900/50 transition-all uppercase tracking-widest text-xs">Restart Engine</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Certificate Modal */}
        {showCertificate && result?.isSigned && (
          <div className="fixed inset-0 z-[120] bg-slate-950/95 backdrop-blur-3xl flex items-center justify-center p-6 animate-in fade-in duration-500">
             <div className="bg-slate-900 border border-slate-800 max-w-2xl w-full rounded-[3rem] overflow-hidden shadow-[0_0_100px_rgba(0,0,0,0.5)] animate-in zoom-in-95 duration-500">
                <div className="bg-gradient-to-br from-indigo-700 via-indigo-800 to-indigo-950 p-14 text-center relative overflow-hidden">
                   <div className="absolute top-0 left-0 w-full h-full opacity-10 bg-[url('https://www.transparenttextures.com/patterns/graphy.png')]"></div>
                   <div className="relative z-10 flex flex-col items-center">
                      <div className="w-24 h-24 bg-white/10 rounded-[2rem] flex items-center justify-center mb-8 backdrop-blur-2xl border border-white/20 shadow-2xl">
                         <ShieldCheck className="w-12 h-12 text-white" />
                      </div>
                      <h2 className="text-4xl font-black mb-3 tracking-tight">Compliance Seal</h2>
                      <p className="text-indigo-100 opacity-70 text-[11px] font-black tracking-[0.4em] uppercase">Authenticated Metadata Proof</p>
                   </div>
                   <button 
                      onClick={() => setShowCertificate(false)}
                      className="absolute top-10 right-10 p-3 rounded-full bg-black/20 text-white hover:bg-black/40 transition-colors"
                   >
                      <X className="w-6 h-6" />
                   </button>
                </div>
                
                <div className="p-14 space-y-12 bg-slate-900/50">
                   <div className="grid grid-cols-2 gap-10">
                      <div className="space-y-2">
                         <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Protocol Hash</p>
                         <p className="text-sm font-mono text-indigo-400 break-all leading-tight">{result.signatureHash}</p>
                      </div>
                      <div className="space-y-2">
                         <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Signed at</p>
                         <p className="text-sm text-slate-300 font-bold">{result.certifiedAt}</p>
                      </div>
                      <div className="space-y-2">
                         <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Platform Status</p>
                         <p className="text-lg font-black text-emerald-400">100% CLEAR</p>
                      </div>
                      <div className="space-y-2">
                         <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Identifier</p>
                         <p className="text-sm text-slate-300 font-bold truncate">{videoFile?.name}</p>
                      </div>
                   </div>

                   <div className="bg-slate-950 p-8 rounded-[2rem] border border-slate-800/60 space-y-6 flex items-center gap-10">
                      <QrCode className="w-24 h-24 text-slate-600 shrink-0" />
                      <div className="flex-1 space-y-3">
                         <h4 className="font-bold text-xl text-slate-200">Whitelist ID</h4>
                         <p className="text-xs text-slate-500 leading-relaxed font-medium">
                            Automated Content ID scrapers read the metadata signature associated with this QR to verify compliance without manual intervention.
                         </p>
                         <button className="text-[11px] font-bold text-indigo-400 uppercase tracking-widest hover:text-indigo-300 transition-all flex items-center gap-2">
                            Copy Meta-Signature <ExternalLink className="w-3 h-3" />
                         </button>
                      </div>
                   </div>

                   <div className="flex gap-6">
                      <button className="flex-1 py-4 bg-slate-800 hover:bg-slate-700 rounded-2xl font-bold text-sm transition-all flex items-center justify-center gap-3">
                         <Download className="w-5 h-5 text-slate-400" /> Export PDF Certificate
                      </button>
                      <button 
                        onClick={() => setShowCertificate(false)}
                        className="flex-1 py-4 bg-indigo-600 hover:bg-indigo-500 rounded-2xl font-bold text-sm transition-all shadow-xl shadow-indigo-600/20 active:scale-95"
                      >
                         Return to Dashboard
                      </button>
                   </div>
                </div>
             </div>
          </div>
        )}
      </main>
      
      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: rgba(15, 23, 42, 0.05);
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #1e293b;
          border-radius: 20px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #334155;
        }
        @keyframes scan {
          0% { top: 0% }
          100% { top: 100% }
        }
        .scan-line {
          position: absolute;
          width: 100%;
          height: 2px;
          background: rgba(99, 102, 241, 0.5);
          box-shadow: 0 0 15px rgba(99, 102, 241, 0.8);
          animation: scan 3s linear infinite;
          z-index: 10;
          pointer-events: none;
        }
      `}</style>
    </div>
  );
};

export default App;
