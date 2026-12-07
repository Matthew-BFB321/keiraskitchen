import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useRecipe } from '../lib/recipeStore.js'
import { useCookProgress } from '../lib/cookProgress.js'
import HeartButton from '../components/HeartButton.jsx'
import { RecipeIntro, RecipeContent } from '../components/RecipeView.jsx'
import PhotoControls from '../components/PhotoControls.jsx'
import { savePhoto } from '../lib/photos.js'
import { getChosenServings, rememberServings } from '../lib/servingsMemory.js'
import { videoLink } from '../lib/sourceLink.js'
import { getLastTab } from '../lib/lastTab.js'
import './Recipe.css'

export default function Recipe() {
  const { id } = useParams()
  // key starts the servings scaler afresh for each recipe (from what she last chose)
  return <RecipeScreen key={id} id={id} />
}

function RecipeScreen({ id }) {
  const recipe = useRecipe(id)
  // The servings she last chose for this recipe on this phone, else the recipe's own
  const [servings, setServings] = useState(() => getChosenServings(id) ?? recipe?.servings ?? 1)
  const cooking = useCookProgress(id)
  const [uploading, setUploading] = useState(false)

  if (!recipe) {
    return (
      <main className="recipe recipe--missing">
        <h1 className="recipe__title">Recipe not found</h1>
        <p className="recipe__muted">It may have been deleted, or the link is wrong.</p>
        <Link to={getLastTab()} className="btn btn--secondary recipe__button">
          Back to recipes
        </Link>
      </main>
    )
  }

  // Only a real http(s) link from the source gets a button; the URL itself is never shown.
  const videoUrl = videoLink(recipe.source)

  // Remembered on this phone only; choosing the recipe's own number (Reset) forgets it
  function chooseServings(n) {
    setServings(n)
    rememberServings(recipe.id, n, recipe.servings)
  }

  async function handlePick(file) {
    setUploading(true)
    await savePhoto(recipe.id, file)
    setUploading(false)
  }

  return (
    <main className="recipe">
      <nav className="recipe__topbar">
        <Link to={getLastTab()} className="icon-btn" aria-label="Back">
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
        <span className="recipe__spacer" />
        <HeartButton recipe={recipe} />
        <Link to={`/builder/${recipe.id}`} className="btn btn--secondary recipe__text-button">
          Edit
        </Link>
      </nav>

      {cooking.timers.length > 0 && (
        <Link to={`/recipe/${recipe.id}/cook?servings=${cooking.servings ?? servings}`} className="btn btn--primary recipe__cooking-pill">
          {cooking.timers.length} {cooking.timers.length === 1 ? 'timer' : 'timers'} running · Back to cooking
        </Link>
      )}

      {/* A finished recipe shows its photo only; changing or removing it is in Edit. */}
      <RecipeIntro
        recipe={recipe}
        kicker="from Keira's Kitchen"
        photoControls={
          recipe.photoUrl ? null : <PhotoControls hasPhoto={false} busy={uploading} onPick={handlePick} />
        }
      />

      {videoUrl && (
        <a className="btn btn--secondary recipe__video" href={videoUrl} target="_blank" rel="noopener noreferrer">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
          </svg>
          Watch the video
        </a>
      )}

      <div className="recipe__servings-block">
        <section className="card recipe__servings">
          <h2 className="recipe__servings-label">Servings</h2>
          <div className="recipe__stepper">
            <button
              type="button"
              className="icon-btn recipe__stepper-button"
              aria-label="Fewer servings"
              disabled={servings <= 1}
              onClick={() => chooseServings(Math.max(1, servings - 1))}
            >
              −
            </button>
            <output className="recipe__servings-count" aria-live="polite">{servings}</output>
            <button
              type="button"
              className="icon-btn recipe__stepper-button"
              aria-label="More servings"
              onClick={() => chooseServings(servings + 1)}
            >
              +
            </button>
          </div>
        </section>
        {servings !== recipe.servings && (
          <p className="recipe__original">
            Original recipe: {recipe.servings} ·{' '}
            <button type="button" className="recipe__reset" onClick={() => chooseServings(recipe.servings)}>
              Reset
            </button>
          </p>
        )}
      </div>

      <RecipeContent recipe={recipe} servings={servings} />

      <div className="recipe__cook-bar">
        <Link to={`/recipe/${recipe.id}/cook?servings=${servings}`} className="btn btn--primary recipe__button">
          Start cooking
        </Link>
      </div>
    </main>
  )
}
