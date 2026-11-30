import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { Toast } from '../components/Toast'
import { GROCERY_AISLES, groceryAisleSortOrder } from '../lib/groceryAisles'

type GroceryItem = {
  id: string
  name: string
  core_name: string | null
  source_recipe_name: string | null
  walmart_aisle: string
  sort_order: number
  is_completed: boolean
  created_at: string
}

type GroceryGrouping = 'aisle' | 'recipe'
type PageMessage = { text: string; type: 'success' | 'error' }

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
  const [message, setMessage] = useState<PageMessage | null>(null)
  const [grouping, setGrouping] = useState<GroceryGrouping>('aisle')
  const [isActionsMenuOpen, setIsActionsMenuOpen] = useState(false)
  const [showAisleSelectors, setShowAisleSelectors] = useState(false)
  const actionsMenuRef = useRef<HTMLDivElement>(null)
  const actionsMenuButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!isActionsMenuOpen) return

    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !actionsMenuRef.current?.contains(event.target)) {
        setIsActionsMenuOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsActionsMenuOpen(false)
        actionsMenuButtonRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isActionsMenuOpen])

  useEffect(() => {
    const loadItems = async () => {
      setIsLoading(true)
      setMessage(null)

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
          .select('id, name, core_name, source_recipe_name, walmart_aisle, sort_order, is_completed, created_at')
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
        setMessage({ text: error instanceof Error ? error.message : 'Unable to load the grocery list.', type: 'error' })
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
    setMessage(null)

    try {
      const { data, error } = await supabase
        .from('grocery_items')
        .insert({ household_id: householdId, name })
        .select('id, name, core_name, source_recipe_name, walmart_aisle, sort_order, is_completed, created_at')
        .single()

      if (error) throw error
      setItems((current) => [...current, {
        ...data,
        walmart_aisle: data.walmart_aisle ?? 'Uncategorized',
        sort_order: data.sort_order ?? 999,
      }].sort(compareItems))
      setNewItem('')
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : 'Unable to add this item.', type: 'error' })
    } finally {
      setIsSaving(false)
    }
  }

  const handleToggleItem = async (item: GroceryItem) => {
    setMessage(null)
    const { error } = await supabase
      .from('grocery_items')
      .update({ is_completed: !item.is_completed })
      .eq('id', item.id)

    if (error) {
      setMessage({ text: error.message, type: 'error' })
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
    setMessage(null)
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
      setMessage({ text: error instanceof Error ? error.message : 'Unable to update this aisle.', type: 'error' })
    } finally {
      setIsSaving(false)
    }
  }

  const handleClearCompleted = async () => {
    if (!householdId) return

    setIsSaving(true)
    setMessage(null)

    try {
      const { error } = await supabase
        .from('grocery_items')
        .delete()
        .eq('household_id', householdId)
        .eq('is_completed', true)

      if (error) throw error
      setItems((current) => current.filter((item) => !item.is_completed))
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : 'Unable to clear completed items.', type: 'error' })
    } finally {
      setIsSaving(false)
    }
  }

  const handleClearWholeList = async () => {
    if (!householdId || items.length === 0 || !window.confirm('Clear every item from your grocery list?')) return

    setIsSaving(true)
    setMessage(null)

    try {
      const { error } = await supabase
        .from('grocery_items')
        .delete()
        .eq('household_id', householdId)

      if (error) throw error
      setItems([])
      setMessage({ text: 'Grocery list cleared.', type: 'success' })
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : 'Unable to clear the grocery list.', type: 'error' })
    } finally {
      setIsSaving(false)
    }
  }

  const handleCompleteCategory = async (categoryItems: GroceryItem[]) => {
    const itemIds = categoryItems.filter((item) => !item.is_completed).map((item) => item.id)
    if (!householdId || itemIds.length === 0) return

    setIsSaving(true)
    setMessage(null)

    try {
      const { error } = await supabase
        .from('grocery_items')
        .update({ is_completed: true })
        .eq('household_id', householdId)
        .in('id', itemIds)

      if (error) throw error
      setItems((current) => current
        .map((item) => itemIds.includes(item.id) ? { ...item, is_completed: true } : item)
        .sort(compareItems))
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : 'Unable to complete this category.', type: 'error' })
    } finally {
      setIsSaving(false)
    }
  }

  const handleCopyAll = async () => {
    try {
      await navigator.clipboard.writeText(items.map((item) => item.name).join('\n'))
      setMessage({ text: 'Ingredients copied to clipboard.', type: 'success' })
    } catch (error) {
      setMessage({
        text: error instanceof Error ? `Unable to copy ingredients: ${error.message}` : 'Unable to copy ingredients.',
        type: 'error',
      })
    }
  }

  const completedCount = items.filter((item) => item.is_completed).length
  const remainingCount = items.length - completedCount
  const groupedItems = Array.from(items.reduce((groups, item) => {
    const label = grouping === 'aisle'
      ? item.walmart_aisle
      : item.source_recipe_name || 'Other items'
    const key = `${item.is_completed}-${label}`
    const group = groups.get(key)
    if (group) {
      group.items.push(item)
    } else {
      groups.set(key, {
        label,
        sortOrder: item.sort_order,
        completed: item.is_completed,
        items: [item],
      })
    }
    return groups
  }, new Map<string, { label: string; sortOrder: number; completed: boolean; items: GroceryItem[] }>())
    .values()).sort((first, second) => Number(first.completed) - Number(second.completed)
      || (grouping === 'aisle'
        ? first.sortOrder - second.sortOrder || first.label.localeCompare(second.label)
        : first.label.localeCompare(second.label)))

  return (
    <section className="page-card grocery-page">
      {message ? <Toast message={message.text} type={message.type} onDismiss={() => setMessage(null)} /> : null}
      <div className="page-header grocery-header">
        <div>
          <div className="eyebrow">Household</div>
          <h2>Grocery list</h2>
          <p className="grocery-count">{remainingCount} {remainingCount === 1 ? 'item' : 'items'} to get</p>
        </div>
        <div className="grocery-header-actions">
          <button
            type="button"
            className="grocery-clear-button"
            onClick={() => void handleClearCompleted()}
            disabled={completedCount === 0 || isSaving}
          >
            Clear completed{completedCount > 0 ? ` (${completedCount})` : ''}
          </button>
          <div className="grocery-more-menu" ref={actionsMenuRef}>
            <button
              type="button"
              className="grocery-more-menu-button"
              ref={actionsMenuButtonRef}
              aria-label="More grocery list actions"
              aria-expanded={isActionsMenuOpen}
              aria-controls="grocery-actions-menu"
              onClick={() => setIsActionsMenuOpen((isOpen) => !isOpen)}
            >
              <span aria-hidden="true">⋯</span>
            </button>
            {isActionsMenuOpen ? (
              <div id="grocery-actions-menu" className="grocery-actions-menu">
                <button
                  type="button"
                  onClick={() => {
                    setIsActionsMenuOpen(false)
                    void handleCopyAll()
                  }}
                  disabled={items.length === 0}
                >
                  Copy all ingredients
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsActionsMenuOpen(false)
                    void handleClearWholeList()
                  }}
                  disabled={items.length === 0 || isSaving}
                >
                  Clear whole list
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAisleSelectors((show) => !show)
                    setIsActionsMenuOpen(false)
                  }}
                >
                  {showAisleSelectors ? 'Hide' : 'Show'} category selection dropdowns
                </button>
              </div>
            ) : null}
          </div>
        </div>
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

      {items.length > 0 ? (
        <div className="grocery-toolbar">
          <div className="grocery-view-switch" role="group" aria-label="Categorize grocery list by">
            <button
              type="button"
              aria-pressed={grouping === 'aisle'}
              onClick={() => setGrouping('aisle')}
            >
              Shopping aisle
            </button>
            <button
              type="button"
              aria-pressed={grouping === 'recipe'}
              onClick={() => setGrouping('recipe')}
            >
              Recipe
            </button>
          </div>
        </div>
      ) : null}

      {isLoading ? (
        <p className="grocery-empty-state">Loading your household list…</p>
      ) : !householdId ? (
        <p className="grocery-empty-state">Join or create a household to use its grocery list.</p>
      ) : items.length === 0 ? (
        <p className="grocery-empty-state">Your list is empty. Add the first item above.</p>
      ) : (
        groupedItems.map((group) => (
          <section className="grocery-aisle-group" key={`${group.completed}-${group.label}`}>
            <h3 className="grocery-aisle-heading">
              <span>{group.completed ? `Completed · ${group.label}` : group.label}</span>
              {!group.completed ? (
                <button
                  type="button"
                  className="grocery-category-complete-button"
                  onClick={() => void handleCompleteCategory(group.items)}
                  disabled={isSaving}
                  aria-label={`Complete all items in ${group.label}`}
                >
                  Complete all
                </button>
              ) : null}
            </h3>
            <ul className="grocery-items">
              {group.items.map((item) => (
                <li key={item.id} className={item.is_completed ? 'grocery-item completed' : 'grocery-item'}>
                  <label>
                    <input
                      type="checkbox"
                      checked={item.is_completed}
                      onChange={() => void handleToggleItem(item)}
                      disabled={isSaving}
                      aria-label={`${item.is_completed ? 'Mark' : 'Complete'} ${item.name}`}
                    />
                    <span>{item.name}</span>
                  </label>
                  {showAisleSelectors ? (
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
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </section>
  )
}