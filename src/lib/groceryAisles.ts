export const GROCERY_AISLES = [
  { name: 'Produce', sortOrder: 10 },
  { name: 'Bakery & Bread', sortOrder: 20 },
  { name: 'Meat & Poultry', sortOrder: 30 },
  { name: 'Dairy & Cheese', sortOrder: 40 },
  { name: 'Frozen Foods', sortOrder: 50 },
  { name: 'Pasta & Grains', sortOrder: 60 },
  { name: 'Canned Goods', sortOrder: 70 },
  { name: 'Soup & Broth', sortOrder: 80 },
  { name: 'Baking', sortOrder: 90 },
  { name: 'Spices & Seasonings', sortOrder: 100 },
  { name: 'Condiments & Sauces', sortOrder: 110 },
  { name: 'Beverages', sortOrder: 120 },
  { name: 'Snacks', sortOrder: 130 },
  { name: 'Uncategorized', sortOrder: 999 },
] as const

export type GroceryAisle = typeof GROCERY_AISLES[number]['name']

export const groceryAisleSortOrder = (name: string): number =>
  GROCERY_AISLES.find((aisle) => aisle.name === name)?.sortOrder ?? 999
