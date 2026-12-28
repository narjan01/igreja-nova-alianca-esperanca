import React, { useMemo, useState } from 'react';
import { Copy, CheckCircle2, Share2, HeartHandshake, Smartphone, Volume2, VolumeX } from 'lucide-react';
import { SiteSettings } from '../lib/siteSettingsService';
import { buildPixPayload } from '../lib/pix';

const SUGGESTED = [20, 50, 100, 200];

export const ObraSection: React.FC<{ settings: SiteSettings }> = ({ settings }) => {
  const [amount, setAmount] = useState<number>(50);
  const [custom, setCustom] = useState('');
  const [copied, setCopied] = useState(false);
  const [muted, setMuted] = useState(true);

  const effective = custom ? parseFloat(custom.replace(',', '.')) || 0 : amount;
  const payload = useMemo(
    () => buildPixPayload({ key: settings.obraPixKey, name: settings.obraPixName, city: 'JOAO PESSOA', amount: effective > 0 ? effective : undefined }),
    [settings.obraPixKey, settings.obraPixName, effective],
  );
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=8&data=${encodeURIComponent(payload)}`;
  const pct = settings.obraGoal > 0 ? Math.min(100, Math.round((settings.obraRaised / settings.obraGoal) * 100)) : 0;
  const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  const copy = async () => {
    try { await navigator.clipboard.writeText(payload); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* ignore */ }
  };
  const copyAndOpenBank = async () => {
    await copy();
    // Não há link universal do Pix: copia o código e tenta abrir o app do banco.
    // Se nenhum app responder, o código já está copiado para colar manualmente.
    setTimeout(() => { window.location.href = 'pix://'; }, 350);
  };
  const share = async () => {
    const text = `🏗️ ${settings.obraTitle}\n\n${settings.obraText}\n\nContribua pelo Pix direto no site:\nhttps://novaliancaesperancajp.com.br/#obra`;
    if (navigator.share) { try { await navigator.share({ text }); return; } catch { /* cancelado */ } }
    try { await navigator.clipboard.writeText(text); } catch { /* ignore */ }
  };

  return (
    <section id="obra" className="max-w-6xl mx-auto px-4 sm:px-6 w-full scroll-mt-[68px] lg:scroll-mt-32">
      <div className="rounded-3xl overflow-hidden border border-emerald-500/30 bg-gradient-to-br from-emerald-950 via-zinc-900 to-zinc-950 shadow-2xl shadow-emerald-950/40 grid md:grid-cols-[260px_1fr] xl:grid-cols-[280px_1fr_340px]">
        <div className="p-6 sm:p-8 flex items-start justify-center bg-zinc-950/40">
          {settings.obraVideoUrl && (
            <div className="relative w-full max-w-[280px]">
              <video src={settings.obraVideoUrl} autoPlay muted={muted} loop playsInline
                className="w-full aspect-[9/16] object-cover rounded-3xl border border-emerald-500/30 shadow-2xl bg-black" />
              <button onClick={() => setMuted(!muted)} aria-label={muted ? 'Liberar áudio' : 'Mutar'}
                className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-black/70 backdrop-blur text-white text-[11px] font-black cursor-pointer">
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                {muted ? 'Liberar áudio' : 'Mutar'}
              </button>
            </div>
          )}
        </div>

        <div className="p-6 sm:p-10 space-y-4">
          <p className="text-[11px] font-black uppercase tracking-widest text-emerald-400 flex items-center gap-1.5">
            <HeartHandshake className="w-4 h-4" /> Novo Templo
          </p>
          <h2 className="text-3xl sm:text-4xl font-black text-white leading-tight">{settings.obraTitle}</h2>
          <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">{settings.obraText}</p>

          {settings.obraGoal > 0 && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-emerald-300">{brl(settings.obraRaised)} arrecadados</span>
                <span className="text-zinc-400">Meta {brl(settings.obraGoal)} · {pct}%</span>
              </div>
              <div className="h-3 rounded-full bg-zinc-800 overflow-hidden">
                <div className="h-full rounded-full bg-emerald-500 transition-all duration-700" style={{ width: `${pct}%` }} />
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {SUGGESTED.map((v) => (
              <button key={v} onClick={() => { setAmount(v); setCustom(''); }}
                className={`px-4 py-2.5 rounded-xl text-sm font-black transition cursor-pointer ${!custom && amount === v ? 'bg-emerald-600 text-white' : 'bg-zinc-900 border border-zinc-700 text-zinc-200 hover:border-emerald-500'}`}>
                {brl(v)}
              </button>
            ))}
            <input inputMode="decimal" placeholder="Outro valor" value={custom}
              onChange={(e) => setCustom(e.target.value.replace(/[^0-9.,]/g, ''))}
              className="w-28 px-3 py-2.5 rounded-xl bg-zinc-950 border border-zinc-700 text-sm font-bold text-zinc-100 outline-none focus:border-emerald-500" />
          </div>

          <div className="flex flex-wrap gap-2">
            <button onClick={copy}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black transition cursor-pointer">
              {copied ? <CheckCircle2 className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Pix copiado!' : `Copiar Pix${effective > 0 ? ` de ${brl(effective)}` : ''}`}
            </button>
            <button onClick={copyAndOpenBank}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white text-emerald-900 text-sm font-black transition cursor-pointer">
              <Smartphone className="w-4 h-4" /> Copiar e abrir o banco
            </button>
            <button onClick={share}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-100 text-sm font-bold transition cursor-pointer">
              <Share2 className="w-4 h-4 text-emerald-400" /> Compartilhar
            </button>
          </div>
          <p className="text-[11px] text-zinc-500 leading-relaxed">
            No app do banco: Pix copia e cola, confira o recebedor <strong className="text-zinc-300">{settings.obraPixName}</strong> e confirme.
          </p>
        </div>

        <div className="p-6 sm:p-8 flex flex-col items-center justify-center gap-3 bg-zinc-950/40 md:col-span-2 xl:col-span-1">
          <div className="p-3 bg-white rounded-3xl shadow-xl w-full max-w-[344px]">
            <img src={qrUrl} alt="QR Code Pix da Obra" className="w-full max-w-[320px] aspect-square" loading="lazy" />
          </div>
          <p className="text-xs text-zinc-400 text-center">Aponte a câmera do banco{effective > 0 ? <> — valor de <strong className="text-emerald-300">{brl(effective)}</strong> já preenchido</> : ''}</p>
        </div>
      </div>
    </section>
  );
};
