/** Story/tile body blocks as stored in a draft (strings may still be empty while writing). */
import { z } from 'astro/zod';
import * as S from '../schema';

export const draftBlock = z.discriminatedUnion('type', [
  z.object({ type: z.literal('paragraph'), text: z.string().max(20000) }),
  z.object({ type: z.literal('heading'), text: z.string().max(500) }),
  z.object({ type: z.literal('list'), items: z.array(z.string().max(2000)).max(100) }),
  z.object({ type: z.literal('quote'), text: z.string().max(2000) }),
  z.object({ type: z.literal('notes'), items: z.array(z.string().max(4000)).max(100) }),
  z.object({ type: z.literal('figure'), layout: z.enum(['single', 'pair']), images: z.array(S.assetId).min(1).max(2) }),
]);

export function isEmptyBlock(b: any): boolean {
  if (b?.type === 'list' || b?.type === 'notes') return !b.items?.some((x: string) => x.trim());
  if (b?.type === 'paragraph' || b?.type === 'heading' || b?.type === 'quote') return !b.text?.trim();
  return false;
}

export const cleanBlocks = (blocks: any[]) =>
  blocks.filter((b) => !isEmptyBlock(b)).map((b) => (b.type === 'list' || b.type === 'notes' ? { ...b, items: b.items.map((x: string) => x.trim()).filter(Boolean) } : b));
