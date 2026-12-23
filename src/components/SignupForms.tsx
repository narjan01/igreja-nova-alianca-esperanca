import React, { useEffect, useState } from 'react';
import { HeartHandshake, UserPlus, ArrowLeft } from 'lucide-react';
import { getSupabase } from '../lib/supabase';

const inputCls = 'w-full rounded-xl bg-zinc-950 border border-zinc-700 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500 placeholder-zinc-600';
const labelCls = 'text-xs font-bold text-zinc-300 block mb-1';

async function callSignup(body: Record<string, unknown>): Promise<string | null> {
  const supabase = getSupabase();
  if (!supabase) return 'Supabase não configurado.';
  const { data, error } = await supabase.functions.invoke('public-signup', { body });
  if (error) {
    try {
      const ctx = await (error as { context?: Response }).context?.json();
      if (ctx?.error) return ctx.error;
    } catch { /* ignore */ }
    return error.message;
  }
  if (data?.error) return data.error;
  return null;
}

export const VisitorSignupForm: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    const err = await callSignup({
      action: 'signup', kind: 'visitor',
      full_name: form.name, email: form.email, password: form.password, phone: form.phone,
    });
    setBusy(false);
    if (err) setError(err); else setDone(true);
  };

  if (done) return (
    <div className="text-center space-y-3 py-4">
      <p className="text-4xl">🙏</p>
      <h2 className="text-lg font-black text-white">Quase lá, {form.name.split(' ')[0]}!</h2>
      <p className="text-sm text-zinc-400">Enviamos um link de confirmação para <strong className="text-zinc-200">{form.email}</strong>. Clique nele e depois faça login — seu acesso de visitante estará ativo.</p>
      <button onClick={onBack} className="text-sm font-bold text-sky-400">Voltar ao login</button>
    </div>
  );

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="text-center space-y-2">
        <HeartHandshake className="w-10 h-10 text-amber-400 mx-auto" />
        <h2 className="text-xl font-black text-white">Seja bem-vindo(a)!</h2>
        <p className="text-xs text-zinc-400 leading-relaxed">
          A <strong className="text-zinc-200">Igreja Nova Aliança Esperança</strong>, em João Pessoa, é uma família
          que vive a Palavra com alegria: cultos aos domingos às 18h, Quarta de Ensino às 19h30 e Aliança Jovem aos
          sábados às 19h. Cadastre-se rapidinho para acompanhar suas crianças no Kids e ficar por dentro da casa.
        </p>
      </div>
      <div><label className={labelCls}>Seu nome</label>
        <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} placeholder="Nome completo" /></div>
      <div><label className={labelCls}>E-mail</label>
        <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputCls} placeholder="voce@email.com" /></div>
      <div><label className={labelCls}>Telefone / WhatsApp</label>
        <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputCls} placeholder="(83) 99999-9999" /></div>
      <div><label className={labelCls}>Crie uma senha</label>
        <input required type="password" minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={inputCls} placeholder="Mínimo 8 caracteres" /></div>
      {error && <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2.5">{error}</p>}
      <button disabled={busy} className="w-full rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-zinc-950 font-black py-3 text-sm">
        {busy ? 'Cadastrando…' : 'Cadastrar como visitante'}
      </button>
      <button type="button" onClick={onBack} className="w-full text-center text-xs font-semibold text-zinc-400 hover:text-zinc-200">
        <ArrowLeft className="w-3.5 h-3.5 inline -mt-0.5" /> Voltar ao login
      </button>
    </form>
  );
};

interface MemberPrefill { name?: string; email?: string; phone?: string; passwordless?: boolean }

