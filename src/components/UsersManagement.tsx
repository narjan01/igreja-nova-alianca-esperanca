import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck, Search, UserPlus, Trash2, Mail, Music, RefreshCw, CheckCircle2, Clock, Wallet, KeyRound, Baby,
} from 'lucide-react';
import { AuthUser } from '../types';
import {
  ManagedUser, ManagedRole, ROLE_OPTIONS,
  listManagedUsers, inviteManagedUser, resendInvite,
  updateManagedUser, deleteManagedUser, setManagedUserPassword,
} from '../lib/usersService';
import { searchMembers, MemberOption } from '../lib/schedulesService';
import { MemberAvatar } from './MemberAvatar';

const roleLabel = (role: ManagedRole | null) =>
  ROLE_OPTIONS.find((r) => r.value === role)?.label ?? 'Sem cargo';

const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('pt-BR') : '—';

export const UsersManagement: React.FC<{ currentUser: AuthUser }> = ({ currentUser }) => {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Formulário de convite
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<ManagedRole>('leader');
  const [inviteLouvor, setInviteLouvor] = useState(false);
  const [inviteTesoureiro, setInviteTesoureiro] = useState(false);
  const [inviteKids, setInviteKids] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [memberOptions, setMemberOptions] = useState<MemberOption[]>([]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setUsers(await listManagedUsers());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar usuários');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (inviteName.trim().length < 2) { setMemberOptions([]); return; }
    const t = setTimeout(() => searchMembers(inviteName).then(setMemberOptions), 300);
    return () => clearTimeout(t);
  }, [inviteName]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return users;
    return users.filter((u) =>
      u.name.toLowerCase().includes(term) ||
      u.email.toLowerCase().includes(term) ||
      roleLabel(u.role).toLowerCase().includes(term));
  }, [users, search]);

  const act = async (id: string, fn: () => Promise<unknown>, success: string) => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(success);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado');
    } finally {
      setBusyId(null);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviting(true);
    setError(null);
    setNotice(null);
    try {
      await inviteManagedUser({
        name: inviteName.trim(), email: inviteEmail.trim(),
        role: inviteRole, is_louvor_member: inviteLouvor, is_tesoureiro: inviteTesoureiro, is_kids_team_member: inviteKids,
      });
      setNotice(`Convite enviado para ${inviteEmail.trim()} como ${roleLabel(inviteRole)}.`);
      setInviteName(''); setInviteEmail(''); setInviteLouvor(false); setInviteTesoureiro(false); setInviteKids(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao convidar');
    } finally {
      setInviting(false);
    }
  };

  const handleDelete = (user: ManagedUser) => {
    if (!window.confirm(
      `Excluir o acesso de ${user.name || user.email}? A pessoa perde o login do painel.`,
    )) return;
    act(user.id, () => deleteManagedUser(user.id), `Acesso de ${user.name || user.email} excluído.`);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-sky-400" /> Usuários e Acessos
        </h2>
        <p className="text-xs sm:text-sm text-zinc-400">
          Convide pessoas, defina o nível de acesso de cada uma e remova acessos —
          tudo por aqui, sem abrir o Supabase. Líder vê só a própria célula e
          supervisor só a rede dele, automaticamente pelo cadastro da inChurch.
        </p>
      </div>

      {error && (
        <p className="text-xs sm:text-sm text-red-300 bg-red-950/50 border border-red-500/30 rounded-2xl px-4 py-3">{error}</p>
      )}
      {notice && (
        <p className="text-xs sm:text-sm text-emerald-300 bg-emerald-950/50 border border-emerald-500/30 rounded-2xl px-4 py-3">{notice}</p>
      )}

      {/* Convidar */}
      <form onSubmit={handleInvite} className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-5 space-y-4">
        <h3 className="text-sm font-black text-white flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-sky-400" /> Convidar nova pessoa
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="relative">
            <label className="text-[11px] font-bold text-zinc-400 uppercase tracking-wide">Nome (busca na base)</label>
            <input
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="Ex.: Maria Silva"
              className="mt-1 w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-sky-500 outline-none"
            />
            {memberOptions.length > 0 && (
              <div className="absolute z-10 mt-1 w-full rounded-xl bg-zinc-900 border border-zinc-700 overflow-hidden shadow-2xl">
                {memberOptions.map((m) => (
                  <button
                    key={m.id} type="button"
                    onClick={() => {
                      setInviteName(m.full_name);
                      if (m.email) setInviteEmail(m.email);
                      setMemberOptions([]);
                    }}
                    className="w-full text-left px-3.5 py-2.5 text-sm text-zinc-200 hover:bg-zinc-800"
                  >
                    <span className="flex items-center gap-2.5"><MemberAvatar name={m.full_name} photo={m.photo} size={30} /><span>
                      {m.full_name}
                      {m.email && <span className="block text-[11px] text-zinc-500">{m.email}</span>}
                    </span></span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            <label className="text-[11px] font-bold text-zinc-400 uppercase tracking-wide">E-mail</label>
            <input
              type="email" required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="pessoa@email.com"
              className="mt-1 w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-sky-500 outline-none"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-zinc-400 uppercase tracking-wide">Nível de acesso</label>
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as ManagedRole)}
              className="mt-1 w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-sm text-white focus:border-sky-500 outline-none"
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>{r.label} — {r.hint}</option>
              ))}
            </select>
          </div>
          <label className="flex items-end gap-2 pb-2.5 cursor-pointer">
            <input
              type="checkbox" checked={inviteLouvor}
              onChange={(e) => setInviteLouvor(e.target.checked)}
              className="w-4 h-4 accent-sky-500"
            />
            <span className="text-sm text-zinc-200 flex items-center gap-1.5">
              <Music className="w-4 h-4 text-pink-400" /> Também é do Ministério de Louvor
            </span>
          </label>
          <label className="flex items-end gap-2 pb-2.5 cursor-pointer">
            <input
              type="checkbox" checked={inviteTesoureiro}
              onChange={(e) => setInviteTesoureiro(e.target.checked)}
              className="w-4 h-4 accent-emerald-500"
            />
            <span className="text-sm text-zinc-200 flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-emerald-400" /> Também é Tesoureiro (Financeiro)
            </span>
          </label>
          <label className="flex items-end gap-2 pb-2.5 cursor-pointer">
            <input
              type="checkbox" checked={inviteKids}
              onChange={(e) => setInviteKids(e.target.checked)}
              className="w-4 h-4 accent-amber-500"
            />
            <span className="text-sm text-zinc-200 flex items-center gap-1.5">
              <Baby className="w-4 h-4 text-amber-400" /> Também é da Equipe Kids (check-in/out)
            </span>
          </label>
        </div>
        <button
          type="submit" disabled={inviting}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-bold transition"
        >
          <Mail className="w-4 h-4" /> {inviting ? 'Enviando…' : 'Enviar convite por e-mail'}
        </button>
        <p className="text-[11px] text-zinc-500">
          A pessoa recebe um e-mail da igreja para criar a própria senha.
        </p>
      </form>

      {/* Lista */}
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome, e-mail ou cargo…"
              className="w-full rounded-xl bg-zinc-900/60 border border-zinc-800 pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-sky-500 outline-none"
            />
          </div>
          <button
            onClick={load}
            className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white"
            title="Atualizar lista"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {loading ? (
          <p className="text-sm text-zinc-500 py-8 text-center">Carregando usuários…</p>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-zinc-500 py-8 text-center">Nenhum usuário encontrado.</p>
        ) : (
          <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 divide-y divide-zinc-800/80 overflow-hidden">
            {filtered.map((user) => (
              <div key={user.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-black text-white truncate">
                      {user.name || user.email}
                      {user.email === currentUser.email && (
                        <span className="ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/20 text-sky-300 border border-blue-500/30">você</span>
                      )}
                    </p>
                    <p className="text-xs text-zinc-500 truncate">{user.email}</p>
                    <p className="text-[11px] mt-1 flex items-center gap-1.5">
                      {user.confirmed ? (
                        <span className="text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Acesso ativo
                          {user.last_sign_in_at && ` · último login ${formatDate(user.last_sign_in_at)}`}
                        </span>
                      ) : (
                        <span className="text-amber-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> Convite pendente
                          {user.invited_at && ` desde ${formatDate(user.invited_at)}`}
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!user.confirmed && (
                      <button
                        disabled={busyId === user.id}
                        onClick={() => act(user.id, () => resendInvite(user), `Convite reenviado para ${user.email}.`)}
                        className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-bold disabled:opacity-50"
                      >
                        Reenviar convite
                      </button>
                    )}
                    <button
                      disabled={busyId === user.id}
                      onClick={() => {
                        const password = window.prompt(
                          `Nova senha para ${user.name || user.email} (mínimo 8 caracteres).\nA pessoa passa a entrar com essa senha imediatamente.`,
                        );
                        if (password === null) return;
                        if (password.length < 8) { setError('A senha precisa ter pelo menos 8 caracteres.'); return; }
                        act(user.id, () => setManagedUserPassword(user.id, password),
                          `Senha de ${user.name || user.email} alterada.`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-bold disabled:opacity-50 inline-flex items-center gap-1"
                      title="Alterar senha"
                    >
                      <KeyRound className="w-3.5 h-3.5" /> Senha
                    </button>
                    {user.email !== currentUser.email && (
                      <button
                        disabled={busyId === user.id}
                        onClick={() => handleDelete(user)}
                        className="p-2 rounded-lg bg-zinc-800 hover:bg-red-950 text-zinc-400 hover:text-red-300 disabled:opacity-50"
                        title="Excluir acesso"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={user.role ?? 'member'}
                    disabled={busyId === user.id}
                    onChange={(e) => act(
                      user.id,
                      () => updateManagedUser(user.id, { role: e.target.value as ManagedRole }),
                      `${user.name || user.email} agora é ${roleLabel(e.target.value as ManagedRole)}.`,
                    )}
                    className="rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs font-bold text-white focus:border-sky-500 outline-none disabled:opacity-50"
                  >
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                  </select>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={user.is_louvor_member}
                      disabled={busyId === user.id}
                      onChange={(e) => act(
                        user.id,
                        () => updateManagedUser(user.id, { is_louvor_member: e.target.checked }),
                        e.target.checked
                          ? `${user.name || user.email} entrou no Ministério de Louvor.`
                          : `${user.name || user.email} saiu do Ministério de Louvor.`,
                      )}
                      className="w-4 h-4 accent-sky-500"
                    />
                    <span className="text-xs text-zinc-300 flex items-center gap-1">
                      <Music className="w-3.5 h-3.5 text-pink-400" /> Louvor
                    </span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={user.is_tesoureiro}
                      disabled={busyId === user.id}
                      onChange={(e) => act(
                        user.id,
                        () => updateManagedUser(user.id, { is_tesoureiro: e.target.checked }),
                        e.target.checked
                          ? `${user.name || user.email} agora também é Tesoureiro (acesso ao Financeiro).`
                          : `${user.name || user.email} não é mais Tesoureiro.`,
                      )}
                      className="w-4 h-4 accent-emerald-500"
                    />
                    <span className="text-xs text-zinc-300 flex items-center gap-1">
                      <Wallet className="w-3.5 h-3.5 text-emerald-400" /> Tesoureiro
                    </span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={user.is_kids_team_member}
                      disabled={busyId === user.id}
                      onChange={(e) => act(
                        user.id,
                        () => updateManagedUser(user.id, { is_kids_team_member: e.target.checked }),
                        e.target.checked
                          ? `${user.name || user.email} entrou na Equipe Kids (check-in/out).`
                          : `${user.name || user.email} saiu da Equipe Kids.`,
                      )}
                      className="w-4 h-4 accent-amber-500"
                    />
                    <span className="text-xs text-zinc-300 flex items-center gap-1">
                      <Baby className="w-3.5 h-3.5 text-amber-400" /> Kids
                    </span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(user.is_louvor_admin)}
                      disabled={busyId === user.id}
                      onChange={(e) => act(
                        user.id,
                        () => updateManagedUser(user.id, { is_louvor_admin: e.target.checked }),
                        e.target.checked
                          ? `${user.name || user.email} agora é Administrador do Louvor (edita o Portal).`
                          : `${user.name || user.email} não é mais Administrador do Louvor.`,
                      )}
                      className="w-4 h-4 accent-pink-500"
                    />
                    <span className="text-xs text-zinc-300 flex items-center gap-1">
                      <Music className="w-3.5 h-3.5 text-pink-400" /> Admin Louvor
                    </span>
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}
        <p className="text-[11px] text-zinc-500">
          {users.length} usuário(s) com acesso ao painel · {users.filter((u) => !u.confirmed).length} convite(s) pendente(s)
        </p>
      </div>
    </div>
  );
};
