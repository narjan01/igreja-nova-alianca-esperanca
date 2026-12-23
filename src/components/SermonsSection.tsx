import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, X, ChevronDown, ChevronLeft, ChevronRight, Maximize2, Youtube, BookOpen, Sparkles, CalendarDays, Share2 } from 'lucide-react';
import { getRecentSermons, Sermon } from '../lib/sermonsService';

/* ------------------------------------------------------------------ */
/* Resumo estruturado: interpreta a descrição do vídeo (tema, texto   */
/* base, ministrante, pontos numerados e tópicos) e monta blocos.    */
/* ------------------------------------------------------------------ */

interface SummaryBlock {
  kind: 'meta' | 'heading' | 'bullet' | 'paragraph';
  label?: string;
  text: string;
}

const META_PATTERNS: { label: string; test: RegExp }[] = [
  { label: 'Tema', test: /tema\s*:/i },
  { label: 'Texto base', test: /(vers[ií]culo|texto)\s*base\s*:/i },
  { label: 'Ministrante', test: /(ministrante|pregador|pastor|autor)\s*:/i },
];

function cleanLine(line: string): string {
  return line.replace(/^[\s*\-•·]+/, '').trim();
}

export function parseSummary(description: string): SummaryBlock[] {
  const blocks: SummaryBlock[] = [];
  for (const raw of description.split('\n')) {
    const line = cleanLine(raw);
    if (!line) continue;
    const meta = META_PATTERNS.find((m) => m.test.test(line));
    if (meta && blocks.length < 6) {
      const value = line.split(':').slice(1).join(':').trim();
      if (value) {
        blocks.push({ kind: 'meta', label: meta.label, text: value });
        continue;
      }
    }
    if (/^\d+\s*[.)]\s+/.test(line) || (/^[^\w\s]{1,4}\s/.test(line) && line.length < 90 && !/[.!?]$/.test(line))) {
      blocks.push({ kind: 'heading', text: line });
      continue;
    }
    if (/^[\s*\-•]/.test(raw)) {
      blocks.push({ kind: 'bullet', text: line });
      continue;
    }
    blocks.push({ kind: 'paragraph', text: line });
  }
  return blocks;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Data do culto vem no título (dd/mm/aaaa); published_at é a publicação. */
function sermonDate(sermon: Sermon): string {
  const m = sermon.title.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) {
    const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  return formatDate(sermon.published_at);
}

/* ------------------------------------------------------------------ */

