# JazzHQ Camera Roll

A standalone, direct-entry event photo experience for JazzHQ. The demo event is **Unwind · Chennai · 17 September 2026**.

## Run locally

```bash
npm install
npm run dev
```

Create the production bundle with:

```bash
npm run build
```

## Replace the event

- Edit `src/config/event.js` for the event name, city, date, label, slug, and public path.
- Edit `src/data/photos.js` to replace image sources, photographer names, capture times, notes, and alt text.
- Keep optimized gallery images in `thumbnail`; keep the highest available image in `src` for detail and download use.
- Replace `public/assets/jazzhq-logo.svg` only with an approved JazzHQ master logo.

## Project structure

```text
src/
  components/AppDialogs.js       Photo, note, and upload dialogs
  config/event.js                Reusable event configuration
  data/photos.js                 Ordered photo records
  scene/CameraRollScene.js       Three.js roll, pooled frames, and input
  services/downloadService.js    Highest-quality photo download
  services/noteService.js        Prototype local note persistence
  services/shareService.js       Safe public event/photo sharing
  services/submissionService.js  IndexedDB pending-upload adapter
  main.js                        Application composition
  style.css                      JazzHQ visual system and responsive UI
public/
  assets/jazzhq-logo.svg         Supplied JazzHQ logo
  og.png                         Social preview card
```

## Production integration points

The prototype deliberately runs without credentials. Replace the isolated note and submission services with production APIs and object storage when connecting Supabase or another backend. Server-side moderation should remain authoritative: attendee submissions are stored with `waiting-for-review` status and are never added to the public roll automatically.
