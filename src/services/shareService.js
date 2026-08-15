function cleanPublicUrl(eventConfig, photoId) {
  const url = new URL(eventConfig.publicPath, location.origin)
  if (photoId) url.searchParams.set('photo', photoId)
  return url.toString()
}

async function share({ title, text, url }) {
  const mobileShareSurface = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && innerWidth < 900)
  if (navigator.share && mobileShareSurface) {
    try {
      await navigator.share({ title, text, url })
      return { method: 'native' }
    } catch (error) {
      if (error?.name === 'AbortError') return { method: 'cancelled' }
    }
  }
  if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable')
  await navigator.clipboard.writeText(url)
  return { method: 'clipboard' }
}

export function shareEvent(eventConfig) {
  return share({
    title: `${eventConfig.name} ${eventConfig.city} — JazzHQ Camera Roll`,
    text: `Here’s how ${eventConfig.name} ${eventConfig.city} looked through everyone’s camera. Explore the JazzHQ event camera roll.`,
    url: cleanPublicUrl(eventConfig),
  })
}

export function sharePhoto(eventConfig, photo) {
  return share({
    title: `A memory from ${eventConfig.name} ${eventConfig.city}`,
    text: `A moment captured by ${photo.photographer} at ${eventConfig.name} ${eventConfig.city}.`,
    url: cleanPublicUrl(eventConfig, photo.id),
  })
}

export { cleanPublicUrl }
