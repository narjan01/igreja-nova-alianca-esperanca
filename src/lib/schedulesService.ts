import { getSupabase } from './supabase';

export interface ScheduleFunction {
  key: string;
  label: string;
  instructions: string;
}

/** Funções fixas do culto de domingo, com as instruções enviadas por e-mail. */
export const SUNDAY_FUNCTIONS: ScheduleFunction[] = [
  {
    key: 'direcao',
    label: 'Direção',
    instructions: `Você fará a direção do culto:
• Abertura do culto
• Anunciar os avisos
• Chamar o ministrante da Palavra e as pessoas que orarão por ele para a ministração`,
  },
  {
    key: 'oracao-cura',
    label: 'Oração de Cura',
    instructions: `Após a segunda música do louvor, você fará a Oração de Cura / Profética.
Ao concluir, devolva a condução para o Ministério de Louvor.`,
  },
  {
    key: 'dizimo',
    label: 'Dízimo',
    instructions: `Você é o(a) responsável pelo momento do dízimo: traga uma breve mensagem com referências bíblicas e dê as instruções abaixo:
1. QR Code Pix disponível atrás das cadeiras e no telão.
2. Ao dizimar, escrever na descrição do Pix: Dízimo. Caso seja oferta, não precisa escrever. Caso seja em espécie, pegue o envelope: na parte "nome", escreva seu nome completo; na parte "dízimo", escreva o valor que você está dizimando. Caso vá dar dízimo e oferta juntos, especifique na parte "oferta" o valor da sua oferta, sem esquecer de anotar também o valor do dízimo acima. Se for só oferta, não precisa usar envelope: é só colocar direto no gazofilácio.
3. Ressalte que é um momento em que devemos ofertar com alegria.`,
  },
  {
    key: 'palavra',
    label: 'Palavra',
    instructions: `Você é o(a) ministrante que levará a Palavra neste culto.
Que o Senhor te use poderosamente para edificar a igreja!`,
  },
];

export interface ServiceSchedule {
  id: string;
  service_date: string;
  service_name: string;
  function_key: string;
  function_label: string;
  person_name: string;
  person_email: string | null;
  member_id: number | null;
  instructions: string;
  email_status: string;
  email_sent_at: string | null;
}

export interface MemberOption {
  id: number;
  full_name: string;
  email: string | null;
}

/** Busca pessoas na base de membros (nome), para o seletor da escala. */
export async function searchMembers(term: string): Promise<MemberOption[]> {
  const supabase = getSupabase();
  if (!supabase || term.trim().length < 2) return [];
  const { data, error } = await supabase
    .from('members')
    .select('id, full_name, email')
    .ilike('full_name', `%${term.trim()}%`)
    .order('full_name', { ascending: true })
    .limit(12);
  if (error || !data) return [];
  return data as MemberOption[];
}

export async function getSchedules(serviceDate: string): Promise<ServiceSchedule[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('service_schedules')
    .select('*')
    .eq('service_date', serviceDate);
  if (error || !data) return [];
  return data as ServiceSchedule[];
}

/** Renomeia o culto em todas as escalas já salvas daquela data. */
export async function renameService(serviceDate: string, serviceName: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('Supabase não configurado');
  const { error } = await supabase
    .from('service_schedules')
    .update({ service_name: serviceName })
    .eq('service_date', serviceDate);
  if (error) throw new Error(error.message);
}

export interface SaveScheduleInput {
  service_date: string;
  service_name: string;
  function_key: string;
  function_label: string;
  person_name: string;
  person_email: string | null;
  member_id: number | null;
  instructions: string;
  created_by: string | null;
}

/** Salva a escala e dispara o e-mail personalizado para a pessoa. */
export async function saveScheduleAndNotify(
  input: SaveScheduleInput,
): Promise<{ schedule: ServiceSchedule; emailError: string | null }> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('Supabase não configurado');
  const { data, error } = await supabase
    .from('service_schedules')
    .upsert(
      { ...input, email_status: 'pendente', updated_at: new Date().toISOString() },
      { onConflict: 'service_date,service_name,function_key' },
    )
    .select('*')
    .single();
  if (error || !data) throw new Error(error?.message || 'Erro ao salvar a escala');

  const schedule = data as ServiceSchedule;
  if (!schedule.person_email) {
    return { schedule, emailError: 'Pessoa sem e-mail cadastrado — escala salva, e-mail não enviado.' };
  }
  const { error: fnError } = await supabase.functions.invoke('send-schedule-email', {
    body: { scheduleId: schedule.id },
  });
  if (fnError) {
    let message = fnError.message;
    try {
      const ctx = (fnError as { context?: Response }).context;
      if (ctx) {
        const body = await ctx.clone().json();
        if (body?.error) message = body.error;
      }
    } catch {
      /* mantém a mensagem original */
    }
    return { schedule, emailError: message };
  }
  return { schedule: { ...schedule, email_status: 'enviado' }, emailError: null };
}

export async function deleteSchedule(id: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  await supabase.from('service_schedules').delete().eq('id', id);
}
