const DB_NAME = 'jazzhq-camera-roll'
const DB_VERSION = 1
const STORE_NAME = 'pending-submissions'

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('IndexedDB is unavailable'))
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, { keyPath: 'id' })
        store.createIndex('eventId', 'eventId')
        store.createIndex('createdAt', 'createdAt')
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error || new Error('Could not open local submissions'))
  })
}

function putRecord(database, record) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite')
    transaction.objectStore(STORE_NAME).put(record)
    transaction.oncomplete = () => resolve(record)
    transaction.onerror = () => reject(transaction.error || new Error('Could not store this photograph'))
    transaction.onabort = () => reject(transaction.error || new Error('Storage was interrupted'))
  })
}

export async function submitPhotos({ event, photos, contributor, permissions, onProgress = () => {} }) {
  const database = await openDatabase()
  const successful = []
  const failed = []

  for (let index = 0; index < photos.length; index += 1) {
    const selected = photos[index]
    const record = {
      id: `${event.id}:${crypto.randomUUID?.() || `${Date.now()}-${index}`}`,
      eventId: event.id,
      eventSlug: event.slug,
      filename: selected.file.name,
      mimeType: selected.file.type,
      size: selected.file.size,
      blob: selected.file,
      note: selected.note || '',
      contributor,
      permissions,
      moderationStatus: 'waiting-for-review',
      createdAt: new Date().toISOString(),
    }
    try {
      await putRecord(database, record)
      successful.push({ selected, record })
    } catch (error) {
      failed.push({ selected, error })
    }
    onProgress({ completed: index + 1, total: photos.length, successful, failed })
  }
  database.close()
  return { successful, failed }
}
