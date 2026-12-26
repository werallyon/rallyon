import React, { useState } from 'react';
import { Copy, Loader2, Sparkles } from 'lucide-react';
import { askRallyOnAI, RallyOnAIDraft } from '../../services/rallyOnAIService';
import { Venue } from '../../types';
import { useAuth } from '../../context/AuthContext';

export const VenueAIMarketingAssistant: React.FC<{ venue: Venue }> = ({ venue }) => {
  const { currentUser } = useAuth();
  const isVerifiedOwner = Boolean(currentUser?.id && venue.claimed && venue.claimedByUserId === currentUser.id);
  const [objective, setObjective] = useState('Help promote our venue for upcoming sports fans this week.');
  const [drafts, setDrafts] = useState<RallyOnAIDraft[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const generate = async () => {
    if (busy || !objective.trim()) return;
    setBusy(true); setError(''); setDrafts([]);
    try {
      const result = await askRallyOnAI({ mode: 'venue_marketing', venueId: venue.id, objective: objective.trim() });
      setMessage(result.message); setDrafts(result.drafts || []);
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to generate marketing drafts.'); }
    finally { setBusy(false); }
  };

  const copyDraft = async (draft: RallyOnAIDraft) => {
    try { await navigator.clipboard.writeText(`${draft.title}\n\n${draft.body}`); }
    catch { setError('Clipboard access was unavailable. Select and copy the draft manually.'); }
  };

  if (!isVerifiedOwner) return <section className="rounded-2xl border border-neutral-800 bg-neutral-900 p-5 space-y-2"><h2 className="text-base font-black text-white">AI Marketing Studio is locked</h2><p className="text-sm text-neutral-400">This tool is available after this venue is claimed and the signed-in account is verified as its owner.</p></section>;

  return <section className="space-y-5">
    <div className="rounded-3xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 to-neutral-900 p-5 space-y-3">
      <div className="flex items-center gap-2 text-amber-300"><Sparkles className="h-5 w-5" /><h2 className="text-lg font-black text-white">RallyOn AI Marketing Studio</h2></div>
      <p className="text-sm text-neutral-300">Generate social posts, promotion concepts, and event announcements from your verified venue profile and confirmed programming. Nothing is published automatically.</p>
      <textarea value={objective} onChange={(event) => setObjective(event.target.value)} rows={3} maxLength={1000} className="w-full rounded-xl border border-neutral-700 bg-neutral-950 p-3 text-sm text-white outline-none focus:border-amber-500" placeholder="What do you want to promote?" />
      <button onClick={generate} disabled={busy || !objective.trim()} className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-sm font-black text-black disabled:opacity-40">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}Generate marketing drafts</button>
    </div>
    {message && <p className="rounded-xl bg-neutral-900 p-3 text-sm text-neutral-200">{message}</p>}
    {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-950/30 p-3 text-sm text-red-300">{error}</p>}
    {drafts.map((draft, index) => <article key={draft.type} className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4 space-y-2">
      <div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">{draft.type.replaceAll('_', ' ')}</p><h3 className="text-sm font-black text-white">{draft.title || `Draft ${index + 1}`}</h3></div>
        <button onClick={() => copyDraft(draft)} aria-label="Copy marketing draft" className="rounded-lg border border-neutral-700 p-2 text-neutral-300 hover:bg-neutral-800"><Copy className="h-4 w-4" /></button>
      </div>
      <p className="whitespace-pre-wrap text-sm leading-relaxed text-neutral-200">{draft.body}</p>
      {draft.notes && <p className="text-xs text-neutral-500">Review before publishing: {draft.notes}</p>}
    </article>)}
  </section>;
};
