import './style.css'
import { CameraRollScene } from './scene/CameraRollScene.js'
import { eventConfig } from './config/event.js'
import { photos } from './data/photos.js'
import { getSavedNote } from './services/noteService.js'
import { createAppDialogs } from './components/AppDialogs.js'

const app = document.querySelector('#app')
photos.forEach((photo) => { photo.note = getSavedNote(photo.id, photo.note) })
const total = photos.length

app.innerHTML = `
  <main class="experience" aria-label="${eventConfig.name} ${eventConfig.city} camera roll">
    <div class="grid-background" aria-hidden="true"></div>
    <canvas id="camera-roll" aria-label="Interactive camera roll with ${total} event photographs. Scroll, drag, swipe, or use arrow keys to explore."></canvas>

    <div class="loader" id="loader" role="status" aria-live="polite">
      <img src="/assets/jazzhq-logo.svg" width="156" height="25" alt="JazzHQ" />
      <div class="loader-copy">Developing the camera roll <span id="load-pct">00%</span></div>
      <div class="loader-track"><span id="loader-progress"></span></div>
    </div>

    <header class="topbar interface" aria-label="Event information">
      <div class="brand-block">
        <img src="/assets/jazzhq-logo.svg" width="156" height="25" alt="JazzHQ" />
        <p>${eventConfig.label}</p>
      </div>
      <div class="counter" aria-live="polite">
        <span id="current-count">01</span><span class="counter-total"> / ${String(total).padStart(2, '0')}</span>
        <small>CAMERA ROLL</small>
      </div>
    </header>

    <section class="photo-meta interface" id="photo-meta" aria-live="polite">
      <p class="eyebrow">CURRENT MEMORY</p>
      <h1 id="photo-credit">Captured by ${photos[0].photographer}</h1>
      <p id="photo-place">${eventConfig.name} ${eventConfig.city} · ${photos[0].captureTime}</p>
      <blockquote id="photo-note">${photos[0].note}</blockquote>
    </section>

    <div class="explore-hint interface" id="explore-hint">
      <span>Scroll or drag to explore</span>
      <i aria-hidden="true"></i>
    </div>

    <nav class="photo-actions interface" id="photo-actions" aria-label="Active photograph actions">
      <button type="button" data-action="view">View memory</button>
      <button type="button" data-action="note">Add a note</button>
      <button type="button" data-action="download">Download</button>
      <button type="button" data-action="share">Share photo</button>
    </nav>

    <section class="end-frame interface" id="end-frame" aria-hidden="true">
      <p class="eyebrow">THE FINAL FRAME</p>
      <h2>You were part of the event.<br />Your photos should be part of its story.</h2>
      <p>Add the moments you captured and help complete this camera roll.</p>
      <div class="end-actions">
        <button type="button" class="primary" data-action="upload">Add your photos</button>
        <button type="button" class="secondary" data-action="share-roll">Share this camera roll</button>
      </div>
      <small>Attendee uploads are reviewed before appearing in the collection.</small>
    </section>

    <section class="fallback-gallery" id="fallback-gallery" aria-label="Event photographs">
      <div class="fallback-intro">
        <p class="eyebrow">${eventConfig.supportingLine}</p>
        <h1>${eventConfig.name}, ${eventConfig.city}</h1>
        <p>Move through the memories captured by everyone who was there.</p>
      </div>
      <div class="fallback-list">
        ${photos.map((photo, index) => `
          <article class="fallback-card">
            <button type="button" class="fallback-photo" data-fallback-action="view" data-index="${index}" aria-label="Open photograph ${index + 1}, ${photo.alt}">
              <img src="${photo.thumbnail}" alt="${photo.alt}" loading="${index < 2 ? 'eager' : 'lazy'}" />
              <span>${String(index + 1).padStart(2, '0')}</span>
            </button>
            <div class="fallback-card-info">
              <div><strong>Captured by ${photo.photographer}</strong><small>${eventConfig.name} ${eventConfig.city} · ${photo.captureTime}</small></div>
              ${photo.note ? `<blockquote>${photo.note}</blockquote>` : ''}
              <div class="fallback-actions">
                <button type="button" data-fallback-action="note" data-index="${index}">Add a note</button>
                <button type="button" data-fallback-action="download" data-index="${index}">Download</button>
                <button type="button" data-fallback-action="share" data-index="${index}">Share</button>
              </div>
            </div>
          </article>
        `).join('')}
      </div>
      <article class="fallback-contribution">
        <p class="eyebrow">THE FINAL FRAME</p>
        <h2>You were part of the event. Your photos should be part of its story.</h2>
        <p>Add the moments you captured and help complete this camera roll.</p>
        <div class="end-actions">
          <button type="button" class="primary" data-action="upload">Add your photos</button>
          <button type="button" class="secondary" data-action="share-roll">Share this camera roll</button>
        </div>
        <small>Attendee uploads are reviewed before appearing in the collection.</small>
      </article>
    </section>

    <p class="sr-only">${eventConfig.supportingLine}</p>
  </main>
`

