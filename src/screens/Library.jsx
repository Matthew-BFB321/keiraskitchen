import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useRecipes } from '../lib/recipeStore.js'
import { signOut } from '../lib/auth.js'
import Dialog from '../components/Dialog.jsx'
import { findTag } from '../config/tags.js'
import { filterRecipes, recipeCountText, sortByTitle, usedTags } from '../lib/libraryFilters.js'
import { getTabState, saveTabState } from '../lib/tabSessions.js'
import { useTabScroll } from '../lib/useTabScroll.js'
import { rememberTab } from '../lib/lastTab.js'
import RecipeCard from '../components/RecipeCard.jsx'
import AddRecipeButton from '../components/AddRecipeButton.jsx'
import AddRecipeOptions from '../components/AddRecipeOptions.jsx'
import TagChips from '../components/TagChips.jsx'
import BackupControls from '../components/BackupControls.jsx'
import Hero from '../components/Hero.jsx'
import './Library.css'

export default function Library() {
  const recipes = useRecipes()
  // Search and tag are kept for the session, so coming back looks the same
  const [query, setQueryState] = useState(() => getTabState('recipes').query)
  const [tag, setTagState] = useState(() => getTabState('recipes').tag)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const navigate = useNavigate()

  useEffect(() => rememberTab('/recipes'), [])
  useTabScroll('recipes')

  const tags = useMemo(() => usedTags(recipes), [recipes])
  // A saved tag that's no longer used by any recipe means All
  const activeTag = tags.some((t) => t.id === tag) ? tag : null
  const results = useMemo(
    () => sortByTitle(filterRecipes(recipes, { query, tag: activeTag })),
    [recipes, query, activeTag],
  )
  const favourites = results.filter((r) => r.isFavourite)
  const others = results.filter((r) => !r.isFavourite)
  const filtering = query.trim() !== '' || activeTag !== null

  function setQuery(next) {
    setQueryState(next)
    saveTabState('recipes', { query: next })
  }

  function setTag(next) {
    setTagState(next)
    saveTabState('recipes', { tag: next })
  }

  function clearSearch() {
    setQuery('')
    setTag(null)
  }

  async function handleLogout() {
    setLogoutOpen(false)
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <main className="library">
      <header className="library__header">
        <h1 className="library__title">Recipes</h1>
        <AddRecipeButton />
      </header>

      {recipes.length === 0 ? (
        <section className="library__empty">
          <Hero />
          <p className="library__empty-text">No recipes yet. Add your first one.</p>
          <AddRecipeOptions />
        </section>
      ) : (
        <>
          <label className="input library__search">
            <svg className="library__search-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2.2" />
              <path d="M20 20l-3.5-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
            <input
              type="search"
              className="library__search-input"
              placeholder="Search recipes or ingredients"
              aria-label="Search recipes or ingredients"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>

          <TagChips tags={tags} selected={activeTag} onSelect={setTag} />

          <p className="library__count" aria-live="polite">
            {recipeCountText(recipes.length, results.length, filtering)}
          </p>

          {results.length === 0 ? (
            <section className="library__empty">
              <Hero />
              <p className="library__empty-text">
                No recipes match
                {query.trim() && <> “{query.trim()}”</>}
                {activeTag && <> in {findTag(activeTag)?.label}</>}.
              </p>
              <button type="button" className="btn btn--secondary library__clear" onClick={clearSearch}>
                Clear search
              </button>
            </section>
          ) : (
            <>
              {favourites.length > 0 && <RecipeSection title="Favourites" recipes={favourites} />}
              {others.length > 0 && <RecipeSection title="All recipes" recipes={others} />}
            </>
          )}
        </>
      )}

      <footer className="library__footer">
        <BackupControls />
        <button type="button" className="library__logout" onClick={() => setLogoutOpen(true)}>
          Log out
        </button>
        <p className="hand library__credit">made for Keira, by Matt</p>
      </footer>
      <Dialog
        open={logoutOpen}
        title="Log out?"
        message="You'll need your email and password to log back in."
        cancelLabel="Cancel"
        confirmLabel="Log out"
        onCancel={() => setLogoutOpen(false)}
        onConfirm={handleLogout}
      />
    </main>
  )
}

function RecipeSection({ title, recipes }) {
  return (
    <section className="library__section">
      <h2 className="hand library__section-title">{title}</h2>
      <ul className="library__list">
        {recipes.map((r) => (
          <li key={r.id}>
            <RecipeCard recipe={r} />
          </li>
        ))}
      </ul>
    </section>
  )
}
