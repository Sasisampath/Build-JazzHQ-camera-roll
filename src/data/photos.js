const photo = (id, asset, alt) => ({
  id,
  src: `/photos/full/${asset}.jpg`,
  thumbnail: `/photos/thumbs/${asset}.jpg`,
  photographer: 'JazzHQ Events',
  captureTime: 'Event archive',
  note: '',
  alt,
})

export const photos = [
  photo(
    'jazzhq-event-01',
    '01-img-7292',
    'JazzHQ attendees smiling and raising their hands for a group photograph',
  ),
  photo(
    'jazzhq-event-02',
    '02-img-0785',
    'Two JazzHQ attendees smiling together outdoors',
  ),
  photo(
    'jazzhq-event-03',
    '03-tri01178',
    'Portrait of an event attendee in a dark sweater and white collar',
  ),
  photo(
    'jazzhq-event-04',
    '04-tri01172',
    'Portrait of an event attendee in a dark blazer',
  ),
  photo(
    'jazzhq-event-05',
    '05-tri01168',
    'Four attendees chatting together at a warmly lit event',
  ),
  photo(
    'jazzhq-event-06',
    '06-jan-2025',
    'Event attendees posing for a group photograph in a bright wooden venue',
  ),
  photo(
    'jazzhq-event-07',
    '07-saas22-v2-76',
    'Large group of attendees posing together in front of a red wall',
  ),
  photo(
    'jazzhq-event-08',
    '08-dsc02737',
    'Guests networking at a busy indoor reception',
  ),
  photo(
    'jazzhq-event-09',
    '09-1758040220607',
    'Guests smiling together in a wood-panelled pub',
  ),
  photo(
    'jazzhq-event-10',
    '10-1758040220149',
    'Three event attendees sharing a conversation at the bar',
  ),
  photo(
    'jazzhq-event-11',
    '11-dsc-07483',
    'A speaker addressing a seated audience in a pub',
  ),
  photo(
    'jazzhq-event-12',
    '12-dsc-07617',
    'Three attendees sharing a lively moment with a microphone',
  ),
  photo(
    'jazzhq-event-13',
    '13-platform-presentation',
    'A presenter speaking to a conference audience beside The Platform slide',
  ),
  photo(
    'jazzhq-event-14',
    '14-unwind-roundtables',
    'Attendees taking part in an Unwind event session at round tables',
  ),
  photo(
    'jazzhq-event-15',
    '15-auditorium-audience',
    'Audience members listening from tiered auditorium seating',
  ),
  photo(
    'jazzhq-event-16',
    '16-red-wall-conversation',
    'Guests laughing together in front of a red event wall',
  ),
  photo(
    'jazzhq-event-17',
    '17-red-wall-group',
    'Six event attendees posing together in front of a red wall',
  ),
]
