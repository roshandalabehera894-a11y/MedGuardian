import { useEffect, useRef, useState } from "react";
import { Camera, Sparkles, Upload, X } from "lucide-react";

interface CameraScannerModalProps {
  open: boolean;
  onClose: () => void;
  onCaptureAndAudit: (dataUrl: string, filename: string) => void;
  onAttachOnly: (dataUrl: string, filename: string) => void;
}

export function CameraScannerModal({ open, onClose, onCaptureAndAudit, onAttachOnly }: CameraScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setError(null);
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
        .then((mediaStream) => {
          if (!active) { mediaStream.getTracks().forEach((t) => t.stop()); return; }
          streamRef.current = mediaStream;
          if (videoRef.current) { videoRef.current.srcObject = mediaStream; videoRef.current.play().catch(() => {}); }
        })
        .catch(() => { if (active) setError("Camera permission is off on this device. Tap the big blue button below to pick a prescription or bill photo—it will scan immediately!"); });
    } else {
      setError("Live camera unavailable in this browser. Pick a photo below to scan immediately.");
    }
    return () => { active = false; if (streamRef.current) { streamRef.current.getTracks().forEach((t) => t.stop()); streamRef.current = null; } };
  }, [open]);

  if (!open) return null;

  const grabFrame = () => {
    const v = videoRef.current;
    if (!v) return null;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth || 1280;
    canvas.height = v.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    return { dataUrl: canvas.toDataURL("image/jpeg", 0.9), filename: `camera_scan_${Date.now()}.jpg` };
  };

  const handleFilePicked = (file: File | undefined, immediate: boolean) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        if (immediate) onCaptureAndAudit(reader.result, file.name);
        else onAttachOnly(reader.result, file.name);
        onClose();
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-md p-4">
      <div className="w-full max-w-lg rounded-[32px] p-6 shadow-2xl border" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }} role="dialog">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl flex items-center justify-center text-white" style={{ background: "var(--luxury-hero)" }}><Camera className="w-5 h-5" /></div>
            <div><h3 className="font-extrabold text-base">Easy 1-Tap Scanner</h3><p className="text-xs" style={{ color: "var(--text-secondary)" }}>Point at any medicine strip, prescription, or hospital bill</p></div>
          </div>
          <button type="button" onClick={onClose} className="p-2.5 rounded-full border" style={{ borderColor: "var(--border-subtle)" }}><X className="w-4 h-4" /></button>
        </div>
        {error ? (
          <div className="rounded-3xl p-6 text-center border space-y-4" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
            <p className="text-sm font-medium leading-relaxed" style={{ color: "var(--text-secondary)" }}>{error}</p>
            <label className="w-full inline-flex items-center justify-center gap-2 px-6 py-4 rounded-2xl font-extrabold text-base cursor-pointer shadow-lg text-white" style={{ background: "var(--accent)" }}>
              <Upload className="w-5 h-5" /> Choose Photo &amp; Scan Now
              <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => handleFilePicked(e.target.files?.[0], true)} />
            </label>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="relative rounded-3xl overflow-hidden bg-slate-950 aspect-video shadow-inner">
              <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
              <div className="absolute inset-4 border-2 border-dashed border-white/70 rounded-2xl pointer-events-none flex items-end justify-center pb-2">
                <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-black/50 text-white">Hold steady inside the frame</span>
              </div>
            </div>
            <button type="button" onClick={() => { const f = grabFrame(); if (f) { onCaptureAndAudit(f.dataUrl, f.filename); onClose(); } }} className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-4 rounded-2xl font-extrabold text-base shadow-lg text-white" style={{ background: "var(--accent)" }}>
              <Sparkles className="w-5 h-5" /> Capture &amp; Show Answer Immediately
            </button>
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" onClick={() => { const f = grabFrame(); if (f) { onAttachOnly(f.dataUrl, f.filename); onClose(); } }} className="py-3 px-4 rounded-2xl border font-bold text-xs" style={{ borderColor: "var(--border-subtle)" }}>+ Add Another Page</button>
              <label className="py-3 px-4 rounded-2xl border font-bold text-xs text-center cursor-pointer inline-flex items-center justify-center gap-1.5" style={{ borderColor: "var(--border-subtle)" }}>
                <Upload className="w-3.5 h-3.5" /> Pick Gallery Photo
                <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFilePicked(e.target.files?.[0], true)} />
              </label>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
