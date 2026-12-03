import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useRecipe } from '../lib/recipeStore.js'
import { useCookProgress } from '../lib/cookProgress.js'
import HeartButton from '../components/HeartButton.jsx'
import { RecipeIntro, RecipeContent } from '../components/RecipeView.jsx'
import PhotoControls from '../components/PhotoControls.jsx'
import Dialog from '../components/Dialog.jsx'
import { savePhoto, removePhoto } from '../lib/photos.js'
import { videoLink } from '../lib/sourceLink.js'
import { getLastTab } from '../lib/lastTab.js'
import './Recipe.css'

export default function Recipe() {
  const { id } = useParams()
  // key resets the servings scaler when moving between recipes
  return <RecipeScreen key={id} id={id} />
}

function RecipeScreen({ id }) {
  const recipe = useRecipe(id)
  const [servings, setServings] = useState(recipe?.servings ?? 1)
  const cooking = useCookProgress(id)
  const [uploading, setUploading] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)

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

  async function handlePick(file) {
    setUploading(true)
    await savePhoto(recipe.id, file)
    setUploading(false)
  }

  function handleRemove() {
    setConfirmRemove(false)
    removePhoto(recipe.id)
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

      <RecipeIntro
        recipe={recipe}
        photoControls={
          <PhotoControls
            hasPhoto={Boolean(recipe.photoUrl)}
            busy={uploading}
            onPick={handlePick}
            onRemove={() => setConfirmRemove(true)}
          />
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
              onClick={() => setServings((s) => Math.max(1, s - 1))}
            >
              −
            </button>
            <output className="recipe__servings-count" aria-live="polite">{servings}</output>
            <button
              type="button"
              className="icon-btn recipe__stepper-button"
              aria-label="More servings"
              onClick={() => setServings((s) => s + 1)}
            >
              +
            </button>
          </div>
        </section>
        {servings !== recipe.servings && (
          <p className="recipe__original">
            Original recipe: {recipe.servings} ·{' '}
            <button type="button" className="recipe__reset" onClick={() => setServings(recipe.servings)}>
              Reset
            </button>
          </p>
        )}
      </div>

      <RecipeContent recipe={recipe} servings={servings} />

      <Dialog
        open={confirmRemove}
        title="Remove photo?"
        message={`The photo of ${recipe.title} will be deleted. This can't be undone.`}
        cancelLabel="Cancel"
        confirmLabel="Remove photo"
        destructive
        onCancel={() => setConfirmRemove(false)}
        onConfirm={handleRemove}
      />

      <div className="recipe__cook-bar">
        <Link to={`/recipe/${recipe.id}/cook?servings=${servings}`} className="btn btn--primary recipe__button">
          Start cooking
        </Link>
      </div>
    </main>
  )
}
