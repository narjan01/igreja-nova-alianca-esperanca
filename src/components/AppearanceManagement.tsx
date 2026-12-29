import React, { useEffect, useState } from 'react';
import { Palette, Save, CheckCircle2, AlertCircle, Eye, EyeOff, LayoutGrid, ArrowUp, ArrowDown } from 'lucide-react';
import { DEFAULT_SETTINGS, getSiteSettings, saveSiteSettings, SiteSettings, SECTION_LABELS } from '../lib/siteSettingsService';
import { BannerUpload } from './BannerUpload';

const PRESETS = [
  { name: 'Azul (atual)', color: '#2563eb' },
  { name: 'Roxo', color: '#7c3aed' },
  { name: 'Verde', color: '#059669' },
  { name: 'Vermelho', color: '#dc2626' },
  { name: 'Dourado', color: '#d97706' },
  { name: 'Rosa', color: '#db2777' },
  { name: 'Turquesa', color: '#0891b2' },
];

const inputCls = 'w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-sm text-zinc-100 outline-none focus:border-sky-500';

export const AppearanceManagement: React.FC = () => {
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => { getSiteSettings().then(setSettings); }, []);

  const set = <K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) =>
    setSettings((s) => ({ ...s, [key]: value }));


  const SECTION_VISIBILITY: Record<string, keyof SiteSettings> = {
    banner: 'showBanner', obra: 'showObra', pregacoes: 'showSermons',
    noticias: 'showNews', programacao: 'showSchedule', localizacao: 'showLocation',
  };
  const moveSection = (index: number, dir: -1 | 1) => {
    const order = [...(settings.sectionOrder?.length ? settings.sectionOrder : DEFAULT_SETTINGS.sectionOrder)];
    const target = index + dir;
    if (target < 0 || target >= order.length) return;
    [order[index], order[target]] = [order[target], order[index]];
    set('sectionOrder', order);
  };

  const save = async () => {
    setBusy(true); setNotice(null);
    try {
      await saveSiteSettings(settings);
      setNotice('Aparência salva! Recarregue a página inicial para ver como ficou.');
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Erro ao salvar.');
    } finally { setBusy(false); }
  };

  const Toggle: React.FC<{ label: string; hint: string; k: keyof SiteSettings }> = ({ label, hint, k }) => (
    <label className="flex items-center justify-between gap-3 rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-3 cursor-pointer">
      <span>
        <span className="block text-sm font-bold text-zinc-100">{label}</span>
        <span className="block text-[11px] text-zinc-500">{hint}</span>
      </span>
      <input type="checkbox" className="w-5 h-5 shrink-0" checked={Boolean(settings[k])}
        onChange={(e) => set(k, e.target.checked as never)} />
    </label>
  );

  return (
    <div className="space-y-5">
      <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-6 space-y-4">
        <h3 className="text-base font-black text-white flex items-center gap-2"><Palette className="w-5 h-5 text-sky-400" /> Cor principal do site</h3>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button key={p.color} onClick={() => set('brandColor', p.color)}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold transition ${settings.brandColor === p.color ? 'border-white text-white' : 'border-zinc-800 text-zinc-300'}`}>
              <span className="w-4 h-4 rounded-full" style={{ background: p.color }} />{p.name}
            </button>
          ))}
          <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-zinc-800 text-xs font-bold text-zinc-300 cursor-pointer">
            <input type="color" value={settings.brandColor} onChange={(e) => set('brandColor', e.target.value)} className="w-6 h-6 bg-transparent cursor-pointer" />
            Outra cor
          </label>
        </div>
        <div className="rounded-2xl p-4 text-white text-sm font-bold" style={{ background: settings.brandColor }}>
          Prévia: botões e destaques ficam nesta cor
        </div>
      </div>

      <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-6 space-y-4">
        <h3 className="text-base font-black text-white">Banner da página inicial</h3>
        <BannerUpload onUploaded={(url) => set('bannerUrl', url)} />
        <input className={inputCls} placeholder="Ou cole o endereço da imagem do banner (URL)" value={settings.bannerUrl}
          onChange={(e) => set('bannerUrl', e.target.value)} />
        {settings.bannerUrl && <img src={settings.bannerUrl} alt="Banner" className="rounded-2xl w-full max-h-48 object-cover border border-zinc-800" />}
        <p className="text-[11px] text-zinc-500">Cole o link de uma imagem (ex.: enviada no Supabase Storage ou outro site). Padrão: /banner.png</p>
      </div>

      <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-6 space-y-4">
        <h3 className="text-base font-black text-white">Barra de aviso no topo</h3>
        <Toggle label="Mostrar barra de aviso" hint="Faixa colorida no topo do site, ótima para eventos" k="announcementEnabled" />
        <input className={inputCls} placeholder="Texto do aviso (ex.: Vigília sábado às 22h!)" value={settings.announcementText}
          onChange={(e) => set('announcementText', e.target.value)} />
        <input className={inputCls} placeholder="Link ao tocar no aviso (opcional)" value={settings.announcementLink}
          onChange={(e) => set('announcementLink', e.target.value)} />
      </div>

      <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-6 space-y-3">
        <h3 className="text-base font-black text-white flex items-center gap-2"><Eye className="w-5 h-5 text-sky-400" /> Seções da página inicial</h3>
        <Toggle label="Pregações Recentes" hint="Carrossel de palavras do YouTube" k="showSermons" />
        <Toggle label="Notícias e comunicados" hint="Cards de notícias da igreja" k="showNews" />
        <Toggle label="Programação semanal" hint="Cultos fixos e eventos da inChurch" k="showSchedule" />
        <Toggle label="Onde estamos" hint="Endereço e mapa" k="showLocation" />
      </div>

      <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-6 space-y-4">
        <h3 className="text-base font-black text-white">Texto do rodapé</h3>
        <input className={inputCls} placeholder="Ex.: Uma igreja para pertencer" value={settings.footerText}
          onChange={(e) => set('footerText', e.target.value)} />
      </div>


      <div className="bg-zinc-900/80 border border-emerald-500/30 rounded-3xl p-6 space-y-4">
        <h3 className="text-base font-black text-white">Obra do Novo Templo (doações Pix)</h3>
        <Toggle label="Mostrar seção da Obra" hint="Seção de doações + botão flutuante Contribuir no celular" k="showObra" />
        <input className={inputCls} placeholder="Título" value={settings.obraTitle} onChange={(e) => set('obraTitle', e.target.value)} />
        <textarea className={inputCls} rows={3} placeholder="Texto da campanha" value={settings.obraText} onChange={(e) => set('obraText', e.target.value)} />
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-xs font-bold text-zinc-400 space-y-1">Meta (R$, 0 = sem barra)
            <input type="number" min="0" className={inputCls} value={settings.obraGoal || ''} onChange={(e) => set('obraGoal', Number(e.target.value) || 0)} />
          </label>
          <label className="text-xs font-bold text-zinc-400 space-y-1">Já arrecadado (R$)
            <input type="number" min="0" className={inputCls} value={settings.obraRaised || ''} onChange={(e) => set('obraRaised', Number(e.target.value) || 0)} />
          </label>
        </div>
        <label className="text-xs font-bold text-zinc-400 space-y-1 block">Chave Pix da obra
          <input className={inputCls} value={settings.obraPixKey} onChange={(e) => set('obraPixKey', e.target.value)} />
        </label>
        <label className="text-xs font-bold text-zinc-400 space-y-1 block">Vídeo da obra (URL, roda em looping; vazio = sem vídeo)
          <input className={inputCls} value={settings.obraVideoUrl} onChange={(e) => set('obraVideoUrl', e.target.value)} />
        </label>
        <label className="text-xs font-bold text-zinc-400 space-y-1 block">Nome do recebedor (como aparece no banco)
          <input className={inputCls} value={settings.obraPixName} onChange={(e) => set('obraPixName', e.target.value)} />
        </label>
      </div>


      <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-6 space-y-4">
        <h3 className="text-base font-black text-white flex items-center gap-2">
          <LayoutGrid className="w-4 h-4 text-sky-400" /> Ordem das seções da página inicial
        </h3>
        <p className="text-xs text-zinc-400">Use as setas para mudar a ordem em que cada parte aparece no site. O olho mostra ou esconde a seção.</p>
        <div className="space-y-2">
          {(settings.sectionOrder?.length ? settings.sectionOrder : DEFAULT_SETTINGS.sectionOrder).map((id, i, arr) => {
            const visKey = SECTION_VISIBILITY[id];
            const visible = visKey ? Boolean(settings[visKey]) : true;
            return (
              <div key={id} className={`flex items-center gap-2 rounded-2xl border px-3 py-2.5 ${visible ? 'border-zinc-700 bg-zinc-950' : 'border-zinc-800 bg-zinc-950/50 opacity-60'}`}>
                <span className="text-xs font-black text-sky-400 w-5">{i + 1}º</span>
                <span className="flex-1 text-sm font-bold text-zinc-100">{SECTION_LABELS[id] || id}</span>
                <button onClick={() => visKey && set(visKey, !visible)} title={visible ? 'Esconder seção' : 'Mostrar seção'}
                  className="p-2 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-200 cursor-pointer">
                  {visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                </button>
                <button onClick={() => moveSection(i, -1)} disabled={i === 0} title="Subir"
                  className="p-2 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-200 disabled:opacity-30 cursor-pointer">
                  <ArrowUp className="w-4 h-4" />
                </button>
                <button onClick={() => moveSection(i, 1)} disabled={i === arr.length - 1} title="Descer"
                  className="p-2 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-200 disabled:opacity-30 cursor-pointer">
                  <ArrowDown className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <button onClick={save} disabled={busy}
        className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-black transition cursor-pointer">
        <Save className="w-4 h-4" />{busy ? 'Salvando...' : 'Salvar aparência'}
      </button>
      {notice && (
        <div className="flex items-start gap-2 text-xs text-zinc-300 bg-zinc-950 border border-zinc-800 rounded-2xl p-3.5">
          {notice.startsWith('Aparência salva') ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> : <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />}
          <span>{notice}</span>
        </div>
      )}
    </div>
  );
};
