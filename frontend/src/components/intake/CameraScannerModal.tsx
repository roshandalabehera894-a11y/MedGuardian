import { useEffect, useRef, useState } from "react";
import { Camera, Upload, X } from "lucide-react";

interface CameraScannerModalProps {
  open: boolean;
  onClose: () => void;
  onCapture: (dataUrl: string, filename: string) => void;
}

export function CameraScannerModal({ open, onClose, onCapture }: CameraScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setError(null);
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ video: { facingMode: "environment" } })
        .then((mediaStream) => {
          if (!active) { mediaStream.getTracks().forEach((t) => t.stop()); return; }
          streamRef.current = mediaStream;
          if (videoRef.current) { videoRef.current.srcObject = mediaStream; videoRef.current.play().catch(() => {}); }
        })
        .catch(() => { if (active) setError("Camera permission not available on this device. You can upload a photo directly below."); });
    } else {
      setError("Live camera unavailable in this browser. Choose a photo below.");
    }
    return () => {
      active = false;
      if (streamRef.current) { streamRef.current.getTracks().forEach((t) => t.stop()); streamRef.current = null; }
    };
  }, [open]);

  if (!open) return null;

  const snapPhoto = () => {
    const v = videoRef.current;
    if (!v) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth || 1280;
    canvas.height = v.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    onCapture(canvas.toDataURL("image/jpeg", 0.88), `camera_scan_${Date.now()}.jpg`);
    onClose();
  };

  const handleFileFallback = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { if (typeof reader.result === "string") { onCapture(reader.result, file.name); onClose(); } };
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-3xl p-5 shadow-2xl border" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }} role="dialog">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2"><Camera className="w-5 h-5" style={{ color: "var(--accent)" }} /><h3 className="font-extrabold text-base">Camera Scanner (Prescription / Bill / Pill Strip)</h3></div>
          <button type="button" onClick={onClose} className="p-2 rounded-full border" style={{ borderColor: "var(--border-subtle)" }}><X className="w-4 h-4" /></button>
        </div>
        {error ? (
          <div className="rounded-2xl p-5 text-center border mb-4" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
            <p className="text-sm mb-3" style={{ color: "var(--text-secondary)" }}>{error}</p>
            <label className="inline-flex items-center gap-2 px-5 py-3 rounded-full font-bold text-sm cursor-pointer" style={{ background: "var(--accent)", color: "#ffffff" }}>
              <Upload className="w-4 h-4" /> Choose Photo From Device
              <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => handleFileFallback(e.target.files?.[0])} />
            </label>
          </div>
        ) : (
          <>
            <div className="relative rounded-2xl overflow-hidden bg-slate-950 aspect-video mb-4">
              <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
              <div className="absolute inset-4 border-2 border-dashed border-white/60 rounded-xl pointer-events-none" />
            </div>
            <div className="flex items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 px-4 py-3 rounded-full border font-bold text-sm cursor-pointer" style={{ borderColor: "var(--border-subtle)" }}>
                <Upload className="w-4 h-4" /> Upload Instead
                <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFileFallback(e.target.files?.[0])} />
              </label>
              <button type="button" onClick={snapPhoto} className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-full font-extrabold text-sm shadow-lg" style={{ background: "var(--accent)", color: "#ffffff" }}>
                <Camera className="w-5 h-5" /> Capture &amp; Attach to Audit
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