export const MemberSignupForm: React.FC<{ onBack: () => void; prefill?: MemberPrefill }> = ({ onBack, prefill }) => {
  const [cells, setCells] = useState<{ id: number; name: string; category: string | null }[]>([]);
  const [form, setForm] = useState({
    name: prefill?.name || '', email: prefill?.email || '', password: '', phone: prefill?.phone || '',
    gender: '', birthday: '', cpf: '', rg: '', marital_status: '', marriage_date: '',
    baptized: '', baptism_date: '', occupation: '',
    street_address: '', address_number: '', address_complement: '', neighborhood: '',
    city: 'João Pessoa', state: 'PB', zip_code: '', cell_id: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    (async () => {
      const supabase = getSupabase();
      if (!supabase) return;
      const { data } = await supabase.functions.invoke('public-signup', { body: { action: 'cells' } });
      if (data?.cells) setCells(data.cells);
    })();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    const cell = cells.find((c) => String(c.id) === form.cell_id);
    const err = await callSignup({
      action: 'signup', kind: 'member',
      full_name: form.name, email: form.email,
      password: prefill?.passwordless ? 'VisitanteJaTemSenha1' : form.password,
      phone: form.phone,
      cell_id: cell?.id || null, cell_name: cell?.name || null,
      data: {
        gender: form.gender || null, birthday: form.birthday || null,
        cpf: form.cpf || null, rg: form.rg || null,
        marital_status: form.marital_status || null, marriage_date: form.marriage_date || null,
        baptized: form.baptized === '' ? null : form.baptized === 'sim',
        baptism_date: form.baptism_date || null, occupation: form.occupation || null,
        street_address: form.street_address || null, address_number: form.address_number || null,
        address_complement: form.address_complement || null, neighborhood: form.neighborhood || null,
        city: form.city, state: form.state, zip_code: form.zip_code || null,
      },
    });
    setBusy(false);
    if (err) setError(err); else setDone(true);
  };

  if (done) return (
    <div className="text-center space-y-3 py-4">
      <p className="text-4xl">🎉</p>
      <h2 className="text-lg font-black text-white">Cadastro enviado, {form.name.split(' ')[0]}!</h2>
      <p className="text-sm text-zinc-400">
        Enviamos um link de confirmação para <strong className="text-zinc-200">{form.email}</strong>.
        Ao confirmar e fazer login, seu cadastro é finalizado e vinculado à sua célula.
      </p>
      <button onClick={onBack} className="text-sm font-bold text-sky-400">Voltar</button>
    </div>
  );

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="text-center space-y-2">
        <UserPlus className="w-10 h-10 text-sky-400 mx-auto" />
        <h2 className="text-xl font-black text-white">Desejo me tornar membro</h2>
        <p className="text-xs text-zinc-400">Preencha seu cadastro completo. Você receberá um e-mail de confirmação para finalizar.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2"><label className={labelCls}>Nome completo *</label>
          <input required value={form.name} onChange={(e) => set('name', e.target.value)} className={inputCls} /></div>
        <div><label className={labelCls}>E-mail *</label>
          <input required type="email" value={form.email} onChange={(e) => set('email', e.target.value)} className={inputCls} /></div>
        <div><label className={labelCls}>Telefone / WhatsApp *</label>
          <input required value={form.phone} onChange={(e) => set('phone', e.target.value)} className={inputCls} placeholder="(83) 99999-9999" /></div>
        {!prefill?.passwordless && (
          <div className="sm:col-span-2"><label className={labelCls}>Crie uma senha *</label>
            <input required type="password" minLength={8} value={form.password} onChange={(e) => set('password', e.target.value)} className={inputCls} placeholder="Mínimo 8 caracteres" /></div>
        )}
        <div><label className={labelCls}>Sexo</label>
          <select value={form.gender} onChange={(e) => set('gender', e.target.value)} className={inputCls}>
            <option value="">Selecione</option><option value="male">Masculino</option><option value="female">Feminino</option>
          </select></div>
        <div><label className={labelCls}>Data de nascimento</label>
          <input type="date" value={form.birthday} onChange={(e) => set('birthday', e.target.value)} className={inputCls} /></div>
        <div><label className={labelCls}>CPF</label>
          <input value={form.cpf} onChange={(e) => set('cpf', e.target.value)} className={inputCls} placeholder="000.000.000-00" /></div>
        <div><label className={labelCls}>RG</label>
          <input value={form.rg} onChange={(e) => set('rg', e.target.value)} className={inputCls} /></div>
        <div><label className={labelCls}>Estado civil</label>
          <select value={form.marital_status} onChange={(e) => set('marital_status', e.target.value)} className={inputCls}>
            <option value="">Selecione</option>
            {['Solteiro(a)', 'Casado(a)', 'Divorciado(a)', 'Viúvo(a)', 'União estável'].map((s) => <option key={s} value={s}>{s}</option>)}
          </select></div>
        <div><label className={labelCls}>Data de casamento</label>
          <input type="date" value={form.marriage_date} onChange={(e) => set('marriage_date', e.target.value)} className={inputCls} /></div>
        <div><label className={labelCls}>É batizado(a)?</label>
          <select value={form.baptized} onChange={(e) => set('baptized', e.target.value)} className={inputCls}>
            <option value="">Selecione</option><option value="sim">Sim</option><option value="nao">Não</option>
          </select></div>
        <div><label className={labelCls}>Data do batismo</label>
          <input type="date" value={form.baptism_date} onChange={(e) => set('baptism_date', e.target.value)} className={inputCls} /></div>
        <div className="sm:col-span-2"><label className={labelCls}>Profissão</label>
          <input value={form.occupation} onChange={(e) => set('occupation', e.target.value)} className={inputCls} /></div>

        <div className="sm:col-span-2"><label className={labelCls}>Rua</label>
          <input value={form.street_address} onChange={(e) => set('street_address', e.target.value)} className={inputCls} /></div>
        <div><label className={labelCls}>Número</label>
          <input value={form.address_number} onChange={(e) => set('address_number', e.target.value)} className={inputCls} /></div>
        <div><label className={labelCls}>Complemento</label>
          <input value={form.address_complement} onChange={(e) => set('address_complement', e.target.value)} className={inputCls} /></div>
        <div><label className={labelCls}>Bairro</label>
          <input value={form.neighborhood} onChange={(e) => set('neighborhood', e.target.value)} className={inputCls} /></div>
        <div><label className={labelCls}>CEP</label>
          <input value={form.zip_code} onChange={(e) => set('zip_code', e.target.value)} className={inputCls} placeholder="58000-000" /></div>
        <div><label className={labelCls}>Cidade</label>
          <input value={form.city} onChange={(e) => set('city', e.target.value)} className={inputCls} /></div>
        <div><label className={labelCls}>Estado</label>
          <input value={form.state} onChange={(e) => set('state', e.target.value)} className={inputCls} maxLength={2} /></div>

        <div className="sm:col-span-2"><label className={labelCls}>Qual é a sua célula? *</label>
          <select required value={form.cell_id} onChange={(e) => set('cell_id', e.target.value)} className={inputCls}>
            <option value="">Selecione sua célula</option>
            {cells.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}{c.category ? ` · ${c.category === 'Adultos' ? 'Rede Ekballo' : c.category}` : ''}
              </option>
            ))}
            <option value="">Ainda não tenho célula</option>
          </select></div>
      </div>

      {error && <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2.5">{error}</p>}
      <button disabled={busy} className="w-full rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-black py-3 text-sm">
        {busy ? 'Enviando cadastro…' : 'Enviar cadastro de membro'}
      </button>
      <button type="button" onClick={onBack} className="w-full text-center text-xs font-semibold text-zinc-400 hover:text-zinc-200">
        <ArrowLeft className="w-3.5 h-3.5 inline -mt-0.5" /> Voltar
      </button>
    </form>
  );
};
