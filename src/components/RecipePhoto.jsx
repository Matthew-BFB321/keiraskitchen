import { useState } from 'react'
import { usePhotoUrl } from '../lib/photoStorage.js'
import './RecipePhoto.css'

/*
 * A recipe photo on top of the grey placeholder. The image only appears once
 * it has fully loaded; if there's no photo, no link (offline) or it fails to
 * load, the placeholder simply stays: never a broken-image icon.
 * previewUrl (a local file being picked) wins over the saved photoUrl.
 * className gives the size and placeholder colour (e.g. recipe__photo).
 * lazy: the browser only downloads the image as it nears the screen (grids).
 */
export default function RecipePhoto({ photoUrl, previewUrl = null, className = '', lazy = false }) {
  const signedUrl = usePhotoUrl(previewUrl ? null : photoUrl)
  const src = previewUrl ?? signedUrl
  const [loadedSrc, setLoadedSrc] = useState(null)
  const [failedSrc, setFailedSrc] = useState(null)

  return (
    <div className={`recipe-photo ${className}`} aria-hidden="true">
      {src && src !== failedSrc && (
        <img
          className={'recipe-photo__img' + (loadedSrc === src ? ' recipe-photo__img--loaded' : '')}
          /* loading before src, so the browser knows it's lazy before it starts */
          loading={lazy ? 'lazy' : undefined}
          src={src}
          alt=""
          decoding="async"
          onLoad={() => setLoadedSrc(src)}
          onError={() => setFailedSrc(src)}
        />
      )}
    </div>
  )
}
