import { supabase } from '../lib/supabaseClient';

export type RallyOnAIRecommendation = {
  venue_id: string; venue_name: string; city: string; reason: string;
  game_id?: string; game_label?: string; address?: string;
};
export type RallyOnAIDraft = {
  type: 'social_post' | 'promotion_idea' | 'event_announcement';
  title: string; body: string; notes?: string;
};
export type RallyOnAIResponse = {
  message: string; recommendations?: RallyOnAIRecommendation[];
  drafts?: RallyOnAIDraft[]; confidence_note?: string;
};

export async function askRallyOnAI(input:
  | { mode: 'concierge'; message: string; marketId: string; marketName: string; city: string; marketLatitude: number; marketLongitude: number; marketRadius: number; favoriteTeams: string[] }
  | { mode: 'venue_marketing'; venueId: string; objective: string }
): Promise<RallyOnAIResponse> {
  if (!supabase) throw new Error('RallyOn is not connected to its data service.');
  const { data, error } = await supabase.functions.invoke('rallyon-ai', { body: input });
  if (error) throw new Error(error.message || 'RallyOn AI is temporarily unavailable.');
  if (!data || typeof data.message !== 'string') throw new Error('RallyOn AI returned an invalid response.');
  return data as RallyOnAIResponse;
}
