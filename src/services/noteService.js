const STORAGE_KEY = 'jazzhq-camera-roll:notes:v1'

function readAll() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
  } catch {
    return {}
  }
}

export function getSavedNote(photoId, fallback = '') {
  const notes = readAll()
  return typeof notes[photoId] === 'string' ? notes[photoId] : fallback
}

export async function saveNote(photoId, note) {
  const notes = readAll()
  notes[photoId] = note.trim().slice(0, 280)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(notes))
  return notes[photoId]
}
