import { useRef, useState } from 'react'
import Sheet from './Sheet.jsx'
import { prepareBackup, saveBackupFile } from '../lib/backupExport.js'
import { restoreMissing } from '../lib/backupRestore.js'
import { readBackup, planRestore, summaryText, formatSize, plural } from '../lib/backup.js'
import { getAllRecipes } from '../lib/recipeStore.js'
import { showToast } from '../lib/toast.js'
import './BackupControls.css'

/*
 * "Download backup" and "Restore from backup" on the Recipes tab. One sheet
 * walks through each:
 *   export:  preparing (progress) → ready (Save backup file) | error
 *   restore: summary (Add missing recipes) → adding (progress) → done | error
 * Restore only ever adds recipes; nothing here deletes or overwrites.
 */
export default function BackupControls() {
  const [step, setStep] = useState(null) // null = sheet closed
  const fileInput = useRef(null)
  const run = useRef(0) // ignores a backup still preparing after Cancel

  const close = () => {
    run.current++
    setStep(null)
  }

  async function startExport() {
    const thisRun = ++run.current
    setStep({ kind: 'preparing', done: 0, total: 0 })
    const result = await prepareBackup({
      onProgress: (done, total) => run.current === thisRun && setStep({ kind: 'preparing', done, total }),
    })
    if (run.current !== thisRun) return
    setStep(result.error ? { kind: 'error', title: 'Download backup', message: result.error } : { kind: 'ready', ...result })
  }

  async function handleSave() {
    const outcome = await saveBackupFile(step.json, step.fileName)
    if (outcome === 'cancelled') return
    close()
    showToast(outcome === 'shared' ? 'Backup saved' : 'Backup downloaded')
  }

  async function handlePick(event) {
    const file = event.target.files?.[0]
    event.target.value = '' // picking the same file again still works
    if (!file) return
    let text
    try {
      text = await file.text()
    } catch {
      text = ''
    }
    const backup = readBackup(text)
    if (backup.error) {
      setStep({ kind: 'error', title: 'Restore from backup', message: backup.error, retryPick: true })
      return
    }
    const { toAdd } = planRestore(
      backup.recipes,
      getAllRecipes().map((r) => r.id),
    )
    setStep({ kind: 'summary', backup, missing: toAdd.length })
  }

  async function handleRestore() {
    const { backup } = step
    setStep({ kind: 'adding', n: 0, total: 0 })
    const result = await restoreMissing(backup, { onProgress: (n, total) => setStep({ kind: 'adding', n, total }) })
    setStep(result.error ? { kind: 'error', title: 'Restore from backup', message: result.error } : { kind: 'done', ...result })
  }

  const busy = step?.kind === 'adding'
  const title = step && ['preparing', 'ready'].includes(step.kind) ? 'Download backup' : step?.title ?? 'Restore from backup'

  return (
    <>
      <div className="backup">
        <button type="button" className="backup__link" onClick={startExport}>
          Download backup
        </button>
        <button type="button" className="backup__link" onClick={() => fileInput.current?.click()}>
          Restore from backup
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          className="backup__file"
          tabIndex={-1}
          aria-hidden="true"
          onChange={handlePick}
        />
      </div>

      <Sheet
        open={step !== null}
        title={title}
        onClose={busy ? () => {} : close}
        closeLabel={busy ? null : ['ready', 'summary', 'preparing'].includes(step?.kind) ? 'Cancel' : 'Close'}
      >
        {step && <SheetBody step={step} onSave={handleSave} onRestore={handleRestore} onPickAgain={handlePick} />}
      </Sheet>
    </>
  )
}

function SheetBody({ step, onSave, onRestore, onPickAgain }) {
  switch (step.kind) {
    case 'preparing':
      return (
        <Progress
          text={step.total === 0 ? 'Getting your recipes…' : `Getting photos ${step.done} of ${step.total}…`}
          fraction={step.total ? step.done / step.total : 0}
        />
      )
    case 'ready':
      return (
        <>
          <p className="backup__text">
            {plural(step.recipeCount, 'recipe')}, {plural(step.photoCount, 'photo')} · {formatSize(step.json.length)}
          </p>
          {step.photoFailures > 0 && (
            <p className="backup__warning">
              {plural(step.photoFailures, 'photo')} couldn't be downloaded and {step.photoFailures === 1 ? "isn't" : "aren't"} in
              this backup. Save anyway, or cancel and try again with a better connection.
            </p>
          )}
          <p className="backup__muted">On iPhone, choose “Save to Files” and keep it somewhere you'll find it.</p>
          <button type="button" className="btn btn--primary backup__button" onClick={onSave}>
            Save backup file
          </button>
        </>
      )
    case 'summary': {
      const { backup, missing } = step
      return (
        <>
          <p className="backup__text">{summaryText(backup.recipes.length, Object.keys(backup.photos).length, missing)}</p>
          {backup.skipped > 0 && (
            <p className="backup__warning">
              {plural(backup.skipped, 'damaged recipe')} in the file will be skipped.
            </p>
          )}
          {missing === 0 ? (
            <p className="backup__muted">Everything in this backup is already in the app.</p>
          ) : (
            <>
              <p className="backup__muted">Recipes already in the app are left exactly as they are.</p>
              <button type="button" className="btn btn--primary backup__button" onClick={onRestore}>
                Add missing recipes
              </button>
            </>
          )}
        </>
      )
    }
    case 'adding':
      return <Progress text={step.total ? `Adding ${step.n} of ${step.total}…` : 'Adding…'} fraction={step.total ? step.n / step.total : 0} />
    case 'done':
      return (
        <>
          <p className="backup__text">
            {step.added === 0 ? 'No recipes were added.' : `Added ${plural(step.added, 'recipe')} and ${plural(step.photos, 'photo')}.`}
          </p>
          {step.photoFailures > 0 && (
            <p className="backup__warning">
              {plural(step.photoFailures, 'photo')} couldn't be uploaded; {step.photoFailures === 1 ? 'its recipe was' : 'their recipes were'} added
              without one. You can add a photo on the recipe.
            </p>
          )}
          {step.notSaved > 0 && (
            <p className="backup__warning">
              {plural(step.notSaved, 'recipe')} couldn't be saved. Check your connection and restore again: only the
              missing ones are added.
            </p>
          )}
        </>
      )
    case 'error':
      return (
        <>
          <p className="backup__warning">{step.message}</p>
          {step.retryPick && (
            // A label around its own input: the page behind the open sheet can't be clicked
            <label className="btn btn--secondary backup__button">
              Choose another file
              <input type="file" accept=".json,application/json" className="backup__file" onChange={onPickAgain} />
            </label>
          )}
        </>
      )
    default:
      return null
  }
}

function Progress({ text, fraction }) {
  return (
    <>
      <p className="backup__text" aria-live="polite">
        {text}
      </p>
      <div className="backup__bar" aria-hidden="true">
        <div className="backup__bar-fill" style={{ transform: `scaleX(${fraction})` }} />
      </div>
    </>
  )
}
