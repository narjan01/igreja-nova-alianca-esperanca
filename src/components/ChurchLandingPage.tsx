import React, { useState, useEffect, useRef } from 'react';
import { ChurchEvent, ChurchNews } from '../types';
import { ChurchDataService } from '../lib/churchDataService';
import SermonsSection from './SermonsSection';
import { ObraSection } from './ObraSection';
import { cachedSettings, getSiteSettings, SiteSettings } from '../lib/siteSettingsService';
import { 
  Church, 
  Calendar, 
  MapPin, 
  Clock, 
  HeartHandshake, 
  ArrowRight, 
  ExternalLink, 
  ShieldCheck, 
  Share2, 
  X, 
  BookOpen, 
  ChevronLeft,
  ChevronRight, 
  Navigation, 
  Youtube, 
  Instagram, 
  Menu,
  Heart,
  Flag,
  Telescope,
  Sprout,
  Zap,
  Shield,
  Feather,
  Eye,
  Layers,
  Globe,
  Cake,
  Users,
  Compass,
  Info,
  Sparkles,
  Newspaper,
  Quote,
  Home,
  MoreHorizontal,
  PlayCircle
} from 'lucide-react';

interface ChurchLandingPageProps {
  onGoToAdmin?: () => void;
}

const GOOGLE_MAPS_LOCATION_URL = "https://share.google/jDtcY6Ae8UcT0mPAC";
const YOUTUBE_URL = "https://www.youtube.com/@NVAEsperançaJPPB";
const INSTAGRAM_URL = "https://www.instagram.com/novaaliancaesperancajp/";

type TabType = 'inicio' | 'sobre' | 'missao' | 'pilares';

// Programação fixa semanal da igreja local. Ela é exibida sempre,
// independente de haver eventos especiais cadastrados na inChurch:
// visitante nunca deve encontrar a seção de programação vazia.
const WEEKLY_SCHEDULE = [
  {
    weekday: 0, // domingo — o tipo do culto muda conforme a semana do mês
    dayLabel: 'Domingo',
    time: '18h',
    title: 'Culto de Domingo',
    description: 'Celebração principal da semana, com louvor, Palavra e comunhão para toda a família.',
  },
  {
    weekday: 3, // quarta
    dayLabel: 'Quarta-feira',
    time: '19h30',
    title: 'Quarta de Ensino',
    description: 'Estudo e ensino das Escrituras para crescer com raízes profundas na Palavra.',
  },
  {
    weekday: 6, // sábado
    dayLabel: 'Sábado',
    time: '19h',
    title: 'Aliança Jovem',
    description: 'Jovens e adolescentes conectados: louvor, Palavra e comunhão.',
  },
] as const;

/** Próxima ocorrência (hoje, se ainda não passou do horário) de um dia da semana. */
const nextOccurrence = (weekday: number, time: string): { date: Date; label: string } => {
  const [hour, minute = 0] = time.replace('h', ':').split(':').map(Number);
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute);
  let addDays = (weekday - now.getDay() + 7) % 7;
  if (addDays === 0 && next.getTime() <= now.getTime()) addDays = 7;
  next.setDate(next.getDate() + addDays);
  const formatted = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(next);
  return { date: next, label: addDays === 0 ? `hoje, ${formatted}` : formatted };
};

/**
 * Tipo do culto de domingo conforme a semana do mês (cronograma interno,
 * não exibido como tabela): 1ª Missões, 2ª Ceia, 3ª Atos de Justiça,
 * 4ª Família, 5ª Celebração (quando houver).
 */
const SUNDAY_SERVICES = [
  { title: 'Culto de Missões', description: 'Domingo de missões: coração voltado para as nações, intercessão e envio.' },
  { title: 'Culto de Ceia', description: 'Celebração da Santa Ceia do Senhor, com louvor, Palavra e comunhão à mesa.' },
  { title: 'Culto de Atos de Justiça', description: 'Domingo de Atos de Justiça: fé viva, compaixão e serviço prático ao próximo.' },
  { title: 'Culto da Família', description: 'Celebração principal da semana, com louvor, Palavra e comunhão para toda a família.' },
  { title: 'Culto de Celebração', description: 'Domingo de celebração e gratidão a Deus por tudo o que Ele tem feito.' },
] as const;

const sundayServiceFor = (date: Date) => {
  const weekOfMonth = Math.ceil(date.getDate() / 7); // 1..5
  return SUNDAY_SERVICES[Math.min(weekOfMonth, 5) - 1];
};


/** Cultos fixos ordenados pela próxima ocorrência (hoje primeiro). */
/** Descrição vazia/placeholder da inChurch vira convite genérico. */
const cleanEventDescription = (description?: string | null): string => {
  const text = (description || '').replace(/\s+/g, ' ').trim()
    .replace(/\.{4,}$/, '…');
  if (!text || /^descri(ç|c)(ã|a)o\.?$/i.test(text)) {
    return 'Clique para conferir todos os detalhes e informações deste momento especial conosco.';
  }
  return text;
};

const sortedWeeklySchedule = () =>
  WEEKLY_SCHEDULE.map((item) => {
    const next = nextOccurrence(item.weekday, item.time);
    const sunday = item.weekday === 0 ? sundayServiceFor(next.date) : null;
    return {
      ...item,
      next,
      isToday: next.label.startsWith('hoje'),
      title: sunday ? sunday.title : item.title,
      description: sunday ? sunday.description : item.description,
    };
  }).sort((a, b) => a.next.date.getTime() - b.next.date.getTime());

