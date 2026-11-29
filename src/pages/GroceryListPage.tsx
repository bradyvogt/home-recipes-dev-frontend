import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { Toast } from '../components/Toast'
import { GROCERY_AISLES, groceryAisleSortOrder } from '../lib/groceryAisles'

type GroceryItem = {
  id: string
  name: string
  core_name: string | null
  walmart_aisle: string
  sort_order: number
  is_completed: boolean
  created_at: string
}

type IngredientMetadata = {
  core_name: string
  walmart_aisle: string
  sort_order: number
}

const compareItems = (first: GroceryItem, second: GroceryItem) =>
  Number(first.is_completed) - Number(second.is_completed)
  || first.sort_order - second.sort_order
  || first.created_at.localeCompare(second.created_at)

export function GroceryListPage() {
  const [householdId, setHouseholdId] = useState<string | null>(null)
  const [items, setItems] = useState<GroceryItem[]>([])
  const [newItem, setNewItem] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    const loadItems = async () => {
      setIsLoading(true)
      setMessage('')

      try {
        const { data: householdData, error: householdError } = await supabase.rpc('get_my_household_id')
        if (householdError) throw householdError

        if (!householdData) {
          setHouseholdId(null)
          setItems([])
          return
        }

        const currentHouseholdId = String(householdData)
        setHouseholdId(currentHouseholdId)

        const { data, error } = await supabase
          .from('grocery_items')
          .select('id, name, core_name, walmart_aisle, sort_order, is_completed, created_at')
          .eq('household_id', currentHouseholdId)
          .order('is_completed', { ascending: true })

        if (error) throw error
        const coreNames = [...new Set((data ?? [])
          .map((item) => item.core_name)
          .filter((coreName): coreName is string => Boolean(coreName)))]
        let metadataByCoreName = new Map<string, IngredientMetadata>()
        if (coreNames.length) {
          const { data: metadata, error: metadataError } = await supabase
            .from('ingredients')
            .select('core_name, walmart_aisle, sort_order')
            .in('core_name', coreNames)

          if (metadataError) throw metadataError
          metadataByCoreName = new Map((metadata ?? []).map((ingredient) => [ingredient.core_name, ingredient]))
        }

        setItems((data ?? []).map((item) => {
          const metadata = item.core_name ? metadataByCoreName.get(item.core_name) : undefined
          return {
            ...item,
            walmart_aisle: item.walmart_aisle ?? metadata?.walmart_aisle ?? 'Uncategorized',
            sort_order: item.sort_order ?? metadata?.sort_order ?? 999,
          }
        }).sort(compareItems))
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Unable to load the grocery list.')
      } finally {
        setIsLoading(false)
      }
    }

    void loadItems()
  }, [])

  const handleAddItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = newItem.trim()
    if (!name || !householdId) return

    setIsSaving(true)
    setMessage('')

    try {
      const { data, error } = await supabase
        .from('grocery_items')
        .insert({ household_id: householdId, name })
        .select('id, name, core_name, walmart_aisle, sort_order, is_completed, created_at')
        .single()

      if (error) throw error
      setItems((current) => [...current, {
        ...data,
        walmart_aisle: data.walmart_aisle ?? 'Uncategorized',
        sort_order: data.sort_order ?? 999,
      }].sort(compareItems))
      setNewItem('')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to add this item.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleToggleItem = async (item: GroceryItem) => {
    setMessage('')
    const { error } = await supabase
      .from('grocery_items')
      .update({ is_completed: !item.is_completed })
      .eq('id', item.id)

    if (error) {
      setMessage(error.message)
      return
    }

    setItems((current) => current
      .map((currentItem) => currentItem.id === item.id
        ? { ...currentItem, is_completed: !item.is_completed }
        : currentItem)
      .sort(compareItems))
  }

  const handleAisleChange = async (item: GroceryItem, aisle: string) => {
    const sortOrder = groceryAisleSortOrder(aisle)
    setMessage('')
    setIsSaving(true)
    try {
      if (item.core_name) {
        const { error } = await supabase
          .from('ingredients')
          .update({ walmart_aisle: aisle, sort_order: sortOrder })
          .eq('core_name', item.core_name)

        if (error) throw error

        setItems((current) => current
          .map((currentItem) => currentItem.core_name === item.core_name
            ? { ...currentItem, walmart_aisle: aisle, sort_order: sortOrder }
            : currentItem)
          .sort(compareItems))
        return
      }

      const { error } = await supabase
        .from('grocery_items')
        .update({ walmart_aisle: aisle, sort_order: sortOrder })
        .eq('id', item.id)

      if (error) throw error

      setItems((current) => current
        .map((currentItem) => currentItem.id === item.id
          ? { ...currentItem, walmart_aisle: aisle, sort_order: sortOrder }
          : currentItem)
        .sort(compareItems))
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update this aisle.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleClearCompleted = async () => {
    if (!householdId) return

    setIsSaving(true)
    setMessage('')

    try {
      const { error } = await supabase
        .from('grocery_items')
        .delete()
        .eq('household_id', householdId)
        .eq('is_completed', true)

      if (error) throw error
      setItems((current) => current.filter((item) => !item.is_completed))
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to clear completed items.')
    } finally {
      setIsSaving(false)
    }
  }

  const completedCount = items.filter((item) => item.is_completed).length
  const remainingCount = items.length - completedCount
  const groupedItems = items.reduce<Array<{ aisle: string; sortOrder: number; completed: boolean; items: GroceryItem[] }>>((groups, item) => {
    const group = groups.find((candidate) =>
      candidate.aisle === item.walmart_aisle && candidate.completed === item.is_completed)
    if (group) {
      group.items.push(item)
    } else {
      groups.push({
        aisle: item.walmart_aisle,
        sortOrder: item.sort_order,
        completed: item.is_completed,
        items: [item],
      })
    }
    return groups
  }, []).sort((first, second) => Number(first.completed) - Number(second.completed)
    || first.sortOrder - second.sortOrder
    || first.aisle.localeCompare(second.aisle))

  return (
    <section className="page-card grocery-page">
      {message ? <Toast message={message} type="error" onDismiss={() => setMessage('')} /> : null}
      <div className="page-header grocery-header">
        <div>
          <div className="eyebrow">Household</div>
          <h2>Grocery list</h2>
          <p className="grocery-count">{remainingCount} {remainingCount === 1 ? 'item' : 'items'} to get</p>
        </div>
        <button
          type="button"
          className="grocery-clear-button"
          onClick={handleClearCompleted}
          disabled={completedCount === 0 || isSaving}
        >
          Clear completed{completedCount > 0 ? ` (${completedCount})` : ''}
        </button>
      </div>

      <form className="grocery-add-form" onSubmit={handleAddItem}>
        <label className="sr-only" htmlFor="grocery-item-name">Add an item</label>
        <input
          id="grocery-item-name"
          type="text"
          value={newItem}
          onChange={(event) => setNewItem(event.target.value)}
          placeholder="Add an item, like milk"
          maxLength={120}
          disabled={!householdId || isLoading || isSaving}
        />
        <button type="submit" className="primary-button" disabled={!newItem.trim() || !householdId || isLoading || isSaving}>
          {isSaving ? 'Saving…' : 'Add item'}
        </button>
      </form>

      {isLoading ? (
        <p className="grocery-empty-state">Loading your household list…</p>
      ) : !householdId ? (
        <p className="grocery-empty-state">Join or create a household to use its grocery list.</p>
      ) : items.length === 0 ? (
        <p className="grocery-empty-state">Your list is empty. Add the first item above.</p>
      ) : (
        groupedItems.map((group) => (
          <section className="grocery-aisle-group" key={`${group.completed}-${group.aisle}`}>
            <h3 className="grocery-aisle-heading">
              {group.completed ? `Completed · ${group.aisle}` : group.aisle}
            </h3>
            <ul className="grocery-items">
              {group.items.map((item) => (
                <li key={item.id} className={item.is_completed ? 'grocery-item completed' : 'grocery-item'}>
                  <label>
                    <input
                      type="checkbox"
                      checked={item.is_completed}
                      onChange={() => void handleToggleItem(item)}
                      aria-label={`${item.is_completed ? 'Mark' : 'Complete'} ${item.name}`}
                    />
                    <span>{item.name}</span>
                  </label>
                  <select
                    className="grocery-aisle-select"
                    aria-label={`Aisle for ${item.name}`}
                    value={item.walmart_aisle}
                    onChange={(event) => void handleAisleChange(item, event.target.value)}
                    disabled={isSaving}
                  >
                    {GROCERY_AISLES.map((aisle) => (
                      <option key={aisle.name} value={aisle.name}>{aisle.name}</option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </section>
  )
}