import React from 'react';

/** Foto da pessoa da base (members.photo, sincronizada da inChurch).
 *  Sem foto, mostra as iniciais — quando a foto for atualizada na
 *  inChurch, a sync traz e ela passa a aparecer automaticamente. */
export const MemberAvatar: React.FC<{ name: string; photo?: string | null; size?: number }> = ({ name, photo, size = 32 }) => {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?';
  if (photo) {
    return <img src={photo} alt={name} className="rounded-full object-cover shrink-0 border border-zinc-700"
      style={{ width: size, height: size }} loading="lazy" />;
  }
  return (
    <span className="rounded-full shrink-0 inline-flex items-center justify-center bg-sky-700/40 border border-sky-500/40 text-sky-200 font-black"
      style={{ width: size, height: size, fontSize: Math.max(10, size * 0.36) }}>{initials}</span>
  );
};