export const ChurchLandingPage: React.FC<ChurchLandingPageProps> = ({ 
  onGoToAdmin 
}) => {
  const tabFromHash = (): TabType => {
    const h = window.location.hash.replace('#', '');
    return (['sobre', 'missao', 'pilares'] as TabType[]).includes(h as TabType)
      ? (h as TabType) : 'inicio';
  };
  const [activeTab, setActiveTabState] = useState<TabType>(() =>
    typeof window === 'undefined' ? 'inicio' : tabFromHash());
  const setActiveTab = (tab: TabType) => {
    setActiveTabState(tab);
    const hash = tab === 'inicio' ? '' : `#${tab}`;
    if (window.location.hash !== hash) {
      history.pushState(null, '', `${window.location.pathname}${hash}`);
    }
    window.scrollTo({ top: 0 });
  };
  useEffect(() => {
    const onPop = () => { setActiveTabState(tabFromHash()); window.scrollTo({ top: 0 }); };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const [settings, setSettings] = useState<SiteSettings>(() => cachedSettings());
  useEffect(() => { getSiteSettings().then(setSettings); }, []);
  const [events, setEvents] = useState<ChurchEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [selectedEvent, setSelectedEvent] = useState<ChurchEvent | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showMatrizModal, setShowMatrizModal] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const weeklySchedule = sortedWeeklySchedule();
  const nextService = weeklySchedule[0];
  const newsSectionRef = useRef<HTMLElement | null>(null);
  const eventsSectionRef = useRef<HTMLElement | null>(null);
  const [newsVisible, setNewsVisible] = useState(false);
  const [eventsVisible, setEventsVisible] = useState(false);
  const [newsInteracted, setNewsInteracted] = useState(false);
  const [eventsInteracted, setEventsInteracted] = useState(false);
  const reducedMotion = typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Autoplay só com a seção visível na tela (desktop; no mobile é swipe)
  useEffect(() => {
    const watch = (el: HTMLElement | null, set: (v: boolean) => void) => {
      if (!el) return () => {};
      const io = new IntersectionObserver(
        ([entry]) => set(entry.isIntersecting),
        { threshold: 0.35 },
      );
      io.observe(el);
      return () => io.disconnect();
    };
    const offNews = watch(newsSectionRef.current, setNewsVisible);
    const offEvents = watch(eventsSectionRef.current, setEventsVisible);
    return () => { offNews(); offEvents(); };
  }, [activeTab]);

  const goToSection = (id: string) => {
    setActiveTab('inicio');
    setMoreOpen(false);
    requestAnimationFrame(() =>
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }));
  };


  // Estado das Notícias Habilitadas
  const [news, setNews] = useState<ChurchNews[]>([]);
  const [loadingNews, setLoadingNews] = useState(true);
  const [selectedNews, setSelectedNews] = useState<ChurchNews | null>(null);
  const [currentNewsSlide, setCurrentNewsSlide] = useState(0);
  const [isNewsPaused, setIsNewsPaused] = useState(false);

  // Estado do Carrossel Deslizante Grande Automático de Eventos (16:9)
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    loadEvents();
    loadNews();
  }, []);

  const loadEvents = async () => {
    setLoadingEvents(true);
    const data = await ChurchDataService.getEvents();
    setEvents(data);
    setLoadingEvents(false);
  };


  const loadNews = async () => {
    setLoadingNews(true);
    const data = await ChurchDataService.getNews();
    setNews(data);
    setLoadingNews(false);
  };


  const handleShareNews = (item: ChurchNews) => {
    const text = `Notícia: ${item.title}\n${item.summary}\n\nIgreja Nova Aliança Esperança`;
    if (navigator.share) {
      navigator.share({
        title: item.title,
        text,
        url: window.location.href,
      }).catch(() => {});
    } else {
      navigator.clipboard.writeText(text);
      alert('Notícia copiada para a área de transferência!');
    }
  };

  const formatNewsDate = (dateStr: string) => {
    if (!dateStr) return '';
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        return `${parts[2]}/${parts[1]}/${parts[0]}`;
      }
      return dateStr;
    } catch {
      return dateStr;
    }
  };

  const handleShare = (event: ChurchEvent) => {
    if (navigator.share) {
      navigator.share({
        title: event.title,
        text: event.description.slice(0, 150) + '...',
        url: window.location.href,
      }).catch(() => {});
    } else {
      navigator.clipboard.writeText(`${event.title}\n\n${event.description}\n\nLocal: ${GOOGLE_MAPS_LOCATION_URL}`);
      alert('Informações do evento copiadas para a área de transferência!');
    }
  };

  // Filtrar apenas eventos atuais ou futuros
  const now = new Date();
  const currentAndFutureEvents = events.filter((ev) => {
    if (!ev.start_datetime && !ev.end_datetime) return true;
    const end = ev.end_datetime ? new Date(ev.end_datetime) : null;
    const start = ev.start_datetime ? new Date(ev.start_datetime) : null;

    if (end && !isNaN(end.getTime())) {
      return end.getTime() >= (now.getTime() - 12 * 60 * 60 * 1000);
    }
    if (start && !isNaN(start.getTime())) {
      return start.getTime() >= (now.getTime() - 24 * 60 * 60 * 1000);
    }
    return true;
  }).sort((a, b) => {
    const timeA = a.start_datetime ? new Date(a.start_datetime).getTime() : 0;
    const timeB = b.start_datetime ? new Date(b.start_datetime).getTime() : 0;
    return timeA - timeB;
  });

  // Ajustar o slide caso o número de eventos mude
  useEffect(() => {
    if (currentSlide >= currentAndFutureEvents.length && currentAndFutureEvents.length > 0) {
      setCurrentSlide(0);
    }
  }, [currentAndFutureEvents.length]);

  // Transição automática de 1 por 1 a cada 5 segundos
  useEffect(() => {
    if (currentAndFutureEvents.length <= 1 || isPaused || activeTab !== 'inicio' || !eventsVisible || eventsInteracted || reducedMotion) return;
    
    const interval = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % currentAndFutureEvents.length);
    }, 5000);

    return () => clearInterval(interval);
  }, [currentAndFutureEvents.length, isPaused, activeTab, eventsVisible, eventsInteracted, reducedMotion]);


  // Autoplay para Notícias (6 segundos)
  useEffect(() => {
    if (news.length <= 1 || isNewsPaused || activeTab !== 'inicio' || !newsVisible || newsInteracted || reducedMotion) return;
    const interval = setInterval(() => {
      setCurrentNewsSlide((prev) => (prev + 1) % news.length);
    }, 6000);
    return () => clearInterval(interval);
  }, [news.length, isNewsPaused, activeTab, newsVisible, newsInteracted, reducedMotion]);

  useEffect(() => {
    if (currentNewsSlide >= news.length && news.length > 0) {
      setCurrentNewsSlide(0);
    }
  }, [news.length, currentNewsSlide]);

  const handlePrevNewsSlide = () => {
    setCurrentNewsSlide((prev) => (prev - 1 + news.length) % news.length);
  };

  const handleNextNewsSlide = () => {
    setCurrentNewsSlide((prev) => (prev + 1) % news.length);
  };

  const handlePrevSlide = () => {
    setCurrentSlide((prev) => (prev - 1 + currentAndFutureEvents.length) % currentAndFutureEvents.length);
  };

  const handleNextSlide = () => {
    setCurrentSlide((prev) => (prev + 1) % currentAndFutureEvents.length);
  };

  const formatEventDate = (datetimeStr?: string | null) => {
    if (!datetimeStr) return null;
    // Sem offset na string = horário local da igreja (America/Sao_Paulo);
    // com offset/Z, converter para o fuso da igreja na exibição.
    const hasOffset = /(Z|[+-]\d{2}:?\d{2})$/.test(datetimeStr.trim());
    const d = new Date(hasOffset ? datetimeStr : `${datetimeStr.trim()}-03:00`);
    if (isNaN(d.getTime())) return null;
    const yearInTz = Number(new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Sao_Paulo', year: 'numeric',
    }).format(d));
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      ...(yearInTz !== new Date().getFullYear() ? { year: 'numeric' as const } : {}),
      hour: '2-digit',
      minute: '2-digit'
    }).format(d);
  };

  const currentNewsItem = news[currentNewsSlide] || null;
  const currentEvent = currentAndFutureEvents[currentSlide] || null;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col font-sans selection:bg-blue-500/30 selection:text-blue-200">
      <h1 className="sr-only">Igreja Nova Aliança Esperança — João Pessoa / PB</h1>
      <style>{`
        .bg-blue-600 { background-color: ${settings.brandColor} !important; }
        .text-sky-400 { color: ${settings.brandColor} !important; filter: brightness(1.5); }
        ${!settings.showNews ? '#noticias { display: none !important; }' : ''}
        ${!settings.showSchedule ? '#programacao { display: none !important; }' : ''}
        ${!settings.showLocation ? '#localizacao { display: none !important; }' : ''}
        ${!settings.showBanner ? '#banner { display: none !important; }' : ''}
        .home-sections { display: flex; flex-direction: column; }
        .home-sections > * { width: 100%; }
        ${(settings.sectionOrder || []).map((id, i) => `#${id} { order: ${i + 1}; }`).join('\n        ')}
      `}</style>
      {settings.announcementEnabled && settings.announcementText && (
        settings.announcementLink ? (
          <a href={settings.announcementLink} target="_blank" rel="noopener noreferrer"
            className="block text-center text-white text-xs sm:text-sm font-bold px-4 py-2.5" style={{ background: settings.brandColor }}>
            {settings.announcementText}
          </a>
        ) : (
          <div className="text-center text-white text-xs sm:text-sm font-bold px-4 py-2.5" style={{ background: settings.brandColor }}>
            {settings.announcementText}
          </div>
        )
      )}
      
      {settings.showObra && (
        <a href="#obra" className="sm:hidden fixed bottom-24 right-4 z-40 inline-flex items-center gap-1.5 px-4 py-3 rounded-full bg-emerald-600 text-white text-xs font-black shadow-2xl shadow-emerald-950/60">
          <HeartHandshake className="w-4 h-4" /> Contribuir
        </a>
      )}
      {/* Top Navbar */}
      <nav className="border-b border-blue-900/40 bg-zinc-950/90 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 lg:h-auto lg:py-3 flex items-center justify-between">
          
          {/* Logo Oficial da Igreja (Fundo Transparente) */}
          <div 
            onClick={() => setActiveTab('inicio')}
            className="flex items-center gap-3 cursor-pointer group"
          >
            <div className="w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center shrink-0">
              <img 
                src="/logo.png" 
                alt="Logo Nova Aliança Esperança" 
                className="w-full h-full object-contain filter drop-shadow-[0_2px_8px_rgba(29,78,216,0.5)] group-hover:scale-105 transition duration-300" 
              />
            </div>
            <div>
              <span className="text-sm sm:text-lg font-black tracking-tight text-white block leading-tight">
                Nova Aliança Esperança
              </span>
              <span className="text-[10px] sm:text-[11px] font-bold text-sky-400 block leading-tight">
                João Pessoa / PB
              </span>
            </div>
          </div>

          {/* Abas Principais de Navegação (Desktop) */}
          <div className="hidden lg:flex items-center gap-1.5 bg-zinc-900/90 border border-zinc-800 p-1 rounded-2xl">
            <button
              onClick={() => setActiveTab('inicio')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'inicio'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-950/50'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
              }`}
            >
              <span>Início</span>
            </button>

            <button
              onClick={() => setActiveTab('sobre')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'sobre'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-950/50'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
              }`}
            >
              <span>Sobre Nós</span>
            </button>

            <button
              onClick={() => setActiveTab('missao')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'missao'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-950/50'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
              }`}
            >
              <span>Missão & Visão</span>
            </button>

            <button
              onClick={() => setActiveTab('pilares')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'pilares'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-950/50'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
              }`}
            >
              <span>Os 7 Pilares</span>
            </button>
          </div>

          {/* Ações e Redes Sociais */}
          <div className="hidden lg:flex items-center gap-3">
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-pink-400 border border-zinc-800 transition"
              title="Instagram @novaaliancaesperancajp"
            >
              <Instagram className="w-4 h-4" />
            </a>

            <a
              href={YOUTUBE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-red-400 border border-zinc-800 transition"
              title="Canal do YouTube @NVAEsperançaJPPB"
            >
              <Youtube className="w-4 h-4" />
            </a>

            <a
              href={GOOGLE_MAPS_LOCATION_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-800 text-xs font-semibold transition"
            >
              <MapPin className="w-3.5 h-3.5 text-sky-400" />
              <span>Como Chegar</span>
            </a>

            {onGoToAdmin && (
              <button
                onClick={onGoToAdmin}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-700 to-sky-600 hover:from-blue-600 hover:to-sky-500 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-lg shadow-blue-950/60 cursor-pointer"
                title="Acessar Área do Membro"
              >
                <ShieldCheck className="w-4 h-4 text-sky-200" />
                <span>Área do Membro</span>
              </button>
            )}
          </div>

          {/* Mobile: navegação na bottom bar; topo fica só com a marca */}
          <div className="hidden items-center gap-2">
            {onGoToAdmin && (
              <button
                onClick={onGoToAdmin}
                className="p-2 rounded-xl bg-blue-950 border border-blue-500/40 text-sky-200 cursor-pointer"
                title="Área do Membro"
              >
                <ShieldCheck className="w-4 h-4" />
              </button>
            )}

            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white cursor-pointer"
              aria-label="Menu de Navegação"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Menu Mobile Expandido */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-zinc-800/80 bg-zinc-950/98 px-4 py-4 space-y-2 animate-in slide-in-from-top-2 duration-150">
            <button
              onClick={() => {
                setActiveTab('inicio');
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                activeTab === 'inicio' ? 'bg-blue-600 text-white' : 'bg-zinc-900/80 text-zinc-200'
              }`}
            >
              <Calendar className="w-4 h-4 text-sky-400" />
              <span>Início & Programação</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('sobre');
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                activeTab === 'sobre' ? 'bg-blue-600 text-white' : 'bg-zinc-900/80 text-zinc-200'
              }`}
            >
              <Church className="w-4 h-4 text-sky-400" />
              <span>Sobre Nós (História)</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('missao');
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                activeTab === 'missao' ? 'bg-blue-600 text-white' : 'bg-zinc-900/80 text-zinc-200'
              }`}
            >
              <Compass className="w-4 h-4 text-sky-400" />
              <span>Missão, Visão e Propósito</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('pilares');
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                activeTab === 'pilares' ? 'bg-blue-600 text-white' : 'bg-zinc-900/80 text-zinc-200'
              }`}
            >
              <Layers className="w-4 h-4 text-sky-400" />
              <span>Os 7 Pilares</span>
            </button>

            <a
              href={GOOGLE_MAPS_LOCATION_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-zinc-900/80 text-zinc-200 text-sm font-semibold"
            >
              <Navigation className="w-4 h-4 text-sky-400" />
              <span>Como Chegar (Google Maps)</span>
            </a>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-zinc-800/80">
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-zinc-900 border border-pink-900/30 text-pink-300 text-xs font-bold"
              >
                <Instagram className="w-4 h-4" />
                <span>Instagram</span>
              </a>

              <a
                href={YOUTUBE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-zinc-900 border border-red-900/30 text-red-300 text-xs font-bold"
              >
                <Youtube className="w-4 h-4" />
                <span>YouTube</span>
              </a>
            </div>
          </div>
        )}
      </nav>

      {/* ========================================================================= */}
      {/* ABA 1: INÍCIO (BANNER PANORÂMICO + PROGRAMAÇÃO DESLIZANTE + ONDE ESTAMOS) */}
      {/* ========================================================================= */}
      {activeTab === 'inicio' && (
        <div className="home-sections gap-12 sm:gap-16 animate-in fade-in duration-300 pb-16">
          
          {/* Hero mobile: próximo culto dinâmico + atalhos */}
          <section className="sm:hidden px-4 pt-4 space-y-3">
            <div className="rounded-3xl border border-blue-500/30 bg-gradient-to-br from-blue-950 via-zinc-900 to-zinc-950 p-5 space-y-2 shadow-2xl shadow-blue-950/40">
              <p className="text-[11px] font-black uppercase tracking-widest text-sky-400">
                Próximo culto{nextService.isToday ? ' · Hoje' : ''}
              </p>
              <h2 className="text-2xl font-black text-white leading-tight">{nextService.title}</h2>
              <p className="text-sm text-zinc-300 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-sky-400" />
                {nextService.isToday ? 'Hoje' : `${nextService.dayLabel}, ${nextService.next.label}`}
                <span className="text-zinc-500">·</span>
                <Clock className="w-4 h-4 text-sky-400" /> {nextService.time}
              </p>
              <div className="pt-2 flex gap-2">
                <a href={GOOGLE_MAPS_LOCATION_URL} target="_blank" rel="noopener noreferrer"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition">
                  <Navigation className="w-4 h-4" /> Como chegar
                </a>
                <button onClick={() => goToSection('programacao')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-100 text-xs font-bold transition">
                  <Calendar className="w-4 h-4 text-sky-400" /> Ver programação
                </button>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center">
              {[
                { label: 'Células', icon: Users, action: () => goToSection('noticias') },
                { label: 'Pregações', icon: PlayCircle, action: () => goToSection('pregacoes') },
                { label: '7 Pilares', icon: Layers, action: () => setActiveTab('pilares') },
                { label: 'Maps', icon: MapPin, action: () => window.open(GOOGLE_MAPS_LOCATION_URL, '_blank') },
              ].map(({ label, icon: Icon, action }) => (
                <button key={label} onClick={action}
                  className="rounded-2xl bg-zinc-900/70 border border-zinc-800 py-3 flex flex-col items-center gap-1.5 text-[11px] font-bold text-zinc-200">
                  <Icon className="w-5 h-5 text-sky-400" />{label}
                </button>
              ))}
            </div>
          </section>

          {/* Banner Oficial Panorâmico (desktop/tablet) */}
          <section id="banner" className="hidden sm:block pt-4 sm:pt-6 max-w-6xl mx-auto px-4 sm:px-6 w-full">
            <div className="rounded-2xl sm:rounded-3xl overflow-hidden border border-blue-500/30 shadow-2xl shadow-blue-950/40 relative group">
              <img 
                src={settings.bannerUrl || "/banner.png"} 
                alt="Nova Aliança Esperança" 
                className="w-full h-auto object-cover max-h-[460px] transition duration-700 group-hover:scale-[1.01]"
              />
            </div>
          </section>

          {settings.showObra && <ObraSection settings={settings} />}

          {settings.showSermons && <SermonsSection />}


          {/* ========================================================================= */}
          {/* SLIDE 2: NOTÍCIAS HABILITADAS & COMUNICADOS DA IGREJA                     */}
          {/* ========================================================================= */}
          <section
            id="noticias"
            ref={newsSectionRef}
            className="max-w-6xl mx-auto px-4 sm:px-6 w-full space-y-4 sm:space-y-6 scroll-mt-[68px] lg:scroll-mt-32"
            onMouseEnter={() => setIsNewsPaused(true)}
            onMouseLeave={() => setIsNewsPaused(false)}
            onPointerDown={() => setNewsInteracted(true)}
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-1 border-b border-zinc-800/80">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 text-xs font-bold border border-emerald-500/20">
                  <Newspaper className="w-3.5 h-3.5" />
                  <span>Notícias da Igreja Local (Esperança JP)</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  Notícias & Vida da Igreja
                </h2>
                <p className="text-xs sm:text-sm text-zinc-400">
                  Fique por dentro das vigílias, culto kids, encontros da juventude e células em João Pessoa.
                </p>
              </div>

              {/* Controles de Navegação */}
              {news.length > 1 && (
                <div className="hidden md:flex items-center gap-2 shrink-0">
                  <button
                    onClick={handlePrevNewsSlide}
                    className="p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-800 hover:border-sky-500/50 transition cursor-pointer shadow-sm"
                    title="Notícia Anterior"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    onClick={handleNextNewsSlide}
                    className="p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-800 hover:border-sky-500/50 transition cursor-pointer shadow-sm"
                    title="Próxima Notícia"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              )}
            </div>

            {loadingNews ? (
              <div className="py-20 text-center space-y-3 bg-zinc-900/40 rounded-3xl border border-zinc-800">
                <div className="w-8 h-8 border-2 border-sky-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
                <p className="text-xs text-zinc-400">Carregando notícias da comunidade...</p>
              </div>
            ) : !currentNewsItem ? (
              <div className="py-12 text-center bg-zinc-900/40 rounded-3xl border border-zinc-800 space-y-2 px-4">
                <Newspaper className="w-10 h-10 text-zinc-600 mx-auto" />
                <h3 className="text-sm font-bold text-zinc-300">Nenhuma notícia nova no momento</h3>
                <p className="text-xs text-zinc-500">
                  A vida da igreja continua toda semana: confira a programação abaixo
                  e acompanhe o Instagram @novaaliancaesperancajp.
                </p>
              </div>
            ) : currentNewsItem ? (
              <>
              {/* Mobile: cards horizontais com swipe */}
              <div className="sm:hidden flex overflow-x-auto snap-x snap-mandatory gap-3 -mx-4 px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {news.map((item) => (
                  <button key={item.id} onClick={() => setSelectedNews(item)}
                    className="w-[86%] shrink-0 snap-start text-left rounded-3xl border border-zinc-800 bg-zinc-900/60 overflow-hidden">
                    <div className="flex gap-3 p-3">
                      {item.image
                        ? <img src={item.image} alt="" className="w-20 h-20 rounded-2xl object-cover shrink-0" />
                        : <div className="w-20 h-20 rounded-2xl bg-zinc-800 flex items-center justify-center shrink-0"><Newspaper className="w-8 h-8 text-zinc-600" /></div>}
                      <div className="min-w-0 space-y-1">
                        <span className="inline-block px-2 py-0.5 rounded-full bg-blue-500/10 text-sky-400 border border-blue-500/20 text-[10px] font-bold">
                          {item.badge || item.category}
                        </span>
                        <h3 className="text-sm font-black text-white leading-snug line-clamp-2">{item.title}</h3>
                        {!item.evergreen && <p className="text-[11px] text-zinc-500">{formatNewsDate(item.date)}</p>}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
              <div className="hidden sm:block space-y-4">
                <div
                  onClick={() => setSelectedNews(currentNewsItem)}
                  className="relative rounded-2xl sm:rounded-3xl overflow-hidden border border-emerald-500/30 bg-zinc-950 group shadow-2xl hover:border-emerald-400/60 transition duration-500 cursor-pointer w-full aspect-[16/9] flex flex-col justify-end"
                >
                  <div className="absolute inset-0 bg-zinc-950 overflow-hidden">
                    {currentNewsItem.image ? (
                      <img
                        key={currentNewsItem.id}
                        src={currentNewsItem.image}
                        alt={currentNewsItem.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-700 animate-in fade-in"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-tr from-emerald-950/40 via-zinc-900 to-zinc-950 flex items-center justify-center">
                        <Newspaper className="w-20 h-20 text-zinc-700" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/95 via-zinc-950/35 to-transparent"></div>
                  </div>

                  {/* Badges Topo */}
                  <div className="absolute top-3 left-3 right-3 sm:top-5 sm:left-5 sm:right-5 flex items-center justify-between z-10">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-3 py-1 rounded-full bg-emerald-950/90 backdrop-blur-md text-emerald-300 border border-emerald-500/40 text-[11px] sm:text-xs font-bold flex items-center gap-1.5 shadow-lg">
                        <Newspaper className="w-3 h-3 text-emerald-400" />
                        <span>{currentNewsItem.badge || currentNewsItem.category}</span>
                      </span>

                      {!currentNewsItem.evergreen && (
                        <span className="px-3 py-1 rounded-full bg-black/60 backdrop-blur-md text-zinc-300 border border-white/10 text-xs font-medium">
                          {formatNewsDate(currentNewsItem.date)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full bg-black/60 backdrop-blur-md text-zinc-300 text-[10px] sm:text-xs font-mono font-bold border border-white/10">
                        {currentNewsSlide + 1} de {news.length}
                      </span>
                    </div>
                  </div>

                  {/* Conteúdo Rodapé */}
                  <div className="relative z-10 p-4 sm:p-7 md:p-8 space-y-1.5 sm:space-y-3 max-w-4xl">
                    <div className="text-[11px] sm:text-xs font-semibold text-emerald-400 uppercase tracking-wider">
                      {currentNewsItem.category}
                    </div>

                    <h3 className="text-lg sm:text-2xl md:text-3xl font-black text-white tracking-tight leading-tight line-clamp-1 sm:line-clamp-2 drop-shadow-md group-hover:text-emerald-300 transition duration-300">
                      {currentNewsItem.title}
                    </h3>

                    <p className="hidden sm:line-clamp-2 text-xs sm:text-sm text-zinc-200 leading-relaxed drop-shadow max-w-3xl">
                      {currentNewsItem.summary}
                    </p>

                    <div className="pt-1 flex flex-wrap items-center gap-2 sm:gap-3">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedNews(currentNewsItem);
                        }}
                        className="px-3.5 py-1.5 sm:px-5 sm:py-2 rounded-xl sm:rounded-2xl bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-500 hover:to-sky-500 text-white text-[11px] sm:text-xs md:text-sm font-bold shadow-xl shadow-blue-950/60 flex items-center gap-1.5 sm:gap-2 transition cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                        <span>Ver detalhes</span>
                        <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      </button>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleShareNews(currentNewsItem);
                        }}
                        className="px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl sm:rounded-2xl bg-zinc-900/90 hover:bg-zinc-800 text-zinc-200 border border-zinc-700/80 text-[11px] sm:text-xs font-bold transition flex items-center gap-1.5 cursor-pointer backdrop-blur-md"
                      >
                        <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" />
                        <span>Compartilhar</span>
                      </button>
                    </div>
                  </div>
                </div>

                {news.length > 1 && (
                  <div className="flex items-center justify-center gap-2 pt-2">
                    {news.map((n, idx) => (
                      <button
                        key={n.id || idx}
                        onClick={() => setCurrentNewsSlide(idx)}
                        className={`transition-all duration-300 cursor-pointer ${
                          idx === currentNewsSlide
                            ? 'w-8 h-2.5 rounded-full bg-sky-400 shadow-md shadow-sky-400/50'
                            : 'w-2.5 h-2.5 rounded-full bg-zinc-700 hover:bg-zinc-500'
                        }`}
                        title={`Ver notícia ${idx + 1}: ${n.title}`}
                      />
                    ))}
                  </div>
                )}
              </div>
              </>
            ) : null}
          </section>

          {/* ========================================================================= */}
          {/* SLIDE 3: PROGRAMAÇÃO SEMANAL & CULTOS (PROPORÇÃO 16:9 WIDESCREEN)         */}
          {/* ========================================================================= */}
          <section
            id="programacao"
            ref={eventsSectionRef}
            className="max-w-6xl mx-auto px-4 sm:px-6 w-full space-y-4 sm:space-y-6 scroll-mt-[68px] lg:scroll-mt-32"
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
            onPointerDown={() => setEventsInteracted(true)}
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-1 border-b border-zinc-800/80">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-blue-500/10 text-sky-400 text-xs font-bold border border-blue-500/20">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Toda semana, no mesmo lugar</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  Programação Semanal & Cultos
                </h2>
                <p className="text-xs sm:text-sm text-zinc-400">
                  Cultos fixos toda semana no templo em Gramame / Colinas do Sul.
                  Eventos especiais aparecem logo abaixo quando forem anunciados.
                </p>
              </div>

              {/* Controles de Navegação Rápida (Setas Prev / Next) */}
              {currentAndFutureEvents.length > 1 && (
                <div className="hidden md:flex items-center gap-2 shrink-0">
                  <button
                    onClick={handlePrevSlide}
                    className="p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-800 hover:border-sky-500/50 transition cursor-pointer shadow-sm"
                    title="Evento Anterior"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    onClick={handleNextSlide}
                    className="p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-800 hover:border-sky-500/50 transition cursor-pointer shadow-sm"
                    title="Próximo Evento"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              )}
            </div>

            {/* Mobile: lista compacta, próximo culto primeiro */}
            <div className="sm:hidden rounded-3xl border border-zinc-800 bg-zinc-900/60 divide-y divide-zinc-800/80 overflow-hidden">
              {weeklySchedule.map((item) => (
                <div key={item.dayLabel} className="flex items-center gap-3 px-4 py-3.5">
                  <div className="w-14 shrink-0">
                    <p className={`text-[11px] font-black uppercase tracking-wide ${item.isToday ? 'text-sky-400' : 'text-zinc-500'}`}>
                      {item.isToday ? 'Hoje' : item.dayLabel.slice(0, 3)}
                    </p>
                    <p className="text-sm font-black text-white">{item.time}</p>
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-black text-white leading-snug">{item.title}</h3>
                    <p className="text-[11px] text-zinc-500">
                      {item.isToday ? 'Hoje' : `${item.dayLabel}, ${item.next.label}`} às {item.time}
                    </p>
                  </div>
                  {item.isToday && (
                    <span className="ml-auto shrink-0 px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-black">HOJE</span>
                  )}
                </div>
              ))}
            </div>

            {/* Cultos fixos da semana — sempre visíveis (desktop) */}
            <div className="hidden sm:grid grid-cols-1 sm:grid-cols-3 gap-4">
              {weeklySchedule.map((item) => {
                const next = item.next;
                const title = item.title;
                const description = item.description;
                return (
                <div
                  key={item.dayLabel}
                  className="bg-zinc-900/60 border border-zinc-800 hover:border-sky-500/50 transition rounded-3xl p-5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/10 text-sky-400 text-[11px] font-bold border border-blue-500/20">
                      <Calendar className="w-3 h-3" />
                      {item.dayLabel}
                    </span>
                    <span className="inline-flex items-center gap-1 text-sm font-black text-white">
                      <Clock className="w-4 h-4 text-sky-400" />
                      {item.time}
                    </span>
                  </div>
                  <h3 className="text-base font-black text-white">{title}</h3>
                  <p className="text-xs text-zinc-400 leading-relaxed">{description}</p>
                  <p className="text-[11px] font-semibold text-sky-400">
                    Próximo: {next.label} às {item.time}
                  </p>
                </div>
                );
              })}
            </div>

            {/* Eventos especiais (inChurch), quando houver */}
            {loadingEvents ? (
              <div className="py-10 text-center space-y-3 bg-zinc-900/40 rounded-3xl border border-zinc-800">
                <div className="w-8 h-8 border-2 border-sky-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
                <p className="text-xs text-zinc-400">Carregando eventos especiais...</p>
              </div>
            ) : currentAndFutureEvents.length === 0 ? null : currentEvent ? (
              <>
              <div className="sm:hidden flex overflow-x-auto snap-x snap-mandatory gap-3 -mx-4 px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {currentAndFutureEvents.map((ev) => (
                  <button key={ev.id} onClick={() => setSelectedEvent(ev)}
                    className="w-[86%] shrink-0 snap-start text-left rounded-3xl border border-zinc-800 bg-zinc-900/60 overflow-hidden">
                    {(ev.image || ev.thumbnail) && (
                      <img src={ev.image || ev.thumbnail || ''} alt="" className="w-full aspect-video object-cover" />
                    )}
                    <div className="p-4 space-y-1.5">
                      {ev.start_datetime && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-500/10 text-sky-400 border border-blue-500/20 text-[11px] font-bold">
                          <Clock className="w-3 h-3" />
                          <span className="first-letter:uppercase">{formatEventDate(ev.start_datetime)}</span>
                        </span>
                      )}
                      <h3 className="text-base font-black text-white leading-snug line-clamp-2">{ev.title}</h3>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-sky-400">
                        Ver detalhes <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </button>
                ))}
              </div>
              <div className="hidden sm:block space-y-4">
                
                {/* Card Cinematográfico 16:9 (proporção widescreen sem corte 4:4) */}
                <div
                  onClick={() => setSelectedEvent(currentEvent)}
                  className="relative rounded-2xl sm:rounded-3xl overflow-hidden border border-blue-900/60 bg-zinc-950 group shadow-2xl hover:border-sky-500/60 transition duration-500 cursor-pointer w-full aspect-[16/9] flex flex-col justify-end"
                >
                  {/* Imagem de Fundo Grande em 16:9 */}
                  <div className="absolute inset-0 bg-zinc-950 overflow-hidden">
                    {currentEvent.image || currentEvent.thumbnail ? (
                      <img
                        key={currentEvent.id}
                        src={currentEvent.image || currentEvent.thumbnail || ''}
                        alt={currentEvent.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-700 animate-in fade-in"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-tr from-blue-950 via-zinc-900 to-sky-950 flex items-center justify-center">
                        <Church className="w-20 h-20 text-zinc-700" />
                      </div>
                    )}
                    {/* Gradiente suave apenas na base para visualização límpida da arte */}
                    <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/65 to-transparent"></div>
                  </div>

                  {/* Badges do Topo (Data, Contador) */}
                  <div className="absolute top-3 left-3 right-3 sm:top-5 sm:left-5 sm:right-5 flex items-center justify-between z-10">
                    <div className="flex items-center gap-2">
                      {currentEvent.start_datetime ? (
                        <span className="px-3 py-1 sm:px-3.5 sm:py-1.5 rounded-full bg-blue-950/90 backdrop-blur-md text-sky-300 border border-sky-500/50 text-[11px] sm:text-xs font-bold flex items-center gap-1.5 shadow-lg">
                          <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-sky-400" />
                          <span className="capitalize">{formatEventDate(currentEvent.start_datetime)}</span>
                        </span>
                      ) : (
                        <span className="px-3 py-1 rounded-full bg-blue-950/90 backdrop-blur-md text-sky-300 border border-sky-500/40 text-[11px] sm:text-xs font-bold">
                          Próximo Culto
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full bg-black/60 backdrop-blur-md text-zinc-300 text-[10px] sm:text-xs font-mono font-bold border border-white/10">
                        {currentSlide + 1} de {currentAndFutureEvents.length}
                      </span>
                    </div>
                  </div>

                  {/* Conteúdo do Slide no Rodapé */}
                  <div className="relative z-10 p-4 sm:p-7 md:p-8 space-y-1.5 sm:space-y-3 max-w-4xl">
                    <h3 className="text-lg sm:text-2xl md:text-3xl font-black text-white tracking-tight leading-tight line-clamp-1 sm:line-clamp-2 drop-shadow-md group-hover:text-sky-300 transition duration-300">
                      {currentEvent.title}
                    </h3>

                    <p className="hidden sm:line-clamp-2 text-xs sm:text-sm text-zinc-200 leading-relaxed drop-shadow max-w-3xl">
                      {cleanEventDescription(currentEvent.description)}
                    </p>

                    <div className="pt-1 flex flex-wrap items-center gap-2 sm:gap-3">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedEvent(currentEvent);
                        }}
                        className="px-3.5 py-1.5 sm:px-5 sm:py-2 rounded-xl sm:rounded-2xl bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-500 hover:to-sky-500 text-white text-[11px] sm:text-xs md:text-sm font-bold shadow-xl shadow-blue-950/60 flex items-center gap-1.5 sm:gap-2 transition cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                        <span>Ver detalhes</span>
                        <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      </button>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleShare(currentEvent);
                        }}
                        className="px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl sm:rounded-2xl bg-zinc-900/90 hover:bg-zinc-800 text-zinc-200 border border-zinc-700/80 text-[11px] sm:text-xs font-bold transition flex items-center gap-1.5 cursor-pointer backdrop-blur-md"
                      >
                        <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-400" />
                        <span>Compartilhar</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Bolinhas Seletivas (Dots) com Todos os Eventos Futuros */}
                {currentAndFutureEvents.length > 1 && (
                  <div className="flex items-center justify-center gap-2 pt-2">
                    {currentAndFutureEvents.map((ev, idx) => {
                      const isActive = idx === currentSlide;
                      return (
                        <button
                          key={ev.id || idx}
                          onClick={() => setCurrentSlide(idx)}
                          className={`transition-all duration-300 cursor-pointer ${
                            isActive
                              ? 'w-8 h-2.5 rounded-full bg-sky-400 shadow-md shadow-sky-400/50'
                              : 'w-2.5 h-2.5 rounded-full bg-zinc-700 hover:bg-zinc-500'
                          }`}
                          title={`Ver evento ${idx + 1}: ${ev.title}`}
                          aria-label={`Ir para evento ${idx + 1}`}
                        />
                      );
                    })}
                  </div>
                )}

              </div>
              </>
            ) : null}
          </section>

          {/* SEÇÃO: ONDE ESTAMOS & CANAIS OFICIAIS */}
          <section id="localizacao" className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 scroll-mt-[68px] lg:scroll-mt-32">
            <div className="bg-zinc-900/60 border border-blue-900/40 rounded-3xl p-6 sm:p-10 grid grid-cols-1 md:grid-cols-2 gap-8 items-center shadow-xl">
              
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-sky-400 text-xs font-bold uppercase tracking-wider">
                  <MapPin className="w-4 h-4" />
                  <span>Onde Estamos</span>
                </div>

                <h3 className="text-2xl sm:text-3xl font-black text-white">
                  Igreja Nova Aliança Esperança
                </h3>
                
                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                  R. Joaquim Monteiro de Franca, nº 457<br />
                  Gramame / Colinas do Sul — João Pessoa, PB, <span className="whitespace-nowrap">58069-000</span>.<br/>
                  Um ambiente de acolhimento, restauração e adoração para toda a sua família.
                </p>

                <div className="pt-2">
                  <a
                    href={GOOGLE_MAPS_LOCATION_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-bold transition shadow-lg shadow-blue-950/40"
                  >
                    <Navigation className="w-4 h-4" />
                    <span>Abrir Rota no Google Maps</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              {/* Cartão de Canais Oficiais */}
              <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-5 sm:p-6 space-y-3.5">
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <HeartHandshake className="w-4 h-4 text-sky-400" />
                  Canais Oficiais
                </h4>
                
                <div className="space-y-2.5 text-xs">
                  <a
                    href={YOUTUBE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between p-3 rounded-xl bg-zinc-900 hover:bg-zinc-850 border border-zinc-850 hover:border-red-500/50 transition group"
                  >
                    <div className="flex items-center gap-2 text-zinc-300">
                      <Youtube className="w-4 h-4 text-red-500" />
                      <span className="font-medium whitespace-nowrap">YouTube</span>
                    </div>
                    <div className="flex items-center gap-1 text-red-400 group-hover:text-red-300 font-semibold font-mono text-[11px] min-w-0">
                      <span className="truncate">@NVAEsperançaJPPB</span>
                      <ExternalLink className="w-3 h-3" />
                    </div>
                  </a>

                  <a
                    href={INSTAGRAM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between p-3 rounded-xl bg-zinc-900 hover:bg-zinc-850 border border-zinc-850 hover:border-pink-500/50 transition group"
                  >
                    <div className="flex items-center gap-2 text-zinc-300">
                      <Instagram className="w-4 h-4 text-pink-500" />
                      <span className="font-medium whitespace-nowrap">Instagram</span>
                    </div>
                    <div className="flex items-center gap-1 text-pink-400 group-hover:text-pink-300 font-semibold font-mono text-[11px] min-w-0">
                      <span className="truncate">@novaaliancaesperancajp</span>
                      <ExternalLink className="w-3 h-3" />
                    </div>
                  </a>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-zinc-900 border border-zinc-850">
                    <span className="text-zinc-300 font-medium">Perfil no Google:</span>
                    <a 
                      href={GOOGLE_MAPS_LOCATION_URL} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="text-sky-400 hover:underline flex items-center gap-1 font-bold"
                    >
                      <span>Ver perfil e avaliações</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>

            </div>
          </section>

        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA 2: SOBRE NÓS (UMA HISTÓRIA DE FÉ, CUIDADO E MISSÃO)                   */}
      {/* ========================================================================= */}
      {activeTab === 'sobre' && (
        <section className="py-10 sm:py-16 max-w-6xl mx-auto px-4 sm:px-6 space-y-10 animate-in fade-in duration-300">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            
            {/* Texto Principal */}
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 text-sky-400 text-xs font-bold border border-blue-500/20">
                <Church className="w-3.5 h-3.5" />
                <span>Sobre a Nova Aliança</span>
              </div>

              <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight leading-tight">
                Uma história construída pela fé, pelo cuidado e pela missão
              </h2>

              <div className="space-y-4 text-zinc-300 text-sm sm:text-base leading-relaxed">
                <p>
                  A <strong className="text-white">Nova Aliança Global</strong> nasceu em 2005, em Imperatriz, Maranhão, por meio do chamado ministerial dos pastores <strong className="text-sky-300">Raimundo Nonato e Maria de Jesus</strong>.
                </p>

                <p>
                  Desde o início, nossa identidade tem sido fundamentada em amar a Deus e amar pessoas. Esse propósito nos levou a crescer, formar novas lideranças, plantar igrejas e desenvolver projetos que alcançam pessoas no Brasil e em outras nações.
                </p>

                <p>
                  Mais do que uma igreja local, a Nova Aliança Global é uma estrutura de comunhão, direção e suporte para as igrejas e frentes ministeriais que integram a família Nova Aliança.
                </p>

                <p>
                  Buscamos viver pela Palavra, pelo poder de Deus, pela santidade, pela liberdade e pela revelação. Nossa visão é ser uma igreja pequena o suficiente para cuidar de cada pessoa e grande o suficiente para impactar nações.
                </p>

                <p className="font-semibold text-zinc-200">
                  O ministério completou <span className="text-sky-400 font-bold">20 anos em julho de 2025</span>, reafirmando seu compromisso com evangelização, discipulado, missões e compaixão social.
                </p>

                <p className="text-xs text-zinc-500 italic pt-1">
                  Fonte institucional e registro da celebração dos 20 anos do ministério.
                </p>
              </div>

              <div className="pt-2">
                <button
                  onClick={() => setShowMatrizModal(true)}
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-blue-700 to-sky-600 hover:from-blue-600 hover:to-sky-500 text-white text-xs sm:text-sm font-bold shadow-lg shadow-blue-950/50 transition cursor-pointer"
                >
                  <Info className="w-4 h-4 text-sky-200" />
                  <span>Ver Detalhes da Sede Matriz</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Card Lateral com os Pontos Principais da Sede Matriz */}
            <div className="lg:col-span-5 bg-gradient-to-b from-blue-950/40 via-zinc-900 to-zinc-900 border border-blue-900/50 rounded-3xl p-6 sm:p-8 space-y-5 shadow-2xl">
              <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-blue-600/20 text-sky-400 flex items-center justify-center font-bold">
                    <Church className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-white">Sede Matriz Global</h3>
                    <p className="text-[11px] text-zinc-400">Origem & Fundamentos</p>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-sky-400 bg-sky-950/80 px-2.5 py-1 rounded-full border border-sky-500/30">
                  20 Anos
                </span>
              </div>

              <div className="space-y-3.5">
                <div className="flex items-start gap-3.5 p-3.5 rounded-2xl bg-zinc-950/70 border border-zinc-800/80">
                  <div className="w-10 h-10 rounded-xl bg-blue-900/60 border border-blue-700/50 flex items-center justify-center text-sky-300 shrink-0">
                    <Calendar className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-white block">Fundação</span>
                    <span className="text-xs text-zinc-400">2005, em Imperatriz – MA</span>
                  </div>
                </div>

                <div className="flex items-start gap-3.5 p-3.5 rounded-2xl bg-zinc-950/70 border border-zinc-800/80">
                  <div className="w-10 h-10 rounded-xl bg-blue-900/60 border border-blue-700/50 flex items-center justify-center text-sky-300 shrink-0">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-white block">Fundadores</span>
                    <span className="text-xs text-zinc-400">Pr. Raimundo Nonato e Pra. Maria de Jesus</span>
                  </div>
                </div>

                <div className="flex items-start gap-3.5 p-3.5 rounded-2xl bg-zinc-950/70 border border-zinc-800/80">
                  <div className="w-10 h-10 rounded-xl bg-blue-900/60 border border-blue-700/50 flex items-center justify-center text-sky-300 shrink-0">
                    <Globe className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-white block">Alcance</span>
                    <span className="text-xs text-zinc-400">Igrejas e frentes ministeriais no Brasil e em outras nações</span>
                  </div>
                </div>

                <div className="flex items-start gap-3.5 p-3.5 rounded-2xl bg-zinc-950/70 border border-zinc-800/80">
                  <div className="w-10 h-10 rounded-xl bg-blue-900/60 border border-blue-700/50 flex items-center justify-center text-sky-300 shrink-0">
                    <Cake className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-white block">20 anos de ministério</span>
                    <span className="text-xs text-zinc-400">Celebrados em julho de 2025</span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => setShowMatrizModal(true)}
                className="w-full py-3 rounded-xl bg-zinc-800 hover:bg-zinc-750 text-sky-300 text-xs font-bold border border-zinc-700 transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>Abrir Informações Completas</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>

          </div>
        </section>
      )}

      {/* ========================================================================= */}
      {/* ABA 3: MISSÃO, VISÃO E PROPÓSITO                                         */}
      {/* ========================================================================= */}
      {activeTab === 'missao' && (
        <section className="py-10 sm:py-16 max-w-6xl mx-auto px-4 sm:px-6 w-full space-y-10 animate-in fade-in duration-300">
          <div className="text-center space-y-2 max-w-2xl mx-auto">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/10 text-sky-400 text-xs font-bold border border-blue-500/20">
              <Compass className="w-3.5 h-3.5" />
              <span>MISSÃO, VISÃO E PROPÓSITO</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
              O que nos move e para onde caminhamos
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400">
              Missão, visão, propósito e valores que guiam a Nova Aliança Esperança.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            
            {/* Missão */}
            <div className="bg-zinc-900/90 border border-zinc-800 hover:border-sky-500/50 rounded-3xl p-6 sm:p-7 space-y-3.5 transition group shadow-sm hover:shadow-xl hover:shadow-blue-950/30 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 group-hover:scale-110 transition duration-300">
                  <Flag className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-black text-white tracking-tight">
                  Missão
                </h3>
                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                  Glorificar Jesus, manifestar o Reino de Deus por meio de obras de compaixão e proclamar o Evangelho até os confins da terra.
                </p>
              </div>
              <div className="pt-2 border-t border-zinc-800/60 text-[11px] font-bold text-sky-400">
                Proclamar & Glorificar
              </div>
            </div>

            {/* Visão */}
            <div className="bg-zinc-900/90 border border-zinc-800 hover:border-sky-500/50 rounded-3xl p-6 sm:p-7 space-y-3.5 transition group shadow-sm hover:shadow-xl hover:shadow-blue-950/30 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 group-hover:scale-110 transition duration-300">
                  <Telescope className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-black text-white tracking-tight">
                  Visão
                </h3>
                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                  Ser uma igreja pequena para cuidar de cada pessoa e grande para impactar nações.
                </p>
              </div>
              <div className="pt-2 border-t border-zinc-800/60 text-[11px] font-bold text-sky-400">
                Cuidar & Impactar
              </div>
            </div>

            {/* Identidade */}
            <div className="bg-zinc-900/90 border border-zinc-800 hover:border-sky-500/50 rounded-3xl p-6 sm:p-7 space-y-3.5 transition group shadow-sm hover:shadow-xl hover:shadow-blue-950/30 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400 group-hover:scale-110 transition duration-300">
                  <Heart className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-black text-white tracking-tight">
                  Identidade
                </h3>
                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                  Amar a Deus e amar pessoas.
                </p>
              </div>
              <div className="pt-2 border-t border-zinc-800/60 text-[11px] font-bold text-sky-400">
                Amor Incondicional
              </div>
            </div>

            {/* Propósito */}
            <div className="bg-zinc-900/90 border border-zinc-800 hover:border-sky-500/50 rounded-3xl p-6 sm:p-7 space-y-3.5 transition group shadow-sm hover:shadow-xl hover:shadow-blue-950/30 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 group-hover:scale-110 transition duration-300">
                  <Sprout className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-black text-white tracking-tight">
                  Propósito
                </h3>
                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                  Formar discípulos de Jesus, desenvolver líderes, plantar igrejas e promover transformação espiritual e social nas comunidades e nações alcançadas pelo ministério.
                </p>
              </div>
              <div className="pt-2 border-t border-zinc-800/60 text-[11px] font-bold text-sky-400">
                Transformação & Liderança
              </div>
            </div>

          </div>
        </section>
      )}

      {/* ========================================================================= */}
      {/* ABA 4: OS SETE PILARES DA NOVA ALIANÇA                                   */}
      {/* ========================================================================= */}
      {activeTab === 'pilares' && (
        <section className="py-10 sm:py-16 max-w-6xl mx-auto px-4 sm:px-6 w-full space-y-10 animate-in fade-in duration-300">
          <div className="text-center space-y-2 max-w-2xl mx-auto">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/10 text-sky-400 text-xs font-bold border border-blue-500/20">
              <Layers className="w-3.5 h-3.5" />
              <span>OS SETE PILARES DA NOVA ALIANÇA</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
              O que sustenta nossa fé e nossas decisões
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400">
              Nossa identidade é sustentada por sete pilares que direcionam nossa fé, nossas decisões e nossa forma de servir a Deus e às pessoas.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            
            {/* Pilar 1 */}
            <div className="bg-zinc-900/90 border border-zinc-800 hover:border-sky-500/50 rounded-3xl p-5 sm:p-6 space-y-3 transition shadow-sm hover:shadow-xl hover:shadow-blue-950/20">
              <div className="w-11 h-11 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-sky-400">
                <HeartHandshake className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-white tracking-tight">
                Lugar de amar a Deus
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Buscamos desenvolver uma vida de intimidade, adoração, obediência e entrega ao Senhor.
              </p>
            </div>

            {/* Pilar 2 */}
            <div className="bg-zinc-900/90 border border-zinc-800 hover:border-sky-500/50 rounded-3xl p-5 sm:p-6 space-y-3 transition shadow-sm hover:shadow-xl hover:shadow-blue-950/20">
              <div className="w-11 h-11 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-sky-400">
                <Heart className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-white tracking-tight">
                Lugar de amar pessoas
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Acreditamos no cuidado, no acolhimento, no serviço e na valorização de cada pessoa.
              </p>
            </div>

            {/* Pilar 3 */}
            <div className="bg-zinc-900/90 border border-zinc-800 hover:border-sky-500/50 rounded-3xl p-5 sm:p-6 space-y-3 transition shadow-sm hover:shadow-xl hover:shadow-blue-950/20">
              <div className="w-11 h-11 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-sky-400">
                <BookOpen className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-white tracking-tight">
                Ser uma igreja da Palavra
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                A Bíblia é o fundamento da nossa fé, do nosso ensino e da nossa prática cristã.
              </p>
            </div>

            {/* Pilar 4 */}
            <div className="bg-zinc-900/90 border border-zinc-800 hover:border-sky-500/50 rounded-3xl p-5 sm:p-6 space-y-3 transition shadow-sm hover:shadow-xl hover:shadow-blue-950/20">
              <div className="w-11 h-11 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-sky-400">
                <Zap className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-white tracking-tight">
                Ser uma igreja do poder
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Cremos na atuação do Espírito Santo, em cura, libertação, milagres e transformação de vidas.
              </p>
            </div>

            {/* Pilar 5 */}
            <div className="bg-zinc-900/90 border border-zinc-800 hover:border-sky-500/50 rounded-3xl p-5 sm:p-6 space-y-3 transition shadow-sm hover:shadow-xl hover:shadow-blue-950/20">
              <div className="w-11 h-11 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-sky-400">
                <Shield className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-white tracking-tight">
                Ser uma igreja de santidade
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Buscamos uma vida separada para Deus, marcada pela integridade e pela obediência.
              </p>
            </div>

            {/* Pilar 6 */}
            <div className="bg-zinc-900/90 border border-zinc-800 hover:border-sky-500/50 rounded-3xl p-5 sm:p-6 space-y-3 transition shadow-sm hover:shadow-xl hover:shadow-blue-950/20">
              <div className="w-11 h-11 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-sky-400">
                <Feather className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-white tracking-tight">
                Ser uma igreja de liberdade
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Vivemos a liberdade do Espírito, sem legalismo, valorizando uma adoração sincera e verdadeira.
              </p>
            </div>

            {/* Pilar 7 */}
            <div className="bg-zinc-900/90 border border-zinc-800 hover:border-sky-500/50 rounded-3xl p-5 sm:p-6 space-y-3 transition shadow-sm hover:shadow-xl hover:shadow-blue-950/20 md:col-span-2 lg:col-span-2">
              <div className="w-11 h-11 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-sky-400">
                <Eye className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-white tracking-tight">
                Ser uma igreja de revelação
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Buscamos conhecer e obedecer à vontade de Deus por meio da Palavra e da direção do Espírito Santo.
              </p>
            </div>

          </div>
        </section>
      )}

      {/* Bottom nav mobile */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-zinc-950/95 backdrop-blur-md border-t border-zinc-800 pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-5 h-16">
          {[
            { label: 'Início', icon: Home, active: activeTab === 'inicio', action: () => { setActiveTab('inicio'); window.scrollTo({ top: 0, behavior: 'smooth' }); } },
            { label: 'Palavra', icon: PlayCircle, active: false, action: () => goToSection('pregacoes') },
            { label: 'Agenda', icon: Calendar, active: false, action: () => goToSection('programacao') },
            { label: 'Sobre', icon: Church, active: activeTab === 'sobre', action: () => setActiveTab('sobre') },
            { label: 'Mais', icon: MoreHorizontal, active: moreOpen, action: () => setMoreOpen(true) },
          ].map(({ label, icon: Icon, active, action }) => (
            <button key={label} onClick={action}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-bold ${active ? 'text-sky-400' : 'text-zinc-400'}`}>
              <Icon className="w-5 h-5" />{label}
            </button>
          ))}
        </div>
      </nav>

      {/* Folha "Mais" (mobile) */}
      {moreOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end"
          onClick={() => setMoreOpen(false)}>
          <div className="w-full bg-zinc-950 border-t border-zinc-800 rounded-t-3xl p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] space-y-2 animate-in slide-in-from-bottom-4 duration-200"
            onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-2">
              <span className="text-sm font-black text-white">Mais</span>
              <button onClick={() => setMoreOpen(false)} className="p-1.5 rounded-lg bg-zinc-900 text-zinc-300" aria-label="Fechar">
                <X className="w-4 h-4" />
              </button>
            </div>
            {[
              { label: 'Missão, Visão e Propósito', icon: Compass, action: () => { setActiveTab('missao'); setMoreOpen(false); } },
              { label: 'Os 7 Pilares', icon: Layers, action: () => { setActiveTab('pilares'); setMoreOpen(false); } },
              { label: 'Onde estamos', icon: MapPin, action: () => goToSection('localizacao') },
            ].map(({ label, icon: Icon, action }) => (
              <button key={label} onClick={action}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-zinc-900/80 text-zinc-100 text-sm font-semibold text-left">
                <Icon className="w-4 h-4 text-sky-400" />{label}
              </button>
            ))}
            <div className="grid grid-cols-2 gap-2">
              <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 px-3 py-3 rounded-2xl bg-zinc-900 border border-pink-900/30 text-pink-300 text-xs font-bold">
                <Instagram className="w-4 h-4" /> Instagram
              </a>
              <a href={YOUTUBE_URL} target="_blank" rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 px-3 py-3 rounded-2xl bg-zinc-900 border border-red-900/30 text-red-300 text-xs font-bold">
                <Youtube className="w-4 h-4" /> YouTube
              </a>
            </div>
            {onGoToAdmin && (
              <button onClick={() => { setMoreOpen(false); onGoToAdmin(); }}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-blue-950 border border-blue-500/40 text-sky-200 text-sm font-bold text-left">
                <ShieldCheck className="w-4 h-4" /> Área do Membro
              </button>
            )}
          </div>
        </div>
      )}

      {/* Footer com Logo sem fundo branco e Redes Sociais */}
      <footer className="border-t border-zinc-800/80 pt-8 pb-[calc(64px+env(safe-area-inset-bottom)+32px)] lg:pb-8 text-center text-xs text-zinc-400 space-y-4 px-4 mt-auto">
        <div className="flex items-center justify-center gap-3">
          <img src="/logo.png" alt="Logo" className="w-8 h-8 object-contain filter drop-shadow-md" />
          <span className="font-black text-zinc-200 text-sm tracking-tight">Igreja Nova Aliança Esperança</span>
        </div>

        <div className="flex items-center justify-center gap-4 text-zinc-400">
          <a 
            href={INSTAGRAM_URL} 
            target="_blank" 
            rel="noopener noreferrer" 
            className="hover:text-pink-400 transition flex items-center gap-1 font-semibold"
          >
            <Instagram className="w-3.5 h-3.5" />
            <span>Instagram</span>
          </a>
          <span className="text-zinc-700">•</span>
          <a 
            href={YOUTUBE_URL} 
            target="_blank" 
            rel="noopener noreferrer" 
            className="hover:text-red-400 transition flex items-center gap-1 font-semibold"
          >
            <Youtube className="w-3.5 h-3.5" />
            <span>YouTube</span>
          </a>
          <span className="text-zinc-700">•</span>
          <a 
            href={GOOGLE_MAPS_LOCATION_URL} 
            target="_blank" 
            rel="noopener noreferrer" 
            className="hover:text-sky-400 transition flex items-center gap-1 font-semibold"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Google Maps</span>
          </a>
        </div>

        {settings.footerText && <p className="font-bold text-zinc-300">{settings.footerText}</p>}
        <p>&copy; {new Date().getFullYear()} Igreja Nova Aliança Esperança — João Pessoa / PB</p>
        <p className="text-[11px] text-zinc-400">
          R. Joaquim Monteiro de Franca, 457 - Gramame / Colinas do Sul
        </p>
      </footer>

      {/* ========================================================================= */}
      {/* MODAL: INFORMAÇÕES DA SEDE MATRIZ (NOVA ALIANÇA GLOBAL)                   */}
      {/* ========================================================================= */}
      {showMatrizModal && (
        <div 
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => setShowMatrizModal(false)}
        >
          <div 
            className="bg-zinc-900 border border-blue-900/60 rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-6 shadow-2xl animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-600/20 border border-blue-500/40 text-sky-400 flex items-center justify-center">
                  <Church className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white">Sede Matriz Global</h3>
                  <p className="text-xs text-sky-400 font-semibold">Nova Aliança Global — Imperatriz / MA</p>
                </div>
              </div>
              <button 
                onClick={() => setShowMatrizModal(false)}
                className="p-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quadro com os 4 Pilares da Matriz */}
            <div className="p-4 sm:p-5 rounded-2xl bg-blue-950/30 border border-blue-900/50 space-y-4">
              
              <div className="flex items-start gap-4">
                <div className="w-11 h-11 rounded-2xl bg-blue-900/80 border border-blue-700/60 flex items-center justify-center text-sky-300 shrink-0 shadow-md">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-sm font-black text-white block">Fundação</span>
                  <span className="text-xs sm:text-sm text-zinc-300">2005, em Imperatriz – MA</span>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="w-11 h-11 rounded-2xl bg-blue-900/80 border border-blue-700/60 flex items-center justify-center text-sky-300 shrink-0 shadow-md">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-sm font-black text-white block">Fundadores</span>
                  <span className="text-xs sm:text-sm text-zinc-300">Pr. Raimundo Nonato e Pra. Maria de Jesus</span>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="w-11 h-11 rounded-2xl bg-blue-900/80 border border-blue-700/60 flex items-center justify-center text-sky-300 shrink-0 shadow-md">
                  <Globe className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-sm font-black text-white block">Alcance</span>
                  <span className="text-xs sm:text-sm text-zinc-300">Igrejas e frentes ministeriais no Brasil e em outras nações</span>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <div className="w-11 h-11 rounded-2xl bg-blue-900/80 border border-blue-700/60 flex items-center justify-center text-sky-300 shrink-0 shadow-md">
                  <Cake className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-sm font-black text-white block">20 anos de ministério</span>
                  <span className="text-xs sm:text-sm text-zinc-300">Celebrados em julho de 2025</span>
                </div>
              </div>

            </div>

            <p className="text-xs text-zinc-400 leading-relaxed">
              A Nova Aliança Esperança em João Pessoa / PB é fruto dessa visão de expansão do Reino, plantação de igrejas e comunhão com a família Nova Aliança Global.
            </p>

            <button
              onClick={() => setShowMatrizModal(false)}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition shadow-lg shadow-blue-950/60 cursor-pointer"
            >
              Fechar Detalhes
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL COMPLETO: LEITURA DO ASSUNTO / ARTIGO DO EVENTO (BLOG VIEW)        */}
      {/* ========================================================================= */}
      {selectedEvent && (
        <div 
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-in fade-in"
          onClick={() => setSelectedEvent(null)}
        >
          <div 
            className="bg-zinc-900 border border-blue-900/60 rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Banner do Modal com botão Fechar */}
            <div className="relative h-48 sm:h-72 bg-zinc-800 shrink-0 overflow-hidden">
              {selectedEvent.image ? (
                <img
                  src={selectedEvent.image}
                  alt={selectedEvent.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-tr from-blue-950 via-zinc-900 to-sky-950 flex items-center justify-center">
                  <Church className="w-16 h-16 text-zinc-600" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-zinc-900 via-zinc-900/30 to-transparent"></div>

              {/* Botão Fechar no Canto */}
              <button
                onClick={() => setSelectedEvent(null)}
                className="absolute top-3 right-3 sm:top-4 sm:right-4 p-2 rounded-full bg-black/60 hover:bg-black/90 text-white backdrop-blur-md transition cursor-pointer"
                title="Fechar"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="absolute bottom-3 left-4 right-4 sm:bottom-4 sm:left-6 sm:right-6">
                <span className="px-2.5 py-0.5 rounded-full bg-blue-500/20 backdrop-blur-md text-sky-300 border border-blue-500/30 text-[11px] font-bold inline-block mb-1 sm:mb-2">
                  Programação Oficial inChurch
                </span>
                <h2 className="text-lg sm:text-2xl font-black text-white tracking-tight drop-shadow-md line-clamp-2">
                  {selectedEvent.title}
                </h2>
              </div>
            </div>

            {/* Corpo do Conteúdo / Assunto Completo */}
            <div className="p-4 sm:p-8 overflow-y-auto space-y-5 sm:space-y-6 flex-1 text-zinc-300">
              {/* Data e Horário em Destaque */}
              {selectedEvent.start_datetime && (
                <div className="flex items-center gap-2 text-xs font-bold text-sky-300 bg-blue-950/60 p-3 rounded-xl border border-blue-900/50">
                  <Clock className="w-4 h-4 text-sky-400 shrink-0" />
                  <span className="capitalize">{formatEventDate(selectedEvent.start_datetime)}</span>
                </div>
              )}

              {/* Texto Completo com Quebra de Linhas Preservada */}
              <div className="text-xs sm:text-sm md:text-base leading-relaxed whitespace-pre-line text-zinc-200 font-normal space-y-4">
                {selectedEvent.description || "Nenhum detalhe adicional informado para este evento."}
              </div>

              {/* Endereço / Localização da Igreja com link do Google Maps */}
              <div className="bg-zinc-950 p-4 rounded-2xl border border-blue-900/40 space-y-2 text-xs">
                <div className="flex items-center gap-2 text-sky-400 font-bold uppercase tracking-wider">
                  <MapPin className="w-4 h-4" />
                  <span>Localização da Igreja</span>
                </div>
                <p className="text-zinc-300">
                  Igreja Evangélica Nova Aliança Esperança — R. Joaquim Monteiro de Franca, nº 457, Gramame / Colinas do Sul, João Pessoa - PB.
                </p>
                <a
                  href={GOOGLE_MAPS_LOCATION_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sky-400 hover:text-sky-300 font-bold mt-1 text-xs"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>Ver no Google Maps (Rota)</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {/* Rodapé do Modal */}
            <div className="p-3 sm:p-6 bg-zinc-950/80 border-t border-zinc-800 flex items-center justify-between gap-3 shrink-0">
              <button
                onClick={() => handleShare(selectedEvent)}
                className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 hover:text-white text-xs font-bold transition flex items-center gap-2 cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-sky-400" />
                <span>Compartilhar</span>
              </button>

              <button
                onClick={() => setSelectedEvent(null)}
                className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition shadow-lg shadow-blue-950/50 cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL COMPLETO: LEITURA DA NOTÍCIA / COMUNICADO OFICIAL                  */}
      {/* ========================================================================= */}
      {selectedNews && (
        <div 
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-in fade-in"
          onClick={() => setSelectedNews(null)}
        >
          <div 
            className="bg-zinc-900 border border-emerald-500/40 rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header com Imagem */}
            <div className="relative h-44 sm:h-64 bg-zinc-800 shrink-0 overflow-hidden">
              {selectedNews.image ? (
                <img
                  src={selectedNews.image}
                  alt={selectedNews.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-tr from-emerald-950 via-zinc-900 to-zinc-950 flex items-center justify-center">
                  <Newspaper className="w-16 h-16 text-emerald-500/50" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-zinc-900 via-zinc-900/40 to-transparent"></div>

              {/* Botão Fechar */}
              <button
                onClick={() => setSelectedNews(null)}
                className="absolute top-3 right-3 sm:top-4 sm:right-4 p-2 rounded-full bg-black/60 hover:bg-black/90 text-white backdrop-blur-md transition cursor-pointer"
                title="Fechar"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="absolute bottom-3 left-4 right-4 sm:bottom-4 sm:left-6 sm:right-6">
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 backdrop-blur-md text-emerald-300 border border-emerald-500/30 text-[11px] font-bold inline-block mb-1 sm:mb-2">
                  {selectedNews.category}
                </span>
                <h2 className="text-lg sm:text-2xl font-black text-white tracking-tight drop-shadow-md line-clamp-2">
                  {selectedNews.title}
                </h2>
              </div>
            </div>

            {/* Conteúdo */}
            <div className="p-4 sm:p-8 overflow-y-auto space-y-5 flex-1 text-zinc-300">
              {/* Data & Categoria */}
              <div className="flex items-center justify-between text-xs text-zinc-400 pb-2 border-b border-zinc-800">
                <span className="font-bold text-emerald-400">{selectedNews.badge || selectedNews.category}</span>
                <span>Publicado em {formatNewsDate(selectedNews.date)}</span>
              </div>

              {/* Texto da Notícia */}
              <div className="text-xs sm:text-sm md:text-base leading-relaxed whitespace-pre-line text-zinc-200 font-normal space-y-4">
                {selectedNews.content}
              </div>
            </div>

            {/* Rodapé */}
            <div className="p-3 sm:p-6 bg-zinc-950/80 border-t border-zinc-800 flex items-center justify-between gap-3 shrink-0">
              <button
                onClick={() => handleShareNews(selectedNews)}
                className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 hover:text-white text-xs font-bold transition flex items-center gap-2 cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-emerald-400" />
                <span>Compartilhar</span>
              </button>

              <button
                onClick={() => setSelectedNews(null)}
                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-lg shadow-emerald-950/50 cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