const loader = document.querySelector('#loader')
const loaderProgress = document.querySelector('#loader-progress')
const loaderPercent = document.querySelector('#load-pct')
const hint = document.querySelector('#explore-hint')
const meta = document.querySelector('#photo-meta')
const actions = document.querySelector('#photo-actions')
const endFrame = document.querySelector('#end-frame')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
let activeIndex = 0
let interacted = false
let scene = null

function markInteracted() {
  if (interacted) return
  interacted = true
  hint.classList.add('is-hidden')
}

function updateActive(index) {
  activeIndex = index
  const isEnd = index === total
  endFrame.classList.toggle('is-visible', isEnd)
  endFrame.setAttribute('aria-hidden', String(!isEnd))
  meta.classList.toggle('is-hidden', isEnd)
  actions.classList.toggle('is-hidden', isEnd)
  if (isEnd) {
    document.querySelector('#current-count').textContent = String(total).padStart(2, '0')
    return
  }
  const photo = photos[index]
  document.querySelector('#current-count').textContent = String(index + 1).padStart(2, '0')
  meta.classList.add('is-changing')
  setTimeout(() => {
    document.querySelector('#photo-credit').textContent = `Captured by ${photo.photographer}`
    document.querySelector('#photo-place').textContent = `${eventConfig.name} ${eventConfig.city} · ${photo.captureTime}`
    const note = document.querySelector('#photo-note')
    note.textContent = photo.note
    note.hidden = !photo.note
    meta.classList.remove('is-changing')
  }, reducedMotion ? 0 : 120)
}

const queryPhoto = new URLSearchParams(location.search).get('photo')
const startIndex = Math.max(0, photos.findIndex((photo) => photo.id === queryPhoto))

if (!CameraRollScene.supported() || reducedMotion) {
  document.body.classList.add('fallback-mode')
  loader.remove()
} else {
  try {
    scene = new CameraRollScene({
      canvas: document.querySelector('#camera-roll'),
      records: photos,
      startIndex,
      onActiveChange: updateActive,
      onOpen: () => document.querySelector('[data-action="view"]').click(),
      reducedMotion,
    })
    scene.onFirstInteraction = markInteracted
    scene.preload(4, (progress) => {
      const value = Math.round(progress * 100)
      loaderPercent.textContent = `${String(value).padStart(2, '0')}%`
      loaderProgress.style.width = `${value}%`
    }).finally(() => {
      loaderPercent.textContent = '100%'
      loaderProgress.style.width = '100%'
      setTimeout(() => {
        document.body.classList.add('ready')
        loader.classList.add('is-done')
      }, 180)
    })
    document.querySelector('.experience').addEventListener('wheel', markInteracted, { passive: true })
    document.querySelector('.experience').addEventListener('pointerdown', markInteracted, { once: true })
    addEventListener('keydown', (event) => {
      if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' '].includes(event.key)) markInteracted()
    })
  } catch (error) {
    console.error(error)
    document.body.classList.add('fallback-mode')
    loader.remove()
  }
}

const dialogs = createAppDialogs({
  eventConfig,
  photos,
  getActiveIndex: () => activeIndex,
  onNoteSaved: (index) => {
    if (index === activeIndex) updateActive(index)
    const card = document.querySelector(`.fallback-card:nth-child(${index + 1}) .fallback-card-info`)
    if (card) {
      const existing = card.querySelector('blockquote')
      if (existing) existing.textContent = photos[index].note
      else card.querySelector('.fallback-actions').insertAdjacentHTML('beforebegin', `<blockquote>${photos[index].note}</blockquote>`)
    }
  },
})

document.querySelectorAll('[data-action]').forEach((button) => {
  button.addEventListener('click', () => {
    const action = button.dataset.action
    if (action === 'view') dialogs.openMemory(activeIndex)
    if (action === 'note') dialogs.openNote(activeIndex)
    if (action === 'download') dialogs.download(activeIndex)
    if (action === 'share') dialogs.sharePhoto(activeIndex)
    if (action === 'upload') dialogs.openUpload()
    if (action === 'share-roll') dialogs.shareEvent()
  })
})

document.querySelector('#fallback-gallery').addEventListener('click', (event) => {
  const button = event.target.closest('[data-fallback-action]')
  if (!button) return
  const index = Number(button.dataset.index)
  if (button.dataset.fallbackAction === 'view') dialogs.openMemory(index)
  if (button.dataset.fallbackAction === 'note') dialogs.openNote(index)
  if (button.dataset.fallbackAction === 'download') dialogs.download(index)
  if (button.dataset.fallbackAction === 'share') dialogs.sharePhoto(index)
})

if (document.body.classList.contains('fallback-mode')) document.body.classList.add('ready')
