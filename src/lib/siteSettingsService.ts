import { getSupabase } from './supabase';

export interface SiteSettings {
  brandColor: string;
  bannerUrl: string;
  announcementEnabled: boolean;
  announcementText: string;
  announcementLink: string;
  showSermons: boolean;
  showNews: boolean;
  showSchedule: boolean;
  showLocation: boolean;
  footerText: string;
  showObra: boolean;
  obraTitle: string;
  obraText: string;
  obraGoal: number;
  obraRaised: number;
  obraPixKey: string;
  obraPixName: string;
  obraVideoUrl: string;
  showBanner: boolean;
  sectionOrder: string[];
}

export const DEFAULT_SETTINGS: SiteSettings = {
  brandColor: '#2563eb',
  bannerUrl: '/banner.png',
  announcementEnabled: false,
  announcementText: '',
  announcementLink: '',
  showSermons: true,
  showNews: true,
  showSchedule: true,
  showLocation: true,
  footerText: '',
  showObra: true,
  obraTitle: 'Contribua com esta OBRA',
  obraText: 'Estamos construindo o novo templo da Nova Aliança Esperança. Cada oferta nos aproxima desse sonho — contribua com o valor que Deus colocar no seu coração.',
  obraGoal: 0,
  obraRaised: 0,
  obraPixKey: '1d362bc4-b229-4ce0-bc62-be6c9c75c53d',
  obraPixName: 'GILSON ANTONIO DE ARAUJO',
  obraVideoUrl: 'https://yzfklvqyveugjlbissmq.supabase.co/storage/v1/object/public/site-media/obra-video.mp4',
  showBanner: true,
  sectionOrder: ['banner', 'obra', 'pregacoes', 'noticias', 'programacao', 'localizacao'],
};

export const SECTION_LABELS: Record<string, string> = {
  banner: 'Banner principal',
  obra: 'Obra do Novo Templo',
  pregacoes: 'Pregações Recentes',
  noticias: 'Notícias e Comunicados',
  programacao: 'Programação e Cultos',
  localizacao: 'Onde Estamos (mapa)',
};

const CACHE_KEY = 'site_settings_v1';

export function cachedSettings(): SiteSettings {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return DEFAULT_SETTINGS;
}

export async function getSiteSettings(): Promise<SiteSettings> {
  const supabase = getSupabase();
  if (!supabase) return cachedSettings();
  const { data, error } = await supabase.from('site_settings').select('value').eq('key', 'front').maybeSingle();
  if (error || !data) return cachedSettings();
  const parsed = typeof data.value === 'string' ? JSON.parse(data.value) : data.value;
  const merged = { ...DEFAULT_SETTINGS, ...(parsed as Partial<SiteSettings>) };
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(merged)); } catch { /* ignore */ }
  return merged;
}

export async function saveSiteSettings(settings: SiteSettings): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('Supabase não configurado.');
  const { error } = await supabase.from('site_settings').upsert({ key: 'front', value: settings, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(settings)); } catch { /* ignore */ }
}
