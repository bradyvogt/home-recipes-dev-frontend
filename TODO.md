# To-do list

## Features and fixes

- [ ] Let users copy a recipe from another household into their own recipe book as an editable copy, without changing the original.
- [ ] Add a delete-recipe function.
- [ ] Improve the recipe edit page: replace the single large text box with a polished form that includes a structured ingredient list.
- [ ] Fix the homepage image; identify what image is currently shown and what it should be.
- [ ] Fix multi-image uploads: support up to three images and ensure every selected image is saved (currently, the second image is missing when two are uploaded).
- [ ] Verify that each recipe's original source URL is saved and displayed correctly so users can tell where it came from.
- [x] Replace the default Vite browser-tab icon with a custom Hangry Husband favicon.

## Future enhancements

- [ ] Track recipe history. Keep the original submitted recipe, the current version, and possibly the previous one or two versions. Explore a separate table with a historical recipe ID and the full recipe JSON.
- [ ] Improve adding a recipe from scratch with a polished ingredient list and instruction list instead of text boxes.
- [ ] Add estimated costs for ingredients and recipes. First add quantity to the ingredient index, then use the ingredient index to identify ingredients and estimate costs; explore whether one table can store the cost data.
- [ ] Add a manual recipe-entry page so users can add recipes themselves when other ways of adding recipes are unavailable.

## Optional — things to think about

- [ ] Consider storing each uploaded source image in Supabase Storage so users can view the original upload later; investigate storage cost and how it could support recipe version history.
- [ ] Revisit recipe share previews so shared links show the recipe name. The previous attempt was rolled back because it did not work as hoped; investigate a Cloudflare Worker or another server-side process to generate preview HTML from Supabase data and redirect to the app.
- [ ] Consider rate and storage limits as the user base grows, including a way to grant unlimited usage to selected users. Current Gemini API usage is shared across users, with roughly 5–10 free calls per minute.
- [ ] Consider marking common pantry ingredients (such as spices, salt, and pepper) as optional when indexing recipes, so they can be handled separately from required ingredients when copying ingredients to the shopping list.
