import * as THREE from 'three'
import { gsap } from 'gsap'

const FILM_WIDTH = 2.72
const FRAME_SPACING = 1.58
const PHOTO_WIDTH = 2.16
const PHOTO_HEIGHT = 1.18
const FOCUS_Y = -0.02
const CANISTER_Y = 2.68
const POOL_SIZE = 9

const clamp = THREE.MathUtils.clamp

function roundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + width, y, x + width, y + height, r)
  ctx.arcTo(x + width, y + height, x, y + height, r)
  ctx.arcTo(x, y + height, x, y, r)
  ctx.arcTo(x, y, x + width, y, r)
  ctx.closePath()
}

function canUseWebGL() {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(window.WebGLRenderingContext && (canvas.getContext('webgl2') || canvas.getContext('webgl')))
  } catch {
    return false
  }
}

export class CameraRollScene {
  static supported() {
    return canUseWebGL() && !new URLSearchParams(location.search).has('fallback')
  }

  constructor({ canvas, records, startIndex = 0, onActiveChange, onOpen, reducedMotion = false }) {
    this.canvas = canvas
    this.records = records
    this.onActiveChange = onActiveChange
    this.onOpen = onOpen
    this.reducedMotion = reducedMotion
    this.target = clamp(startIndex, 0, records.length)
    this.current = this.target
    this.previous = this.current
    this.velocity = 0
    this.lastActive = -1
    this.dragging = false
    this.dragMoved = false
    this.dragStartY = 0
    this.dragLastY = 0
    this.dragVelocity = 0
    this.lastDragTime = 0
    this.pointer = new THREE.Vector2(99, 99)
    this.pointerSmooth = new THREE.Vector2()
    this.needsRender = true
    this.isVisible = true
    this.textureCache = new Map()
    this.bound = {}
    this.clock = new THREE.Clock()
    this.init()
  }

