import { saveNote } from '../services/noteService.js'
import { shareEvent, sharePhoto } from '../services/shareService.js'
import { downloadPhoto } from '../services/downloadService.js'
import { submitPhotos } from '../services/submissionService.js'

const MAX_FILES = 20
const MAX_SIZE = 15 * 1024 * 1024
const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
const ACCEPTED_EXTENSIONS = /\.(jpe?g|png|webp|heic|heif)$/i

function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')
}

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function createAppDialogs({ eventConfig, photos, getActiveIndex, onNoteSaved }) {
  document.body.insertAdjacentHTML('beforeend', `
    <div class="toast-region" id="toast-region" role="status" aria-live="polite"></div>

    <dialog class="memory-dialog" id="memory-dialog" aria-labelledby="memory-title">
      <div class="dialog-panel memory-panel">
        <button class="dialog-close" type="button" data-close="memory" aria-label="Close photograph">×</button>
        <div class="memory-visual is-loading" id="memory-visual">
          <img id="memory-image" alt="" />
          <div class="image-state" id="image-state">Developing memory…</div>
        </div>
        <div class="memory-content">
          <p class="eyebrow">${escapeHtml(eventConfig.label)}</p>
          <h2 id="memory-title"></h2>
          <p class="memory-time" id="memory-time"></p>
          <blockquote id="memory-note"></blockquote>
          <div class="memory-empty" id="memory-empty">
            <h3>What do you remember about this moment?</h3>
            <p>Add something that makes this photo meaningful.</p>
          </div>
          <div class="memory-actions">
            <button type="button" class="primary" data-memory-action="note">Add a note</button>
            <button type="button" data-memory-action="download">Download</button>
            <button type="button" data-memory-action="share">Share photo</button>
          </div>
        </div>
      </div>
    </dialog>

    <dialog class="note-dialog compact-dialog" id="note-dialog" aria-labelledby="note-title">
      <form class="dialog-panel note-panel" id="note-form">
        <button class="dialog-close" type="button" data-close="note" aria-label="Close note editor">×</button>
        <p class="eyebrow">A SHORT NOTE</p>
        <h2 id="note-title">Add to this memory</h2>
        <p>What was happening here? Keep it personal and brief.</p>
        <label for="note-text">Your memory</label>
        <textarea id="note-text" maxlength="280" rows="6" placeholder="What was happening here?"></textarea>
        <div class="character-count"><span id="note-count">0</span> / 280</div>
        <div class="dialog-actions">
          <button type="button" class="secondary" data-close="note">Cancel</button>
          <button type="submit" class="primary" id="save-note" disabled>Save note</button>
        </div>
      </form>
    </dialog>

    <dialog class="upload-dialog" id="upload-dialog" aria-labelledby="upload-title">
      <div class="dialog-panel upload-panel">
        <button class="dialog-close" type="button" data-close="upload" aria-label="Close upload flow">×</button>
        <div class="upload-stepper" aria-label="Upload progress">
          <span class="is-active">1</span><i></i><span>2</span><i></i><span>3</span><i></i><span>4</span><i></i><span>5</span>
        </div>
        <div id="upload-content"></div>
      </div>
    </dialog>
  `)

  const memoryDialog = document.querySelector('#memory-dialog')
  const noteDialog = document.querySelector('#note-dialog')
  const uploadDialog = document.querySelector('#upload-dialog')
  const uploadContent = document.querySelector('#upload-content')
  const noteText = document.querySelector('#note-text')
  const saveNoteButton = document.querySelector('#save-note')
  let dialogPhotoIndex = 0
  let previousFocus = null
  let uploadState = createUploadState()

  function createUploadState() {
    return {
      step: 1,
      selected: [],
      errors: [],
      contributor: { name: '', email: '', profile: '' },
      permissions: { rights: false, promotion: false },
      uploading: false,
      progress: null,
      result: null,
    }
  }

  function showToast(message, tone = 'default') {
    const region = document.querySelector('#toast-region')
    const toast = document.createElement('div')
    toast.className = `toast ${tone === 'error' ? 'is-error' : ''}`
    toast.textContent = message
    region.append(toast)
    requestAnimationFrame(() => toast.classList.add('is-visible'))
    setTimeout(() => {
      toast.classList.remove('is-visible')
      setTimeout(() => toast.remove(), 250)
    }, 2800)
  }

  function currentPhoto() {
    return photos[dialogPhotoIndex]
  }

  function updateMemoryDialog() {
    const photo = currentPhoto()
    if (!photo) return
    const image = document.querySelector('#memory-image')
    const visual = document.querySelector('#memory-visual')
    const imageState = document.querySelector('#image-state')
    visual.classList.add('is-loading')
    visual.classList.remove('has-error')
    imageState.textContent = 'Developing memory…'
    image.alt = photo.alt
    image.onload = () => visual.classList.remove('is-loading')
    image.onerror = () => {
      visual.classList.remove('is-loading')
      visual.classList.add('has-error')
      imageState.textContent = 'This memory could not be developed.'
    }
    image.src = photo.src
    document.querySelector('#memory-title').textContent = `Captured by ${photo.photographer}`
    document.querySelector('#memory-time').textContent = `${eventConfig.name} ${eventConfig.city} · ${photo.captureTime}`
    const note = document.querySelector('#memory-note')
    note.textContent = photo.note
    note.hidden = !photo.note
    document.querySelector('#memory-empty').hidden = Boolean(photo.note)
    document.querySelector('[data-memory-action="note"]').textContent = photo.note ? 'Edit note' : 'Add a note'
  }

  function openMemory(index = getActiveIndex()) {
    dialogPhotoIndex = index
    previousFocus = document.activeElement
    updateMemoryDialog()
    memoryDialog.showModal()
    document.querySelector('[data-close="memory"]').focus()
  }

  function openNote(index = dialogPhotoIndex) {
    dialogPhotoIndex = index
    const photo = currentPhoto()
    noteText.value = photo.note || ''
    updateNoteCount()
    noteDialog.showModal()
    noteText.focus()
  }

  function updateNoteCount() {
    const length = noteText.value.length
    document.querySelector('#note-count').textContent = String(length)
    saveNoteButton.disabled = !noteText.value.trim() || length > 280
  }

  async function doSharePhoto(index = dialogPhotoIndex) {
    dialogPhotoIndex = index
    try {
      const result = await sharePhoto(eventConfig, currentPhoto())
      if (result.method === 'clipboard') showToast('Photo link copied')
    } catch {
      showToast('Could not copy the photo link', 'error')
    }
  }

  async function doShareEvent() {
    try {
      const result = await shareEvent(eventConfig)
      if (result.method === 'clipboard') showToast('Camera roll link copied')
    } catch {
      showToast('Could not copy the camera roll link', 'error')
    }
  }

  async function doDownload(index = dialogPhotoIndex) {
    dialogPhotoIndex = index
    try {
      showToast('Preparing your download…')
      const filename = await downloadPhoto(eventConfig, currentPhoto(), dialogPhotoIndex)
      showToast(`Downloaded ${filename}`)
    } catch {
      showToast('This photograph could not be downloaded', 'error')
    }
  }

  function updateStepper() {
    document.querySelectorAll('.upload-stepper span').forEach((step, index) => {
      step.classList.toggle('is-active', index + 1 === uploadState.step)
      step.classList.toggle('is-complete', index + 1 < uploadState.step)
    })
  }

  function renderUpload() {
    updateStepper()
    if (uploadState.step === 1) renderSelect()
    if (uploadState.step === 2) renderReview()
    if (uploadState.step === 3) renderContributor()
    if (uploadState.step === 4) renderProgress()
    if (uploadState.step === 5) renderConfirmation()
  }

  function renderSelect() {
    uploadContent.innerHTML = `
      <div class="upload-heading">
        <p class="eyebrow">ADD TO THE ROLL</p>
        <h2 id="upload-title">Add your memories</h2>
        <p>Choose the moments from your camera roll that deserve to be part of this event.</p>
      </div>
      <label class="drop-zone" id="drop-zone" for="photo-picker">
        <span class="camera-mark" aria-hidden="true">+</span>
        <strong>Choose photos</strong>
        <span>or drag them here</span>
        <small>JPG, PNG, WebP or HEIC · up to 20 photos · 15 MB each</small>
      </label>
      <input class="sr-only" id="photo-picker" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" multiple />
      <div class="validation-list" id="validation-list" aria-live="polite">
        ${uploadState.errors.map((error) => `<p>${escapeHtml(error)}</p>`).join('')}
      </div>
    `
    const picker = document.querySelector('#photo-picker')
    const dropZone = document.querySelector('#drop-zone')
    picker.addEventListener('change', () => handleFiles(picker.files))
    for (const eventName of ['dragenter', 'dragover']) {
      dropZone.addEventListener(eventName, (event) => { event.preventDefault(); dropZone.classList.add('is-dragging') })
    }
    for (const eventName of ['dragleave', 'drop']) {
      dropZone.addEventListener(eventName, (event) => { event.preventDefault(); dropZone.classList.remove('is-dragging') })
    }
    dropZone.addEventListener('drop', (event) => handleFiles(event.dataTransfer.files))
  }

  function handleFiles(fileList) {
    const incoming = Array.from(fileList || [])
    const available = Math.max(0, MAX_FILES - uploadState.selected.length)
    const errors = []
    if (incoming.length > available) errors.push(`Only ${MAX_FILES} photographs can be submitted at once.`)
    for (const file of incoming.slice(0, available)) {
      const accepted = ACCEPTED_TYPES.has(file.type) || ACCEPTED_EXTENSIONS.test(file.name)
      if (!accepted) {
        errors.push(`${file.name}: choose a JPG, PNG, WebP or HEIC file.`)
        continue
      }
      if (file.size > MAX_SIZE) {
        errors.push(`${file.name}: ${formatSize(file.size)} is over the 15 MB limit.`)
        continue
      }
      const previewable = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
      uploadState.selected.push({
        id: crypto.randomUUID?.() || `${Date.now()}-${uploadState.selected.length}`,
        file,
        preview: previewable ? URL.createObjectURL(file) : '',
        note: '',
      })
    }
    uploadState.errors = errors
    if (uploadState.selected.length) uploadState.step = 2
    renderUpload()
  }

  function renderReview() {
    uploadContent.innerHTML = `
      <div class="upload-heading">
        <p class="eyebrow">REVIEW</p>
        <h2 id="upload-title">Your selected memories</h2>
        <p>${uploadState.selected.length} of ${MAX_FILES} selected. Add a note if it helps tell the story.</p>
      </div>
      <div class="selection-grid">
        ${uploadState.selected.map((item, index) => `
          <article class="selection-card" data-selection="${escapeHtml(item.id)}">
            <div class="selection-preview">
              ${item.preview ? `<img src="${item.preview}" alt="Preview of ${escapeHtml(item.file.name)}" />` : '<span>HEIC</span>'}
              <button type="button" data-remove="${index}" aria-label="Remove ${escapeHtml(item.file.name)}">×</button>
            </div>
            <div class="selection-info">
              <strong>${escapeHtml(item.file.name)}</strong><small>${formatSize(item.file.size)}</small>
              <label>Optional note<textarea rows="2" maxlength="280" data-photo-note="${index}" placeholder="What happened here?">${escapeHtml(item.note)}</textarea></label>
              <div class="order-actions">
                <button type="button" data-move-up="${index}" ${index === 0 ? 'disabled' : ''}>Move up</button>
                <button type="button" data-move-down="${index}" ${index === uploadState.selected.length - 1 ? 'disabled' : ''}>Move down</button>
              </div>
            </div>
          </article>
        `).join('')}
      </div>
      <div class="validation-list">${uploadState.errors.map((error) => `<p>${escapeHtml(error)}</p>`).join('')}</div>
      <div class="dialog-actions split-actions">
        <button type="button" class="secondary" data-upload-action="add-more">Add more photographs</button>
        <button type="button" class="primary" data-upload-action="details">Contributor details</button>
      </div>
    `
    uploadContent.querySelectorAll('[data-photo-note]').forEach((field) => {
      field.addEventListener('input', () => { uploadState.selected[Number(field.dataset.photoNote)].note = field.value })
    })
    uploadContent.querySelectorAll('[data-remove]').forEach((button) => button.addEventListener('click', () => {
      const [removed] = uploadState.selected.splice(Number(button.dataset.remove), 1)
      if (removed?.preview) URL.revokeObjectURL(removed.preview)
      if (!uploadState.selected.length) uploadState.step = 1
      renderUpload()
    }))
    uploadContent.querySelectorAll('[data-move-up]').forEach((button) => button.addEventListener('click', () => moveSelection(Number(button.dataset.moveUp), -1)))
    uploadContent.querySelectorAll('[data-move-down]').forEach((button) => button.addEventListener('click', () => moveSelection(Number(button.dataset.moveDown), 1)))
    uploadContent.querySelector('[data-upload-action="add-more"]').addEventListener('click', () => {
      const picker = document.createElement('input')
      picker.type = 'file'; picker.multiple = true; picker.accept = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif'
      picker.addEventListener('change', () => handleFiles(picker.files), { once: true })
      picker.click()
    })
    uploadContent.querySelector('[data-upload-action="details"]').addEventListener('click', () => { uploadState.step = 3; renderUpload() })
  }

  function moveSelection(index, direction) {
    const next = index + direction
    if (next < 0 || next >= uploadState.selected.length) return
    const [item] = uploadState.selected.splice(index, 1)
    uploadState.selected.splice(next, 0, item)
    renderUpload()
  }

  function renderContributor() {
    uploadContent.innerHTML = `
      <form id="contributor-form">
        <div class="upload-heading">
          <p class="eyebrow">YOUR DETAILS</p>
          <h2 id="upload-title">Who captured these moments?</h2>
          <p>We’ll use this information for attribution and submission updates.</p>
        </div>
        <div class="field-row">
          <label>Display name<input name="name" autocomplete="name" required value="${escapeHtml(uploadState.contributor.name)}" /></label>
          <label>Email address<input name="email" type="email" autocomplete="email" required value="${escapeHtml(uploadState.contributor.email)}" /></label>
        </div>
        <label>LinkedIn or Instagram <span>(optional)</span><input name="profile" type="url" placeholder="https://" value="${escapeHtml(uploadState.contributor.profile)}" /></label>
        <label class="check-row"><input name="rights" type="checkbox" required ${uploadState.permissions.rights ? 'checked' : ''} /><span>I confirm that I captured these photos or have permission to share them with the event community.</span></label>
        <label class="check-row"><input name="promotion" type="checkbox" ${uploadState.permissions.promotion ? 'checked' : ''} /><span>JazzHQ may feature these photos in event recaps and social posts with attribution.</span></label>
        <div class="dialog-actions split-actions">
          <button type="button" class="secondary" data-upload-action="back">Back to review</button>
          <button type="submit" class="primary">Develop my memories</button>
        </div>
      </form>
    `
    const form = document.querySelector('#contributor-form')
    form.querySelector('[data-upload-action="back"]').addEventListener('click', () => { uploadState.step = 2; renderUpload() })
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      if (!form.reportValidity()) return
      const data = new FormData(form)
      uploadState.contributor = { name: data.get('name'), email: data.get('email'), profile: data.get('profile') }
      uploadState.permissions = { rights: data.get('rights') === 'on', promotion: data.get('promotion') === 'on' }
      uploadState.step = 4
      uploadState.uploading = true
      uploadState.progress = { completed: 0, total: uploadState.selected.length, successful: [], failed: [] }
      renderUpload()
      processSubmission(uploadState.selected)
    })
  }

  function renderProgress() {
    const progress = uploadState.progress || { completed: 0, total: uploadState.selected.length, failed: [] }
    const percent = progress.total ? Math.round((progress.completed / progress.total) * 100) : 0
    uploadContent.innerHTML = `
      <div class="progress-state">
        <div class="developing-mark" aria-hidden="true"><span style="width:${percent}%"></span></div>
        <p class="eyebrow">DEVELOPING</p>
        <h2 id="upload-title">Developing your memories…</h2>
        <p>Uploading ${Math.min(progress.completed + (uploadState.uploading ? 1 : 0), progress.total)} of ${progress.total}</p>
        <strong>${percent}%</strong>
        <div class="upload-progress"><span style="width:${percent}%"></span></div>
        ${progress.failed?.length ? `
          <div class="failed-list">
            ${progress.failed.map((item) => `<p><span>${escapeHtml(item.selected.file.name)}</span><b>Needs another try</b></p>`).join('')}
          </div>
        ` : ''}
        ${!uploadState.uploading && progress.failed?.length ? '<button type="button" class="primary retry-button" data-upload-action="retry">Retry failed photos</button>' : ''}
      </div>
    `
    uploadContent.querySelector('[data-upload-action="retry"]')?.addEventListener('click', () => {
      const retryPhotos = uploadState.progress.failed.map((item) => item.selected)
      uploadState.uploading = true
      uploadState.progress = { completed: 0, total: retryPhotos.length, successful: [], failed: [] }
      renderUpload()
      processSubmission(retryPhotos)
    })
  }

  async function processSubmission(selected) {
    try {
      const result = await submitPhotos({
        event: eventConfig,
        photos: selected,
        contributor: uploadState.contributor,
        permissions: uploadState.permissions,
        onProgress: (progress) => {
          uploadState.progress = progress
          renderUpload()
        },
      })
      uploadState.result = result
      uploadState.uploading = false
      if (result.failed.length) {
        uploadState.progress = { ...uploadState.progress, failed: result.failed }
        renderUpload()
        return
      }
      uploadState.step = 5
      renderUpload()
    } catch (error) {
      uploadState.uploading = false
      uploadState.progress = {
        completed: 0,
        total: selected.length,
        successful: [],
        failed: selected.map((item) => ({ selected: item, error })),
      }
      renderUpload()
    }
  }

  function renderConfirmation() {
    uploadContent.innerHTML = `
      <div class="confirmation-state">
        <span class="confirmation-mark" aria-hidden="true">✓</span>
        <p class="eyebrow">WAITING FOR REVIEW</p>
        <h2 id="upload-title">Your memories are developing.</h2>
        <p>Thanks for adding your perspective. We’ll add the photographs to the camera roll after a quick review.</p>
        <div class="pending-summary">
          <strong>${uploadState.result?.successful.length || uploadState.selected.length} photographs</strong>
          <span>Waiting for review</span>
        </div>
        <div class="dialog-actions">
          <button type="button" class="secondary" data-upload-action="more">Add more photos</button>
          <button type="button" class="primary" data-upload-action="return">Return to camera roll</button>
        </div>
      </div>
    `
    uploadContent.querySelector('[data-upload-action="more"]').addEventListener('click', resetUpload)
    uploadContent.querySelector('[data-upload-action="return"]').addEventListener('click', () => { uploadDialog.close(); resetUpload() })
  }

  function resetUpload() {
    for (const item of uploadState.selected) if (item.preview) URL.revokeObjectURL(item.preview)
    uploadState = createUploadState()
    renderUpload()
  }

  function openUpload() {
    previousFocus = document.activeElement
    if (!uploadState.selected.length && uploadState.step !== 1) uploadState = createUploadState()
    renderUpload()
    uploadDialog.showModal()
    uploadDialog.querySelector('.dialog-close').focus()
  }

  document.querySelectorAll('[data-close="memory"]').forEach((button) => button.addEventListener('click', () => memoryDialog.close()))
  document.querySelectorAll('[data-close="note"]').forEach((button) => button.addEventListener('click', () => noteDialog.close()))
  document.querySelectorAll('[data-close="upload"]').forEach((button) => button.addEventListener('click', () => {
    if (uploadState.uploading) return showToast('Please keep this window open while your photos are developing.', 'error')
    uploadDialog.close()
  }))

  for (const dialog of [memoryDialog, noteDialog, uploadDialog]) {
    dialog.addEventListener('click', (event) => {
      if (event.target !== dialog) return
      if (dialog === uploadDialog && uploadState.uploading) return showToast('Please keep this window open while your photos are developing.', 'error')
      dialog.close()
    })
    dialog.addEventListener('cancel', (event) => {
      if (dialog === uploadDialog && uploadState.uploading) {
        event.preventDefault()
        showToast('Please keep this window open while your photos are developing.', 'error')
      }
    })
    dialog.addEventListener('close', () => previousFocus?.focus?.())
  }

  noteText.addEventListener('input', updateNoteCount)
  document.querySelector('#note-form').addEventListener('submit', async (event) => {
    event.preventDefault()
    if (!noteText.value.trim()) return
    saveNoteButton.disabled = true
    saveNoteButton.textContent = 'Saving…'
    try {
      const saved = await saveNote(currentPhoto().id, noteText.value)
      currentPhoto().note = saved
      noteDialog.close()
      updateMemoryDialog()
      onNoteSaved?.(dialogPhotoIndex, saved)
      showToast('Memory note saved')
    } catch {
      showToast('The note could not be saved', 'error')
    } finally {
      saveNoteButton.textContent = 'Save note'
      updateNoteCount()
    }
  })

  document.querySelector('[data-memory-action="note"]').addEventListener('click', () => openNote())
  document.querySelector('[data-memory-action="download"]').addEventListener('click', doDownload)
  document.querySelector('[data-memory-action="share"]').addEventListener('click', doSharePhoto)
  addEventListener('beforeunload', (event) => {
    if (!uploadState.uploading) return
    event.preventDefault()
    event.returnValue = ''
  })

  return { openMemory, openNote, openUpload, sharePhoto: doSharePhoto, shareEvent: doShareEvent, download: doDownload, showToast }
}
