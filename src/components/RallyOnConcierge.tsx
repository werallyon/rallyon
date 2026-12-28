import React, { useState } from 'react';
import { MessageCircle, Send, Sparkles, X, MapPin, Loader2 } from 'lucide-react';
import { askRallyOnAI, RallyOnAIRecommendation } from '../services/rallyOnAIService';

interface RallyOnConciergeProps { marketId: string; marketName: string; city: string; marketLatitude: number; marketLongitude: number; marketRadius: number; favoriteTeams: string[]; }

export const RallyOnConcierge: React.FC<RallyOnConciergeProps> = ({ marketId, marketName, city, marketLatitude, marketLongitude, marketRadius, favoriteTeams }) => {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [answer, setAnswer] = useState('');
  const [recommendations, setRecommendations] = useState<RallyOnAIRecommendation[]>([]);
  const [confidence, setConfidence] = useState('');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const question = message.trim();
    if (!question || busy) return;
    setBusy(true); setError(''); setAnswer(''); setRecommendations([]); setConfidence(''); setMessage('');
    try {
      const result = await askRallyOnAI({ mode: 'concierge', message: question, marketId, marketName, city, marketLatitude, marketLongitude, marketRadius, favoriteTeams });
      setAnswer(result.message); setRecommendations(result.recommendations || []); setConfidence(result.confidence_note || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'RallyOn AI is unavailable right now.');
      setMessage(question);
    } finally { setBusy(false); }
  };

  return (
    <div className="fixed bottom-20 right-4 z-[60] flex flex-col items-end gap-3">
      {open && (
        <section className="w-[min(92vw,380px)] max-h-[min(70vh,620px)] overflow-hidden rounded-3xl border border-amber-500/30 bg-neutral-950 shadow-2xl shadow-black/50 flex flex-col">
          <header className="flex items-center justify-between border-b border-neutral-800 bg-neutral-900 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500 text-black"><Sparkles className="h-5 w-5" /></span>
              <div><h2 className="text-sm font-black text-white">RallyOn AI Concierge</h2><p className="text-[11px] text-neutral-400">Local sports, venues & things to do</p></div>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Close RallyOn AI" className="rounded-lg p-2 text-neutral-400 hover:bg-neutral-800 hover:text-white"><X className="h-4 w-4" /></button>
          </header>
          <div className="space-y-3 overflow-y-auto p-4">
            <div className="rounded-2xl bg-neutral-900 p-3 text-sm text-neutral-200">Tell me what kind of outing you're looking for. I'll use RallyOn's available venue, game, and verified programming data—not made-up specials or listings.</div>
            {answer && <div className="rounded-2xl border border-neutral-800 bg-neutral-900/70 p-3 text-sm leading-relaxed text-neutral-100 whitespace-pre-wrap">{answer}</div>}
            {recommendations.length > 0 && <div className="space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">Grounded recommendations</p>
              {recommendations.map((item) => <article key={item.venue_id} className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
                <div className="flex items-center gap-2 text-sm font-bold text-white"><MapPin className="h-4 w-4 text-amber-400" />{item.venue_name}</div>
                <p className="mt-1 text-xs text-neutral-400">{item.city}{item.address ? ` · ${item.address}` : ''}</p>
                {item.game_label && <p className="mt-2 text-xs font-semibold text-emerald-300">{item.game_label}</p>}
                <p className="mt-1 text-xs leading-relaxed text-neutral-300">{item.reason}</p>
              </article>)}
            </div>}
            {confidence && <p className="text-[11px] text-neutral-500">{confidence}</p>}
            {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-950/30 p-3 text-xs text-red-300">{error}</p>}
          </div>
          <form onSubmit={submit} className="flex items-center gap-2 border-t border-neutral-800 p-3">
            <input value={message} onChange={(event) => setMessage(event.target.value)} maxLength={1200} placeholder="Where should I go for the game?" className="min-w-0 flex-1 rounded-xl border border-neutral-700 bg-neutral-900 px-3 py-3 text-sm text-white outline-none focus:border-amber-500" />
            <button disabled={busy || !message.trim()} aria-label="Send to RallyOn AI" className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500 text-black disabled:opacity-40">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}</button>
          </form>
        </section>
      )}
      <button onClick={() => setOpen((value) => !value)} className="flex items-center gap-2 rounded-full border border-amber-300/30 bg-amber-500 px-4 py-3 text-sm font-black text-black shadow-xl shadow-black/40 hover:bg-amber-400">
        {open ? <X className="h-5 w-5" /> : <MessageCircle className="h-5 w-5" />}<span>{open ? 'Close' : 'Ask RallyOn AI'}</span>
      </button>
    </div>
  );
};