  init() {
    const mobile = matchMedia('(max-width: 700px)').matches
    this.mobile = mobile
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !mobile,
      alpha: true,
      powerPreference: 'high-performance',
    })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.35 : 1.75))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.04
    this.renderer.shadowMap.enabled = !mobile
    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(mobile ? 44 : 38, innerWidth / innerHeight, 0.1, 40)
    this.baseCameraZ = mobile ? 9.25 : 7.7
    this.camera.position.set(0, 0.28, this.baseCameraZ)
    this.camera.lookAt(0, 0.56, 0)

    const hemi = new THREE.HemisphereLight(0xffffff, 0xd8d5cd, 2.25)
    const key = new THREE.DirectionalLight(0xffffff, 3.1)
    key.position.set(-3.5, 5, 5)
    if (!mobile) {
      key.castShadow = true
      key.shadow.mapSize.set(1024, 1024)
      key.shadow.bias = -0.0005
    }
    const rim = new THREE.DirectionalLight(0xe5484d, 1.05)
    rim.position.set(4, 3, -2)
    this.scene.add(hemi, key, rim)

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(7, 7),
      new THREE.ShadowMaterial({ color: 0x242424, transparent: true, opacity: 0.1 }),
    )
    shadow.position.z = -0.28
    shadow.receiveShadow = true
    this.scene.add(shadow)

    this.buildCanister()
    this.buildFilmPool()
    this.bindEvents()
    this.resize()
    this.active = true
    this.animate()
  }

  buildCanister() {
    const group = new THREE.Group()
    group.position.y = CANISTER_Y
    this.canister = group
    this.scene.add(group)

    const shellMaterial = new THREE.MeshStandardMaterial({ color: 0xf3f2ef, roughness: 0.36, metalness: 0.18 })
    const edgeMaterial = new THREE.MeshStandardMaterial({ color: 0x242424, roughness: 0.42, metalness: 0.32 })
    const redMaterial = new THREE.MeshStandardMaterial({ color: 0xe5484d, roughness: 0.38, metalness: 0.12 })

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.79, 0.79, 4.08, 64), shellMaterial)
    body.rotation.z = Math.PI / 2
    body.castShadow = true
    group.add(body)

    for (const side of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.28, 48), edgeMaterial)
      cap.rotation.z = Math.PI / 2
      cap.position.x = side * 2.08
      cap.castShadow = true
      group.add(cap)
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.035, 12, 48), redMaterial)
      ring.rotation.y = Math.PI / 2
      ring.position.x = side * 2.235
      group.add(ring)
    }

    const labelTexture = this.createLabelTexture()
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(2.64, 0.95),
      new THREE.MeshBasicMaterial({ map: labelTexture, transparent: true }),
    )
    label.position.set(0, 0.02, 0.795)
    group.add(label)

    const logoTexture = new THREE.TextureLoader().load('/assets/jazzhq-logo.svg', () => {
      logoTexture.colorSpace = THREE.SRGBColorSpace
      this.needsRender = true
    })
    const logo = new THREE.Mesh(
      new THREE.PlaneGeometry(1.34, 0.215),
      new THREE.MeshBasicMaterial({ map: logoTexture, transparent: true, depthWrite: false }),
    )
    logo.position.set(-0.53, 0.24, 0.806)
    group.add(logo)

    const mouth = new THREE.Group()
    mouth.position.y = -0.82
    const lip = new THREE.Mesh(new THREE.BoxGeometry(FILM_WIDTH + 0.24, 0.17, 0.38), edgeMaterial)
    lip.position.z = 0.02
    const slit = new THREE.Mesh(new THREE.BoxGeometry(FILM_WIDTH + 0.06, 0.035, 0.22), new THREE.MeshBasicMaterial({ color: 0x080808 }))
    slit.position.set(0, -0.105, 0.04)
    this.roller = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, FILM_WIDTH, 16), redMaterial)
    this.roller.rotation.z = Math.PI / 2
    this.roller.position.set(0, -0.14, 0.2)
    mouth.add(lip, slit, this.roller)
    group.add(mouth)

    const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.24, 32), redMaterial)
    spool.rotation.z = Math.PI / 2
    spool.position.x = 2.34
    this.spool = spool
    group.add(spool)
  }

  createLabelTexture() {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 360
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#ffffff'
    roundedRect(ctx, 8, 8, 1008, 344, 28)
    ctx.fill()
    ctx.strokeStyle = '#242424'
    ctx.lineWidth = 5
    roundedRect(ctx, 9, 9, 1006, 342, 28)
    ctx.stroke()
    ctx.fillStyle = '#e5484d'
    ctx.fillRect(9, 294, 1006, 58)
    ctx.fillStyle = '#242424'
    ctx.font = '600 35px Inter, Arial, sans-serif'
    ctx.fillText('UNWIND / CHENNAI', 64, 202)
    ctx.font = '500 25px Inter, Arial, sans-serif'
    ctx.fillText('17 SEP 2026  ·  SHARED MEMORIES', 64, 252)
    ctx.fillStyle = '#ffffff'
    ctx.font = '700 24px Inter, Arial, sans-serif'
    ctx.fillText('JAZZHQ CAMERA ROLL', 64, 332)
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    return texture
  }

  createFilmTexture() {
    const canvas = document.createElement('canvas')
    canvas.width = 720
    canvas.height = 420
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#242424'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#111111'
    ctx.fillRect(84, 29, 552, 350)
    ctx.fillStyle = '#F7F6F3'
    for (const x of [27, 663]) {
      for (let y = 25; y < 410; y += 52) {
        roundedRect(ctx, x, y, 30, 24, 4)
        ctx.fill()
      }
    }
    ctx.fillStyle = '#E5484D'
    ctx.font = '700 16px Inter, Arial, sans-serif'
    ctx.fillText('JAZZHQ  ·  UNWIND  ·  SAFETY FRAME', 94, 20)
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    return texture
  }

  buildFilmPool() {
    this.filmGroup = new THREE.Group()
    this.scene.add(this.filmGroup)
    const filmTexture = this.createFilmTexture()
    const filmGeometry = new THREE.PlaneGeometry(FILM_WIDTH, FRAME_SPACING + 0.006, 5, 8)
    const photoGeometry = new THREE.PlaneGeometry(PHOTO_WIDTH, PHOTO_HEIGHT)
    this.modules = []

    for (let i = 0; i < POOL_SIZE; i += 1) {
      const group = new THREE.Group()
      const film = new THREE.Mesh(
        filmGeometry,
        new THREE.MeshStandardMaterial({ map: filmTexture, roughness: 0.48, metalness: 0.08, side: THREE.DoubleSide }),
      )
      film.receiveShadow = true
      const photoMaterial = new THREE.MeshBasicMaterial({ map: this.placeholderTexture('Developing memory…'), color: 0xdadada })
      const photo = new THREE.Mesh(photoGeometry, photoMaterial)
      photo.position.z = 0.022
      photo.userData.moduleIndex = i
      group.add(film, photo)
      this.filmGroup.add(group)
      this.modules.push({ group, photo, material: photoMaterial, recordIndex: null, focus: 0 })
    }
  }

  placeholderTexture(label) {
    const canvas = document.createElement('canvas')
    canvas.width = 960
    canvas.height = 540
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#efede7'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.strokeStyle = '#e8e6db'
    ctx.lineWidth = 2
    for (let x = 0; x < canvas.width; x += 48) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke()
    }
    for (let y = 0; y < canvas.height; y += 48) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke()
    }
    ctx.fillStyle = '#242424'
    ctx.font = '600 34px Inter, Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(label, canvas.width / 2, canvas.height / 2)
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    return texture
  }

  endCardTexture() {
    if (this._endTexture) return this._endTexture
    const canvas = document.createElement('canvas')
    canvas.width = 960
    canvas.height = 540
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, 960, 540)
    ctx.fillStyle = '#e5484d'
    ctx.fillRect(0, 0, 960, 20)
    ctx.fillStyle = '#242424'
    ctx.textAlign = 'center'
    ctx.font = '700 52px Inter, Arial, sans-serif'
    ctx.fillText('YOUR FRAME BELONGS HERE', 480, 220)
    ctx.font = '500 28px Inter, Arial, sans-serif'
    ctx.fillText('Add your perspective to the Unwind story.', 480, 285)
    ctx.font = '600 22px Inter, Arial, sans-serif'
    ctx.fillStyle = '#e5484d'
    ctx.fillText('FINAL FRAME  ·  JAZZHQ', 480, 390)
    this._endTexture = new THREE.CanvasTexture(canvas)
    this._endTexture.colorSpace = THREE.SRGBColorSpace
    return this._endTexture
  }

  assignModule(module, index) {
    module.recordIndex = index
    module.material.opacity = 1
    module.material.color.setScalar(0.88)
    if (index === this.records.length) {
      module.material.map = this.endCardTexture()
      module.material.needsUpdate = true
      return
    }
    const record = this.records[index]
    module.material.map = this.placeholderTexture('Developing memory…')
    module.material.needsUpdate = true
    this.loadTexture(index, record.thumbnail).then((texture) => {
      if (module.recordIndex !== index) return
      module.material.map = texture
      module.material.needsUpdate = true
      if (!this.reducedMotion) {
        module.material.opacity = 0
        gsap.to(module.material, { opacity: 1, duration: 0.35, ease: 'power1.out' })
      }
      this.needsRender = true
    })
  }

  loadTexture(index, src) {
    if (this.textureCache.has(index)) return this.textureCache.get(index)
    const promise = new Promise((resolve) => {
      const loader = new THREE.TextureLoader()
      loader.setCrossOrigin('anonymous')
      loader.load(
        src,
        (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace
          texture.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy())
          resolve(texture)
        },
        undefined,
        () => resolve(this.placeholderTexture('Memory unavailable')),
      )
    })
    this.textureCache.set(index, promise)
    return promise
  }

  preload(count = 4, onProgress = () => {}) {
    const total = Math.min(count, this.records.length)
    let completed = 0
    return Promise.all(
      this.records.slice(0, total).map((record, index) =>
        this.loadTexture(index, record.thumbnail).finally(() => {
          completed += 1
          onProgress(completed / total)
        }),
      ),
    )
  }

  bindEvents() {
    this.bound.resize = () => this.resize()
    this.bound.wheel = (event) => {
      event.preventDefault()
      this.addInput(event.deltaY * (event.deltaMode === 1 ? 0.022 : 0.0018))
    }
    this.bound.pointerDown = (event) => {
      this.dragging = true
      this.dragMoved = false
      this.dragStartY = event.clientY
      this.dragLastY = event.clientY
      this.dragVelocity = 0
      this.lastDragTime = performance.now()
      this.canvas.setPointerCapture?.(event.pointerId)
    }
    this.bound.pointerMove = (event) => {
      this.pointer.set((event.clientX / innerWidth) * 2 - 1, -(event.clientY / innerHeight) * 2 + 1)
      if (!this.dragging) return
      const delta = (this.dragLastY - event.clientY) * 0.007
      if (Math.abs(event.clientY - this.dragStartY) > 6) this.dragMoved = true
      this.dragVelocity = delta
      this.lastDragTime = performance.now()
      this.dragLastY = event.clientY
      this.addInput(delta)
    }
    this.bound.pointerUp = (event) => {
      if (!this.dragging) return
      this.dragging = false
      if (!this.dragMoved) {
        this.openFromPointer(event)
        return
      }
      if (!this.reducedMotion && performance.now() - this.lastDragTime < 120) {
        const releaseMomentum = clamp(this.dragVelocity * 2.2, -1.1, 1.1)
        this.target = clamp(this.target + releaseMomentum, 0, this.records.length)
      }
      this.snapSoon()
    }
    this.bound.keyDown = (event) => {
      if (event.target.closest('input, textarea, button, [contenteditable]')) return
      if (['ArrowDown', 'PageDown', ' '].includes(event.key)) {
        event.preventDefault(); this.addInput(event.key === 'PageDown' ? 1 : 0.72); this.snapSoon()
      }
      if (['ArrowUp', 'PageUp'].includes(event.key)) {
        event.preventDefault(); this.addInput(event.key === 'PageUp' ? -1 : -0.72); this.snapSoon()
      }
      if (event.key === 'Enter' && Math.round(this.current) < this.records.length) this.onOpen?.(Math.round(this.current))
    }
    this.bound.visibility = () => {
      this.isVisible = !document.hidden
      if (this.isVisible) this.clock.getDelta()
    }
    addEventListener('resize', this.bound.resize)
    this.canvas.addEventListener('wheel', this.bound.wheel, { passive: false })
    this.canvas.addEventListener('pointerdown', this.bound.pointerDown)
    addEventListener('pointermove', this.bound.pointerMove)
    addEventListener('pointerup', this.bound.pointerUp)
    addEventListener('pointercancel', this.bound.pointerUp)
    addEventListener('keydown', this.bound.keyDown)
    document.addEventListener('visibilitychange', this.bound.visibility)
  }

  addInput(delta) {
    if (!Number.isFinite(delta)) return
    this.target = clamp(this.target + delta, 0, this.records.length)
    this.onFirstInteraction?.()
    this.needsRender = true
    this.snapSoon()
  }

  snapSoon() {
    clearTimeout(this.snapTimer)
    this.snapTimer = setTimeout(() => {
      this.target = clamp(Math.round(this.target), 0, this.records.length)
      this.needsRender = true
    }, 145)
  }

  openFromPointer(event) {
    if (Math.round(this.current) >= this.records.length) return
    const rect = this.canvas.getBoundingClientRect()
    const pointer = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    )
    const raycaster = new THREE.Raycaster()
    raycaster.setFromCamera(pointer, this.camera)
    const active = Math.round(this.current)
    const module = this.modules.find((item) => item.recordIndex === active)
    if (module && raycaster.intersectObject(module.photo).length) this.onOpen?.(active)
  }

  goTo(index) {
    this.target = clamp(index, 0, this.records.length)
    this.snapSoon()
  }

  resize() {
    this.mobile = matchMedia('(max-width: 700px)').matches
    this.camera.fov = this.mobile ? 44 : 38
    this.baseCameraZ = this.mobile ? 9.25 : 7.7
    this.camera.aspect = innerWidth / innerHeight
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(innerWidth, innerHeight, false)
    this.needsRender = true
  }

  animate = () => {
    if (!this.active) return
    requestAnimationFrame(this.animate)
    if (!this.isVisible) return
    const dt = Math.min(this.clock.getDelta(), 0.05)
    const ease = this.reducedMotion ? 1 : 1 - Math.exp(-dt * 8.2)
    this.current += (this.target - this.current) * ease
    const rawVelocity = (this.current - this.previous) / Math.max(dt, 0.001)
    this.previous = this.current
    this.velocity += (rawVelocity - this.velocity) * (1 - Math.exp(-dt * 5))
    const active = clamp(Math.round(this.current), 0, this.records.length)

    const start = Math.max(0, Math.floor(this.current) - 2)
    for (let slot = 0; slot < this.modules.length; slot += 1) {
      const module = this.modules[slot]
      const index = start + slot
      if (index > this.records.length) {
        module.group.visible = false
        continue
      }
      module.group.visible = true
      if (module.recordIndex !== index) this.assignModule(module, index)
      const y = FOCUS_Y - (index - this.current) * FRAME_SPACING
      module.group.position.y = y
      const targetFocus = index === active && Math.abs(this.velocity) < 0.55 ? 1 : 0
      module.focus += (targetFocus - module.focus) * (1 - Math.exp(-dt * 8))
      module.photo.scale.setScalar(1 + module.focus * 0.025)
      module.photo.position.z = 0.022 + module.focus * 0.055
      module.material.color.setScalar(0.82 + module.focus * 0.18)
      module.group.rotation.z = this.reducedMotion ? 0 : Math.sin(y * 0.74 + performance.now() * 0.0006) * (0.006 + Math.abs(this.velocity) * 0.004)
    }

    if (active !== this.lastActive && Math.abs(this.current - active) < 0.32) {
      this.lastActive = active
      this.onActiveChange?.(active)
    }

    if (!this.reducedMotion) {
      this.pointerSmooth.lerp(this.pointer, 1 - Math.exp(-dt * 2.5))
      this.camera.position.x += (this.pointerSmooth.x * 0.12 - this.camera.position.x) * (1 - Math.exp(-dt * 3))
      this.camera.position.y += (0.28 + this.pointerSmooth.y * 0.06 - this.camera.position.y) * (1 - Math.exp(-dt * 3))
      this.canister.rotation.z = Math.sin(performance.now() * 0.00045) * 0.004
    }
    this.camera.position.z += (this.baseCameraZ - this.camera.position.z) * (1 - Math.exp(-dt * 3))
    this.camera.lookAt(0, 0.56, 0)
    if (this.spool) this.spool.rotation.x -= rawVelocity * dt * 0.8
    if (this.roller) this.roller.rotation.x -= rawVelocity * dt * 1.8
    this.renderer.render(this.scene, this.camera)
  }

  destroy() {
    this.active = false
    clearTimeout(this.snapTimer)
    removeEventListener('resize', this.bound.resize)
    this.canvas.removeEventListener('wheel', this.bound.wheel)
    this.canvas.removeEventListener('pointerdown', this.bound.pointerDown)
    removeEventListener('pointermove', this.bound.pointerMove)
    removeEventListener('pointerup', this.bound.pointerUp)
    removeEventListener('pointercancel', this.bound.pointerUp)
    removeEventListener('keydown', this.bound.keyDown)
    document.removeEventListener('visibilitychange', this.bound.visibility)
    this.renderer.dispose()
  }
}
