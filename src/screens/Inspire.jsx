import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useRecipes } from '../lib/recipeStore.js'
import { usedTags } from '../lib/libraryFilters.js'
import { getTabState, saveTabState, inspireOrder, reshuffle } from '../lib/tabSessions.js'
import { useTabScroll } from '../lib/useTabScroll.js'
import { rememberTab } from '../lib/lastTab.js'
import AddRecipeButton from '../components/AddRecipeButton.jsx'
import AddRecipeOptions from '../components/AddRecipeOptions.jsx'
import TagChips from '../components/TagChips.jsx'
import RecipePhoto from '../components/RecipePhoto.jsx'
import Hero from '../components/Hero.jsx'
import wordmarkUrl from '../assets/wordmark.svg'
import './Inspire.css'

/*
 * Home: a wall of recipe photos in a shuffled order that's kept for the whole
 * app session, so coming back from a recipe looks exactly the same.
 */
export default function Inspire() {
  const recipes = useRecipes()
  const [tag, setTag] = useState(() => getTabState('inspire').tag)
  // Bumped by Shuffle so the order below is read again
  const [shuffles, setShuffles] = useState(0)

  useEffect(() => rememberTab('/'), [])
  useTabScroll('inspire')

  const tags = useMemo(() => usedTags(recipes), [recipes])
  // A tag that's no longer used by any recipe (e.g. after a delete) means All
  const activeTag = tags.some((t) => t.id === tag) ? tag : null
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ordered = useMemo(() => inspireOrder(recipes), [recipes, shuffles])
  const shown = activeTag ? ordered.filter((r) => r.tags.includes(activeTag)) : ordered

  function chooseTag(next) {
    setTag(next)
    saveTabState('inspire', { tag: next })
  }

  function handleShuffle() {
    reshuffle(recipes)
    setShuffles((n) => n + 1)
    window.scrollTo(0, 0)
  }

  return (
    <main className="inspire">
      <header className="inspire__header">
        <h1 className="inspire__title">
          <img className="inspire__wordmark" src={wordmarkUrl} alt="Keira's Kitchen" />
        </h1>
        {recipes.length > 1 && (
          <button type="button" className="icon-btn inspire__shuffle" aria-label="Shuffle" onClick={handleShuffle}>
            <ShuffleIcon />
          </button>
        )}
        <AddRecipeButton />
      </header>

      {recipes.length === 0 ? (
        <section className="inspire__empty">
          <Hero />
          <p className="inspire__empty-text">No recipes yet. Add your first one.</p>
          <AddRecipeOptions />
        </section>
      ) : (
        <>
          <p className="hand inspire__prompt">What do you feel like tonight?</p>
          <div className="inspire__chips">
            <TagChips tags={tags} selected={activeTag} onSelect={chooseTag} />
          </div>
          <ul className="inspire__grid">
            {shown.map((r) => (
              <li key={r.id}>
                <Tile recipe={r} />
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  )
}

// A square photo with no text, or a muted square with the title when there's no photo.
function Tile({ recipe }) {
  if (recipe.photoUrl) {
    return (
      <Link to={`/recipe/${recipe.id}`} className="inspire__tile" aria-label={recipe.title}>
        <RecipePhoto className="inspire__photo" photoUrl={recipe.photoUrl} lazy />
      </Link>
    )
  }
  return (
    <Link to={`/recipe/${recipe.id}`} className="inspire__tile inspire__tile--text">
      <span className="inspire__tile-title">{recipe.title}</span>
    </Link>
  )
}

// Two crossing arrows
function ShuffleIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
    </svg>
  )
}
