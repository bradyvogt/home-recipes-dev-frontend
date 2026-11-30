import { supabaseUrl } from './supabase'

type SharePreviewKind = 'recipe' | 'recipes' | 'invite'

export function createSharePreviewUrl(kind: SharePreviewKind, identifier: string): string {
  return `${supabaseUrl}/functions/v1/share-preview/${kind}/${encodeURIComponent(identifier)}`
}
