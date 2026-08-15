function slugify(value) {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

export async function downloadPhoto(eventConfig, photo, index) {
  const filename = `${slugify(eventConfig.name)}-${slugify(eventConfig.city)}-${slugify(photo.photographer)}-${String(index + 1).padStart(2, '0')}.jpg`
  const response = await fetch(photo.src, { mode: 'cors' })
  if (!response.ok) throw new Error('The original photograph could not be reached')
  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.hidden = true
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return filename
}
