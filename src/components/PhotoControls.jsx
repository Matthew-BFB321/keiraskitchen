import { useRef } from 'react'
import { canWrite, OFFLINE } from '../lib/recipeStore.js'
import { showToast } from '../lib/toast.js'
import './PhotoControls.css'

/*
 * Add / Change / Remove photo. Opens the phone's normal photo picker
 * (library, camera or files; no forced camera). Offline, it explains
 * instead of opening the picker.
 *   layout="overlay": "Add a photo" centred in the empty photo area (Recipe
 *                     screen; only shown when there's no photo)
 *   layout="inline":  Add / Change / Remove in a row under the photo (builder)
 */
export default function PhotoControls({ hasPhoto, busy = false, onPick, onRemove, layout = 'overlay' }) {
  const inputRef = useRef(null)

  function openPicker() {
    if (!canWrite()) {
      showToast(OFFLINE)
      return
    }
    inputRef.current?.click()
  }

  function handleChange(event) {
    const file = event.target.files?.[0]
    event.target.value = '' // picking the same photo again still fires
    if (file) onPick(file)
  }

  return (
    <div className={`photo-controls photo-controls--${layout}${hasPhoto ? '' : ' photo-controls--empty'}`}>
      <input ref={inputRef} type="file" accept="image/*" hidden onChange={handleChange} />
      {busy ? (
        <span className="photo-controls__status" role="status">
          Uploading…
        </span>
      ) : hasPhoto ? (
        <>
          <button type="button" className="btn btn--secondary photo-controls__button" onClick={openPicker}>
            Change photo
          </button>
          <button type="button" className="btn btn--secondary photo-controls__button" onClick={onRemove}>
            Remove photo
          </button>
        </>
      ) : (
        <button type="button" className="btn btn--secondary photo-controls__button" onClick={openPicker}>
          {layout === 'overlay' ? 'Add a photo' : 'Add photo'}
        </button>
      )}
    </div>
  )
}
