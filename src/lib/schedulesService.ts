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
  phone?: string | null;
  photo?: string | null;
}

/** Busca pessoas na base de membros (nome), para o seletor da escala. */
export async function searchMembers(term: string): Promise<MemberOption[]> {
  const supabase = getSupabase();
  if (!supabase || term.trim().length < 2) return [];
  const { data, error } = await supabase
    .from('members')
    .select('id, full_name, email, mobile_phone, phone, photo')
    .ilike('full_name', `%${term.trim()}%`)
    .order('full_name', { ascending: true })
    .limit(12);
  if (error || !data) return [];
  return (data as Record<string, unknown>[]).map((m) => ({
    id: m.id as number,
    full_name: String(m.full_name || ''),
    email: (m.email as string) || null,
    phone: (m.mobile_phone as string) || (m.phone as string) || null,
    photo: (m.photo as string) || null,
  }));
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

/** Funções de escala das células (e-mail em lote para os membros). */
export const CELL_FUNCTIONS: ScheduleFunction[] = [
  {
    key: 'limpeza-templo',
    label: 'Limpeza do Templo',
    instructions: `• Limpar o templo
• Retirar os lixos comuns do templo
• Limpar o altar e o púlpito
• Passar pano nas caixas de som e no aquário da bateria
• Organizar e limpar as cadeiras
• Deixar o templo pronto para o culto`,
  },
  {
    key: 'limpeza-areas',
    label: 'Limpeza de Banheiros, Cozinha, Salinhas e Gabinete Pastoral',
    instructions: `• Lavar os banheiros
• Trocar os sacos dos lixos
• Recarregar as saboneteiras
• Verificar se há papel higiênico e papel toalha
• Limpar a cozinha
• Limpar as salas e organizar as cadeiras das salas
• Limpar e organizar o gabinete pastoral`,
  },
  {
    key: 'apoio-recepcao',
    label: 'Apoio / Recepção',
    instructions: `INSTRUÇÕES PARA O APOIO:
• Responsável por qualquer demanda logística do culto
• Garantir copos sempre abastecidos no suporte de copos do bebedouro
• Colocar a taça e a garrafa de água para o ministrante
• Levar o gazofilácio na hora da oferta e retirar quando finalizar
• Nos momentos de ministração (direção do culto, oferta e Palavra), mover o púlpito conforme necessário

INSTRUÇÕES PARA A RECEPÇÃO:
• Chegar 30 minutos antes do culto
• Recepcionar as pessoas com sorriso e estratégias para o melhor acolhimento
• Garantir que a igreja estará aberta no horário correto
• Ficar vigilante durante todo o culto, impedindo a entrada de animais ou possíveis ameaças

Fale com a sua liderança sobre o seu interesse em servir em alguma dessas frentes.`,
  },
];

export interface CellSchedule {
  id: string;
  service_date: string;
  service_name: string;
  function_key: string;
  function_label: string;
  cell_id: number;
  cell_name: string;
  instructions: string;
  email_status: string;
  email_sent_at: string | null;
  recipients_count: number | null;
}

export interface CellOption {
  id: number;
  name: string;
  category: string | null;
}

export async function getCellOptions(): Promise<CellOption[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('cells')
    .select('id, name, category')
    .order('name', { ascending: true });
  if (error || !data) return [];
  return data as CellOption[];
}

export async function getCellSchedules(serviceDate: string): Promise<CellSchedule[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('cell_service_schedules')
    .select('*')
    .eq('service_date', serviceDate);
  if (error || !data) return [];
  return data as CellSchedule[];
}

export async function saveCellScheduleAndNotify(input: {
  service_date: string;
  service_name: string;
  fn: ScheduleFunction;
  cell: CellOption; // id 0 = todas as células
  created_by: string;
}): Promise<{ schedule: CellSchedule; sent: number; total: number }> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('Supabase não configurado');
  const { data, error } = await supabase
    .from('cell_service_schedules')
    .upsert(
      {
        service_date: input.service_date,
        service_name: input.service_name,
        function_key: input.fn.key,
        function_label: input.fn.label,
        cell_id: input.cell.id,
        cell_name: input.cell.name,
        instructions: input.fn.instructions,
        email_status: 'pendente',
        created_by: input.created_by,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'service_date,service_name,function_key' },
    )
    .select('*')
    .single();
  if (error || !data) throw new Error(error?.message || 'Erro ao salvar a escala da célula');

  const { data: result, error: fnError } = await supabase.functions.invoke('send-cell-schedule-email', {
    body: { cell_schedule_id: data.id },
  });
  if (fnError) {
    throw new Error(fnError.message || 'Escala salva, mas o e-mail em lote não foi enviado.');
  }
  if (result?.error) throw new Error(result.error);
  return { schedule: data as CellSchedule, sent: result?.sent ?? 0, total: result?.total ?? 0 };
}

export async function deleteCellSchedule(id: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  await supabase.from('cell_service_schedules').delete().eq('id', id);
}
