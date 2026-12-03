import { useState } from 'react'
import Sheet from './Sheet.jsx'
import AddRecipeOptions from './AddRecipeOptions.jsx'
import './AddRecipeButton.css'

// The round + button and its "Add a recipe" sheet, on both browse tabs.
export default function AddRecipeButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="icon-btn icon-btn--primary add-button" aria-label="Add recipe" onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </button>
      <Sheet open={open} title="Add a recipe" onClose={() => setOpen(false)}>
        <AddRecipeOptions />
      </Sheet>
    </>
  )
}