export default function SermonsSection() {
  const [sermons, setSermons] = useState<Sermon[]>([]);
  const [playing, setPlaying] = useState<Sermon | null>(null);
  const [mode, setMode] = useState<'full' | 'mini'>('full');
  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const sectionRef = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [interacted, setInteracted] = useState(false);
  const reducedMotion = typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [sermons.length]);

  // Cards passando automaticamente, como nos outros tópicos do site
  useEffect(() => {
    if (sermons.length <= 1 || paused || playing || !visible || interacted || reducedMotion) return;
    const interval = setInterval(() => {
      setSlide((prev) => (prev + 1) % sermons.length);
    }, 6000);
    return () => clearInterval(interval);
  }, [sermons.length, paused, playing, visible, interacted, reducedMotion]);

  useEffect(() => {
    getRecentSermons(4).then((list) => {
      setSermons(list);
      // Link compartilhado (?pregacao=VIDEO_ID) abre direto na palavra
      const videoId = new URLSearchParams(window.location.search).get('pregacao');
      const target = videoId ? list.find((item) => item.video_id === videoId) : null;
      if (target) {
        setPlaying(target);
        setMode('full');
        setTimeout(() =>
          document.getElementById('pregacoes')?.scrollIntoView({ behavior: 'smooth' }), 150);
      }
    });
  }, []);

  const summary = useMemo(
    () => (playing ? parseSummary(playing.description) : []),
    [playing],
  );
  const meta = summary.filter((b) => b.kind === 'meta');
  const body = summary.filter((b) => b.kind !== 'meta');

  const current = sermons[slide] || sermons[0] || null;

  if (sermons.length === 0 && !playing) {
    // Skeleton com a altura da seção para não empurrar o conteúdo (CLS)
    return (
      <section id="pregacoes" className="max-w-6xl mx-auto px-4 sm:px-6 w-full space-y-4 sm:space-y-6 scroll-mt-[68px] lg:scroll-mt-32" aria-hidden="true">
        <div className="h-8 w-64 rounded-xl bg-zinc-900 animate-pulse" />
        <div className="w-full aspect-[16/9] sm:aspect-[21/9] rounded-3xl bg-zinc-900 animate-pulse" />
      </section>
    );
  }

  const open = (sermon: Sermon) => {
    setPlaying(sermon);
    setMode('full');
  };

  const share = async (sermon: Sermon) => {
    const url = `${window.location.origin}/?pregacao=${sermon.video_id}#pregacoes`;
    const blocks = parseSummary(sermon.description);
    const meta = blocks.filter((b) => b.kind === 'meta');
    const tema = meta.find((b) => b.label === 'Tema')?.text;
    const textoBase = meta.find((b) => b.label === 'Texto base')?.text;
    const ministrante = meta.find((b) => b.label === 'Ministrante')?.text;
    const lines = [
      `📖 ${sermon.title}`,
      tema ? `Tema: ${tema}` : null,
      textoBase ? `Texto base: ${textoBase}` : null,
      ministrante ? `Ministrante: ${ministrante}` : null,
      '',
      'Assista à pregação e leia o resumo completo no site da Igreja Nova Aliança Esperança:',
      url,
    ].filter((line) => line !== null);
    const text = lines.join('\n');
    try {
      if (navigator.share) await navigator.share({ title: sermon.title, text, url });
      else await navigator.clipboard.writeText(text);
    } catch {
      /* compartilhamento cancelado */
    }
  };

  return (
    <section id="pregacoes" ref={sectionRef} onPointerDown={() => setInteracted(true)} className="max-w-6xl mx-auto px-4 sm:px-6 w-full space-y-4 sm:space-y-6 scroll-mt-[68px] lg:scroll-mt-32">
      <div className="space-y-1.5 pb-1 border-b border-zinc-800/80">
        <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-red-500/10 text-red-400 text-xs font-bold border border-red-500/20">
          <Youtube className="w-3.5 h-3.5" />
          <span>Direto do nosso canal</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
          Pregações Recentes
        </h2>
        <p className="text-xs sm:text-sm text-zinc-400">
          Assista às últimas mensagens ministradas na Nova Aliança Esperança, com o resumo de cada palavra.
        </p>
      </div>

      {current && (
        <div
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onTouchStart={() => setPaused(true)}
          onTouchEnd={() => setPaused(false)}
        >
          <article className="relative rounded-2xl sm:rounded-3xl overflow-hidden border border-zinc-800 hover:border-red-500/40 transition shadow-2xl bg-zinc-900">
            <button
              onClick={() => open(current)}
              className="block w-full text-left cursor-pointer"
              aria-label={`Assistir: ${current.title}`}
            >
              <div className="relative aspect-video sm:aspect-[21/9] overflow-hidden">
                <img
                  key={current.video_id}
                  src={`https://i.ytimg.com/vi/${current.video_id}/maxresdefault.jpg`}
                  onError={(e) => { const img = e.currentTarget; if (!img.src.includes('hqdefault')) img.src = `https://i.ytimg.com/vi/${current.video_id}/hqdefault.jpg`; }}
                  onLoad={(e) => { const img = e.currentTarget; if (img.naturalWidth <= 120 && !img.src.includes('hqdefault')) img.src = `https://i.ytimg.com/vi/${current.video_id}/hqdefault.jpg`; }}
                  alt={current.title}
                  className="w-full h-full object-cover animate-in fade-in duration-700"
                />
                <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-red-600/95 text-white flex items-center justify-center shadow-2xl hover:scale-110 transition">
                    <Play className="w-6 h-6 fill-current ml-0.5" />
                  </span>
                </span>
                <span className="absolute bottom-0 left-0 right-0 p-4 sm:p-6 space-y-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-white/90 bg-red-600/90 rounded-full px-2.5 py-0.5">
                    <CalendarDays className="w-3 h-3" />
                    {sermonDate(current)} · {slide + 1} de {sermons.length}
                  </span>
                  <span className="block text-lg sm:text-2xl font-black text-white leading-tight line-clamp-2">
                    {current.title}
                  </span>
                  <span className="block text-xs sm:text-sm text-zinc-300 line-clamp-2 max-w-2xl">
                    {parseSummary(current.description).find((b) => b.label === 'Tema')?.text ||
                      cleanLine(current.description.split('\n')[0] || '')}
                  </span>
                </span>
              </div>
            </button>

            {sermons.length > 1 && (
              <>
                <button
                  onClick={() => setSlide((prev) => (prev - 1 + sermons.length) % sermons.length)}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/60 hover:bg-black/85 text-white border border-white/20 transition cursor-pointer"
                  title="Pregação anterior"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  onClick={() => setSlide((prev) => (prev + 1) % sermons.length)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/60 hover:bg-black/85 text-white border border-white/20 transition cursor-pointer"
                  title="Próxima pregação"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </article>

          {sermons.length > 1 && (
            <div className="flex items-center justify-center gap-2 pt-3">
              {sermons.map((sermon, idx) => (
                <button
                  key={sermon.video_id}
                  onClick={() => setSlide(idx)}
                  className={
                    idx === slide
                      ? 'h-2.5 w-8 rounded-full bg-red-500 transition-all cursor-pointer'
                      : 'h-2.5 w-2.5 rounded-full bg-zinc-700 hover:bg-zinc-500 transition-all cursor-pointer'
                  }
                  title={`Ver pregação ${idx + 1}: ${sermon.title}`}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ---------------- Player: tela cheia da pregação / miniplayer ---------------- */}
      {playing && (
        <>
          {mode === 'full' && (
            <div className="fixed inset-0 z-40 bg-zinc-950/97 backdrop-blur overflow-y-auto">
              <div className="max-w-3xl mx-auto px-4 pt-[calc(56.25vw+3.5rem)] sm:pt-[calc(min(56.25vw,28rem)+4rem)] pb-16">
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <h3 className="text-lg sm:text-2xl font-black text-white leading-tight">
                        {playing.title}
                      </h3>
                      <p className="text-xs text-zinc-400 inline-flex items-center gap-1">
                        <CalendarDays className="w-3.5 h-3.5" />
                        {sermonDate(playing)} · Nova Aliança Esperança
                      </p>
                    </div>
                    <button
                      onClick={() => share(playing)}
                      className="shrink-0 p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 transition cursor-pointer"
                      title="Compartilhar pregação"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                  </div>

                  {meta.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {meta.map((m) => (
                        <div
                          key={m.label}
                          className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3.5 py-2.5"
                        >
                          <p className="text-[10px] font-black uppercase tracking-wider text-amber-400">
                            {m.label}
                          </p>
                          <p className="text-sm font-semibold text-amber-50 leading-snug">{m.text}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="rounded-2xl bg-zinc-900/80 border border-zinc-800 p-4 sm:p-6 space-y-3">
                    <p className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-zinc-400">
                      <BookOpen className="w-3.5 h-3.5" /> Resumo da palavra
                    </p>
                    {body.map((block, i) => {
                      if (block.kind === 'heading') {
                        return (
                          <h4
                            key={i}
                            className="pt-2 text-base sm:text-lg font-extrabold text-white leading-snug flex gap-2"
                          >
                            <Sparkles className="w-4 h-4 mt-1 shrink-0 text-amber-400" />
                            <span>{block.text}</span>
                          </h4>
                        );
                      }
                      if (block.kind === 'bullet') {
                        return (
                          <p key={i} className="pl-4 relative text-sm sm:text-[15px] leading-relaxed text-zinc-300">
                            <span className="absolute left-0 top-[0.55em] w-1.5 h-1.5 rounded-full bg-red-500" />
                            {block.text}
                          </p>
                        );
                      }
                      return (
                        <p key={i} className="text-sm sm:text-[15px] leading-relaxed text-zinc-300">
                          {block.text}
                        </p>
                      );
                    })}
                    {body.length === 0 && (
                      <p className="text-sm text-zinc-400">
                        Resumo em breve. Assista à mensagem completa no player acima.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Vídeo: mesma estrutura nos dois modos, para não reiniciar ao minimizar */}
          <div
            className={
              mode === 'full'
                ? 'fixed top-0 left-0 right-0 z-50 bg-black shadow-2xl'
                : 'fixed bottom-4 right-4 z-50 w-64 sm:w-80 rounded-2xl overflow-hidden bg-black shadow-2xl border border-zinc-700'
            }
          >
            <div className={mode === 'full' ? 'max-w-3xl mx-auto' : ''}>
              <div className="aspect-video w-full max-h-[28rem] mx-auto">
                <iframe
                  key={playing.video_id}
                  src={`https://www.youtube.com/embed/${playing.video_id}?autoplay=1&rel=0`}
                  title={playing.title}
                  className="w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                />
              </div>
              <div className="flex items-center justify-between gap-2 px-3 py-2 bg-zinc-950">
                <span className="text-xs font-bold text-zinc-200 truncate">{playing.title}</span>
                <span className="flex gap-1.5 shrink-0">
                  {mode === 'full' ? (
                    <button
                      onClick={() => setMode('mini')}
                      className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-200 transition cursor-pointer"
                      title="Minimizar (miniplayer)"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      onClick={() => setMode('full')}
                      className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-200 transition cursor-pointer"
                      title="Expandir"
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    onClick={() => setPlaying(null)}
                    className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-200 transition cursor-pointer"
                    title="Fechar"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </span>
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
