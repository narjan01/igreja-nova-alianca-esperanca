import { getSupabase } from './supabase';

export interface Sermon {
  video_id: string;
  title: string;
  description: string;
  published_at: string;
  thumbnail_url: string | null;
}

/**
 * Pregações mais recentes, sincronizadas automaticamente do canal do
 * YouTube da igreja (scripts/sync_youtube.py). O resumo é a descrição
 * do vídeo, como publicada.
 */
export async function getRecentSermons(limit = 4): Promise<Sermon[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('sermons')
    .select('video_id, title, description, published_at, thumbnail_url')
    .order('published_at', { ascending: false })
    .limit(limit);
  if (error || !data) {
    console.warn('Erro ao carregar pregações:', error);
    return [];
  }
  return data as Sermon[];
}
