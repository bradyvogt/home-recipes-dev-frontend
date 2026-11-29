import { supabase } from './supabase'

type IngredientIndexResult = {
  ok: true
  indexed: number
  recipeIngredient: unknown[]
}

const isIngredientIndexResult = (value: unknown): value is IngredientIndexResult => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  return record.ok === true
    && typeof record.indexed === 'number'
    && Array.isArray(record.recipeIngredient)
}

export async function indexRecipeIngredients(recipeId: string, force = false) {
  const { data, error } = await supabase.functions.invoke('index-recipe', {
    body: { recipeId, force },
  })

  if (error) throw new Error(error.message)
  if (!isIngredientIndexResult(data)) {
    const errorMessage = data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
      ? data.error
      : 'Unable to index recipe ingredients.'
    throw new Error(errorMessage)
  }

  return data
}
