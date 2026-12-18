// Utility functions for handling @ mentions in posts and comments

/**
 * Detects @ mentions in text content
 * Returns array of mentioned user names
 */
export function detectMentions(content: string): string[] {
  // @ then a name, accents included (@Amélie); not the middle of an email address
  const mentionRegex = /(?<![\p{L}\p{N}_.])@([\p{L}\p{N}_]+)/gu;
  const mentions: string[] = [];
  let match;
  
  while ((match = mentionRegex.exec(content)) !== null) {
    mentions.push(match[1]);
  }
  
  return mentions;
}

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/**
 * Whether one of the mentions names this person: their first name (@Ann) or their
 * whole name written together (@AnnSmith), in any case and with or without accents
 */
export function mentionsName(mentions: string[], name: string | null | undefined): boolean {
  const words = plain(name ?? '').split(/\s+/).filter(Boolean)
  if (!words.length) return false
  const first = words[0]
  // Jean-Marc: @JeanMarc or @Jean
  const ways = new Set([first.replace(/-/g, ''), first.split('-')[0], words.join('').replace(/-/g, '')])
  return mentions.some(m => ways.has(plain(m)))
}

/**
 * Highlights @ mentions in text with HTML/React styling
 * Returns formatted content with mentions wrapped in spans
 */
export function formatMentions(content: string): string {
  return content.replace(
    /@(\w+)/g,
    '<span class="text-violet-600 dark:text-violet-400 font-semibold">@$1</span>'
  );
}

/**
 * Gets partner ID from user's profile for mention notifications
 */
export async function getPartnerId(supabase: any, userId: string): Promise<string | null> {
  const { data: profile } = await supabase
    .from('profiles')
    .select('partner_id')
    .eq('id', userId)
    .single();
    
  return profile?.partner_id || null;
}
