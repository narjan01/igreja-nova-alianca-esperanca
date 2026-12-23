import React from 'react';

export const SkeletonCards: React.FC<{ count?: number; label?: string }> = ({ count = 6, label = 'Carregando…' }) => (
  <div className="space-y-4" role="status" aria-label={label}>
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-4 space-y-3 animate-pulse">
          <div className="h-4 w-2/3 rounded bg-zinc-800" />
          <div className="h-3 w-1/2 rounded bg-zinc-800" />
          <div className="h-3 w-3/4 rounded bg-zinc-800" />
          <div className="h-9 w-full rounded-xl bg-zinc-800" />
        </div>
      ))}
    </div>
    <p className="text-xs text-zinc-500 text-center">{label}</p>
  </div>
);
