import React, { useRef, useState } from 'react';
import { Upload, X, ZoomIn, CheckCircle2, AlertCircle } from 'lucide-react';
import { getSupabase } from '../lib/supabase';

const OUT_W = 1920;
const OUT_H = 768; // 2.5:1, proporção do banner no site
const MAX_BYTES = 5 * 1024 * 1024;

export const BannerUpload: React.FC<{ onUploaded: (url: string) => void }> = ({ onUploaded }) => {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [drag, setDrag] = useState<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const pick = (file: File) => {
    setNotice(null);
    if (!file.type.startsWith('image/')) { setNotice('Escolha um arquivo de imagem (JPG, PNG ou WebP).'); return; }
    if (file.size > MAX_BYTES) { setNotice(`Arquivo de ${(file.size / 1024 / 1024).toFixed(1)} MB — o limite é 5 MB. Comprima a imagem e tente de novo.`); return; }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => { setImg(image); setZoom(1); setOffset({ x: 0, y: 0 }); draw(image, 1, { x: 0, y: 0 }); };
    image.onerror = () => setNotice('Não consegui abrir essa imagem.');
    image.src = url;
  };

  const draw = (image: HTMLImageElement, z: number, off: { x: number; y: number }) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const scale = Math.max(OUT_W / image.width, OUT_H / image.height) * z;
    const w = image.width * scale;
    const h = image.height * scale;
    const x = (OUT_W - w) / 2 + off.x;
    const y = (OUT_H - h) / 2 + off.y;
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, OUT_W, OUT_H);
    ctx.drawImage(image, x, y, w, h);
  };

  const update = (z: number, off: { x: number; y: number }) => {
    setZoom(z); setOffset(off);
    if (img) draw(img, z, off);
  };

  const confirm = async () => {
    const canvas = canvasRef.current;
    const supabase = getSupabase();
    if (!canvas || !supabase) return;
    setBusy(true); setNotice(null);
    try {
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.88));
      if (!blob) throw new Error('Não consegui gerar a imagem enquadrada.');
      const path = `banner-${Date.now()}.jpg`;
      const { error } = await supabase.storage.from('site-media').upload(path, blob, { contentType: 'image/jpeg', upsert: true });
      if (error) throw new Error(error.message);
      const { data } = supabase.storage.from('site-media').getPublicUrl(path);
      onUploaded(data.publicUrl);
      setImg(null);
      setNotice('Banner enviado e enquadrado! Toque em "Salvar aparência" para publicar.');
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Erro no upload.');
    } finally { setBusy(false); }
  };

  return (
    <div className="space-y-3">
      <input ref={fileRef} type="file" accept="image/*" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) pick(f); e.target.value = ''; }} />
      <button onClick={() => fileRef.current?.click()}
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black transition cursor-pointer">
        <Upload className="w-4 h-4" /> Enviar novo banner
      </button>
      <p className="text-[11px] text-zinc-500">
        Dimensão ideal: <strong className="text-zinc-300">1920 × 768 px</strong> (proporção 2,5:1). Máximo <strong className="text-zinc-300">5 MB</strong>.
        Se a imagem for de outro tamanho, você enquadra aqui antes de enviar — ela é salva já no formato certo.
      </p>

      {img && (
        <div className="space-y-3 rounded-2xl border border-sky-500/30 bg-zinc-950 p-4">
          <p className="text-xs font-bold text-zinc-200">Enquadre o banner: arraste a imagem e ajuste o zoom</p>
          <canvas ref={canvasRef} width={OUT_W} height={OUT_H}
            className="w-full rounded-xl border border-zinc-800 cursor-grab active:cursor-grabbing touch-none"
            onPointerDown={(e) => setDrag({ sx: e.clientX, sy: e.clientY, ox: offset.x, oy: offset.y })}
            onPointerMove={(e) => {
              if (!drag || !canvasRef.current) return;
              const rect = canvasRef.current.getBoundingClientRect();
              const factor = OUT_W / rect.width;
              update(zoom, { x: drag.ox + (e.clientX - drag.sx) * factor, y: drag.oy + (e.clientY - drag.sy) * factor });
            }}
            onPointerUp={() => setDrag(null)}
            onPointerLeave={() => setDrag(null)} />
          <label className="flex items-center gap-2 text-xs font-bold text-zinc-300">
            <ZoomIn className="w-4 h-4 text-sky-400" />
            <input type="range" min={1} max={3} step={0.01} value={zoom} className="flex-1"
              onChange={(e) => update(Number(e.target.value), offset)} />
            {Math.round(zoom * 100)}%
          </label>
          <div className="flex gap-2">
            <button onClick={confirm} disabled={busy}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-black cursor-pointer">
              <CheckCircle2 className="w-4 h-4" />{busy ? 'Enviando...' : 'Usar este enquadramento'}
            </button>
            <button onClick={() => setImg(null)} disabled={busy}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-200 text-xs font-bold cursor-pointer">
              <X className="w-4 h-4" /> Cancelar
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div className="flex items-start gap-2 text-xs text-zinc-300 bg-zinc-950 border border-zinc-800 rounded-2xl p-3.5">
          {notice.startsWith('Banner enviado') ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> : <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />}
          <span>{notice}</span>
        </div>
      )}
    </div>
  );
};
