/**
 * Browser half of `@local/dsh-3d-inspector`.
 *
 * Registers a document-preview renderer for 3D model files. Clicking a model
 * in the workspace file browser opens the existing right-side preview pane and
 * renders it with three.js, with orbit/zoom plus animation playback.
 *
 * `client.js` is a prebuilt bundle produced by `build.mjs`.
 *
 * @module @local/dsh-3d-inspector/client
 */

import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js'

/** Locale namespace. */
export const NS = 'dsh3dViewer'
/** Document-preview implementation id. */
export const MODEL_ID = 'dsh-3d-preview'
/** Suffixes this renderer claims. */
const EXTENSIONS = ['glb', 'gltf', 'fbx', 'obj', 'stl', 'ply']
/** Chunk size for workspace byte reads; below the default 2 MB window cap. */
const CHUNK_BYTES = 1024 * 1024
/** Largest model preview (bytes). */
const MAX_MODEL_BYTES = 200 * 1024 * 1024
/** Base URL GLTFLoader resolves external buffer/texture references against. */
const GLTF_BASE = 'dsh-3d-model/'

const EN = {
  'title': '3D model',
  'loading': 'Loading 3D model…',
  'reading': 'Reading model…',
  'assets': 'Loading model assets…',
  'error': 'Could not open this 3D model',
  'error.tooLarge': 'This model is larger than the 200 MB preview limit.',
  'error.unsupported': 'This file is not a supported 3D model. Use glTF/GLB, FBX, OBJ, STL or PLY.',
  'error.empty': 'This file is empty.',
  'error.compressed': 'This glTF uses a compression extension that is not bundled; export an uncompressed glTF/GLB.',
  'error.noSession': 'This preview cannot read the selected file.',
  'noClips': 'No animation clips in this model.',
  'play': 'Play',
  'pause': 'Pause',
  'clip': 'Animation clip',
  'speed': 'Speed',
  'loop': 'Loop',
  'timeline': 'Animation timeline',
  'reset': 'Reset view',
  'grid': 'Grid',
  'wireframe': 'Wireframe',
  'rotate': 'Auto-rotate',
  'hint': 'Drag to orbit · scroll to zoom',
  'meshes': '{count} meshes',
  'triangles': '{count} triangles',
}

const ZH = {
  'title': '3D 模型',
  'loading': '正在加载 3D 模型…',
  'reading': '正在读取模型…',
  'assets': '正在加载模型资源…',
  'error': '无法打开该 3D 模型',
  'error.tooLarge': '模型超过 200 MB 的预览上限。',
  'error.unsupported': '该文件不是受支持的 3D 模型，请使用 glTF/GLB、FBX、OBJ、STL 或 PLY。',
  'error.empty': '该文件为空。',
  'error.compressed': '该 glTF 使用了未内置的压缩扩展，请导出未压缩的 glTF/GLB。',
  'error.noSession': '当前预览无法读取所选文件。',
  'noClips': '该模型没有动作片段。',
  'play': '播放',
  'pause': '暂停',
  'clip': '动作片段',
  'speed': '速度',
  'loop': '循环',
  'timeline': '动作时间轴',
  'reset': '重置视角',
  'grid': '网格',
  'wireframe': '线框',
  'rotate': '自动旋转',
  'hint': '拖拽旋转 · 滚轮缩放',
  'meshes': '{count} 个网格',
  'triangles': '{count} 个三角面',
}

const CSS = `
.d3v-root { container-type:inline-size; position:relative; display:flex; flex-direction:column; height:100%; min-height:0; overflow:hidden; background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); }
.d3v-stage { position:relative; flex:1 1 auto; min-height:0; overflow:hidden; background:radial-gradient(circle at 50% 36%, color-mix(in srgb, var(--dsw-alias-bg-layer-2) 90%, transparent) 0%, transparent 64%), var(--dsw-alias-bg-layer-1); }
.d3v-canvas { position:absolute; inset:0; }
.d3v-canvas canvas { display:block; width:100%; height:100%; }
.d3v-top { position:absolute; top:10px; left:10px; right:10px; z-index:2; display:flex; align-items:center; gap:6px; pointer-events:none; }
.d3v-top > * { pointer-events:auto; }
.d3v-chip { display:inline-flex; align-items:center; gap:5px; height:24px; padding:0 8px; border:1px solid var(--dsw-alias-border-l1); border-radius:999px; background:color-mix(in srgb, var(--dsw-alias-bg-overlay) 88%, transparent); color:var(--dsw-alias-label-secondary); font-size:11px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; backdrop-filter:blur(8px); }
.d3v-chip.accent { color:var(--dsw-alias-brand-primary); }
.d3v-tools { margin-left:auto; display:flex; gap:2px; padding:3px; border:1px solid var(--dsw-alias-border-l1); border-radius:9px; background:color-mix(in srgb, var(--dsw-alias-bg-overlay) 90%, transparent); box-shadow:0 4px 16px rgba(0,0,0,.10); backdrop-filter:blur(10px); flex:0 0 auto; }
.d3v-tool { display:inline-flex; align-items:center; justify-content:center; width:27px; height:27px; border:0; border-radius:6px; background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer; }
.d3v-tool:hover { background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); }
.d3v-tool[aria-pressed="true"] { background:color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent); color:var(--dsw-alias-brand-primary); }
.d3v-tool:focus-visible, .d3v-play:focus-visible, .d3v-select:focus-visible, .d3v-scrub:focus-visible, .d3v-toggle:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:1px; }
.d3v-loading, .d3v-error { position:absolute; inset:0; z-index:3; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:10px; padding:24px; text-align:center; background:color-mix(in srgb, var(--dsw-alias-bg-base) 78%, transparent); backdrop-filter:blur(2px); }
.d3v-spinner { width:26px; height:26px; border-radius:50%; border:2.5px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent); border-top-color:var(--dsw-alias-brand-primary); animation:d3v-spin .8s linear infinite; }
@keyframes d3v-spin { to { transform:rotate(360deg); } }
.d3v-loading-text { font-size:12px; color:var(--dsw-alias-label-secondary); }
.d3v-progress { width:min(220px, 70%); height:4px; border-radius:999px; background:var(--dsw-alias-bg-layer-2); overflow:hidden; }
.d3v-progress > span { display:block; height:100%; background:var(--dsw-alias-brand-primary); transition:width .15s linear; }
.d3v-error-icon { color:var(--dsw-alias-state-error-primary); }
.d3v-error-title { font-size:14px; font-weight:600; }
.d3v-error-message { max-width:520px; font-size:12px; line-height:18px; color:var(--dsw-alias-label-secondary); word-break:break-word; }
.d3v-transport { position:absolute; left:10px; right:10px; bottom:10px; z-index:2; display:flex; flex-direction:column; gap:7px; padding:9px 10px; border:1px solid var(--dsw-alias-border-l1); border-radius:11px; background:color-mix(in srgb, var(--dsw-alias-bg-overlay) 91%, transparent); box-shadow:0 8px 28px rgba(0,0,0,.14); backdrop-filter:blur(14px); }
.d3v-row { display:flex; align-items:center; gap:7px; min-width:0; }
.d3v-play { display:inline-flex; align-items:center; justify-content:center; width:30px; height:30px; border:0; border-radius:7px; background:var(--dsw-alias-brand-primary); color:#fff; cursor:pointer; flex:0 0 auto; }
.d3v-scrub { flex:1 1 auto; min-width:30px; accent-color:var(--dsw-alias-brand-primary); cursor:pointer; }
.d3v-time { flex:0 0 auto; min-width:78px; text-align:right; font-size:11px; color:var(--dsw-alias-label-secondary); font-variant-numeric:tabular-nums; }
.d3v-label { flex:0 0 auto; font-size:11px; color:var(--dsw-alias-label-secondary); }
.d3v-select { height:27px; max-width:170px; min-width:0; padding:0 6px; border:1px solid var(--dsw-alias-border-l1); border-radius:6px; background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); font:inherit; font-size:11.5px; }
.d3v-spacer { flex:1 1 auto; }
.d3v-toggle { display:inline-flex; align-items:center; gap:6px; border:0; background:transparent; padding:0; color:var(--dsw-alias-label-secondary); font:inherit; font-size:11.5px; cursor:pointer; flex:0 0 auto; }
.d3v-toggle[aria-pressed="true"] { color:var(--dsw-alias-label-primary); }
.d3v-switch { position:relative; width:26px; height:15px; border-radius:999px; background:var(--dsw-alias-border-l2); flex:0 0 auto; transition:background .15s ease; }
.d3v-switch::after { content:""; position:absolute; top:2px; left:2px; width:11px; height:11px; border-radius:50%; background:var(--dsw-alias-bg-base); transition:transform .15s ease; }
.d3v-toggle[aria-pressed="true"] .d3v-switch { background:var(--dsw-alias-brand-primary); }
.d3v-toggle[aria-pressed="true"] .d3v-switch::after { transform:translateX(11px); }
.d3v-hint { position:absolute; left:10px; bottom:10px; z-index:1; padding:4px 8px; border-radius:6px; background:color-mix(in srgb, var(--dsw-alias-bg-overlay) 82%, transparent); color:var(--dsw-alias-label-secondary); font-size:10.5px; pointer-events:none; }
.d3v-note { position:absolute; left:10px; right:10px; bottom:10px; z-index:2; padding:7px 10px; border:1px solid var(--dsw-alias-border-l1); border-radius:8px; background:color-mix(in srgb, var(--dsw-alias-bg-overlay) 88%, transparent); color:var(--dsw-alias-label-secondary); font-size:11.5px; text-align:center; }
@container (max-width: 560px) {
  .d3v-narrow { display:none; }
  .d3v-time { min-width:62px; font-size:10.5px; }
  .d3v-select { max-width:118px; }
  .d3v-transport { left:8px; right:8px; bottom:8px; padding:7px 8px; }
  .d3v-top { left:8px; right:8px; top:8px; }
}
@container (max-width: 380px) {
  .d3v-select { max-width:132px; }
  .d3v-time { min-width:54px; }
}
`

/** Format bytes for compact labels. */
function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/** Seconds as m:ss. */
function formatClock(seconds) {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0
  const minutes = Math.floor(safe / 60)
  const rest = safe - minutes * 60
  return `${minutes}:${rest < 10 ? '0' : ''}${rest.toFixed(1)}`
}

/** Lowercase suffix of a path without query/fragment. */
function extensionOf(path) {
  const clean = String(path ?? '').split('?')[0].split('#')[0]
  const base = clean.slice(clean.lastIndexOf('/') + 1)
  const dot = base.lastIndexOf('.')
  return dot <= 0 ? '' : base.slice(dot + 1).toLowerCase()
}

/** Join class names. */
function cx(...values) {
  return values.filter(Boolean).join(' ')
}

/** Parse `dsh-resource://file/session/<id>/<path>`. */
function parseFileAddress(address) {
  const prefix = 'dsh-resource://file/'
  if (typeof address !== 'string' || !address.startsWith(prefix)) return undefined
  const body = address.slice(prefix.length).split(/[?#]/)[0]
  const parts = body.split('/')
  const scope = parts.shift()
  if (scope !== 'session') return undefined
  const id = parts.shift()
  if (id === undefined || id === '' || parts.length === 0) return undefined
  try {
    return { sessionId: decodeURIComponent(id), path: parts.map(decodeURIComponent).join('/') }
  } catch {
    return undefined
  }
}

/** Media type for a texture/buffer asset. */
function mimeOf(path) {
  switch (extensionOf(path)) {
    case 'png': return 'image/png'
    case 'jpg':
    case 'jpeg': return 'image/jpeg'
    case 'webp': return 'image/webp'
    case 'gif': return 'image/gif'
    case 'bmp': return 'image/bmp'
    case 'ktx2': return 'image/ktx2'
    case 'ktx': return 'image/ktx'
    case 'hdr': return 'image/vnd.radiance'
    case 'exr': return 'image/x-exr'
    case 'gltf': return 'model/gltf+json'
    case 'glb': return 'model/gltf-binary'
    default: return 'application/octet-stream'
  }
}

/** Concatenate Uint8Array chunks. */
function concatBytes(parts, total) {
  const result = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    result.set(part, offset)
    offset += part.length
  }
  return result
}

/**
 * Unwrap one Remote call result.
 * @param result - Remote envelope or a plain value.
 */
function unwrapRemote(result) {
  if (result !== null && typeof result === 'object' && typeof result.ok === 'boolean') {
    if (result.ok) return result.value
    const error = new Error(result.error?.message ?? result.error?.code ?? 'remote call failed')
    error.code = result.error?.code
    throw error
  }
  return result
}

/**
 * Read a complete workspace file in windows.
 * @param readBytes - workspaceFiles.readBytes bound to this Session.
 * @param path - file path.
 * @param baseFile - optional base file for a relative path.
 * @param signal - cancellation.
 * @param progress - fraction of complete bytes read.
 * @returns complete bytes and the version last reported by the Host.
 */
async function readAllBytes(readBytes, path, baseFile, signal, progress) {
  const parts = []
  let offset = 0
  let total = 0
  let version
  let eof = false
  while (!eof) {
    const options = { range: { offset, length: CHUNK_BYTES } }
    if (baseFile !== undefined) options.baseFile = baseFile
    const chunk = await readBytes(path, options, signal)
    if (chunk === undefined || chunk === null) throw new Error('the Host returned no bytes')
    const data = chunk.data instanceof Uint8Array ? chunk.data : new Uint8Array(chunk.data)
    if (typeof chunk.bytes === 'number') total = chunk.bytes
    version = chunk.version
    if (data.length > 0) parts.push(data)
    offset += data.length
    eof = chunk.eof === true || data.length === 0
    if (total > MAX_MODEL_BYTES) throw new Error('__too_large__')
    progress?.(total > 0 ? Math.min(1, offset / total) : 0.5)
    if (offset > MAX_MODEL_BYTES) throw new Error('__too_large__')
  }
  const size = total > 0 ? total : offset
  return { bytes: concatBytes(parts, size), version }
}

/** Parse the JSON chunk of a GLB. */
function parseGlbJson(bytes) {
  if (bytes.byteLength < 20) return undefined
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (view.getUint32(0, true) !== 0x46546c67) return undefined
  let offset = 12
  while (offset + 8 <= bytes.byteLength) {
    const length = view.getUint32(offset, true)
    const type = view.getUint32(offset + 4, true)
    offset += 8
    if (type === 0x4e4f534a) {
      const end = Math.min(offset + length, bytes.byteLength)
      return JSON.parse(new TextDecoder().decode(bytes.subarray(offset, end)))
    }
    offset += length
  }
  return undefined
}

/** Read the glTF JSON document from GLB or .gltf bytes. */
function gltfJsonOf(bytes, format) {
  return format === 'glb'
    ? parseGlbJson(bytes)
    : JSON.parse(new TextDecoder().decode(bytes))
}

/** External buffers/images a glTF references. */
function externalUrisOf(json) {
  const uris = new Set()
  for (const item of [...(Array.isArray(json?.buffers) ? json.buffers : []), ...(Array.isArray(json?.images) ? json.images : [])]) {
    const uri = item?.uri
    if (typeof uri !== 'string' || uri === '') continue
    if (/^(data:|https?:|blob:|\/\/)/i.test(uri)) continue
    uris.add(uri)
  }
  return [...uris]
}

/** Dispose all geometry, material and texture resources reachable from an object. */
function disposeObject(root) {
  root.traverse((object) => {
    if (object.geometry?.dispose) object.geometry.dispose()
    const list = Array.isArray(object.material) ? object.material : object.material ? [object.material] : []
    for (const material of list) {
      if (!material) continue
      for (const value of Object.values(material)) {
        if (value?.isTexture) value.dispose()
      }
      material.dispose?.()
    }
  })
}

/** Compute scene statistics. */
function collectStats(root) {
  const stats = { meshes: 0, vertices: 0, triangles: 0, nodes: 0, materials: 0, textures: 0, bones: 0 }
  const materials = new Set()
  const textures = new Set()
  root.traverse((object) => {
    stats.nodes += 1
    if (object.isBone) stats.bones += 1
    if (!object.isMesh) return
    stats.meshes += 1
    const geometry = object.geometry
    const count = geometry?.attributes?.position?.count ?? 0
    stats.vertices += count
    stats.triangles += geometry?.index !== null && geometry?.index !== undefined
      ? Math.floor(geometry.index.count / 3)
      : Math.floor(count / 3)
    const list = Array.isArray(object.material) ? object.material : object.material ? [object.material] : []
    for (const material of list) {
      if (material === undefined || material === null || materials.has(material.uuid)) continue
      materials.add(material.uuid)
      for (const value of Object.values(material)) {
        if (value?.isTexture && !textures.has(value.uuid)) textures.add(value.uuid)
      }
    }
  })
  stats.materials = materials.size
  stats.textures = textures.size
  return stats
}

/**
 * Build the plugin face.
 * @param {object} React - React runtime from the module loader.
 */
export function createPlugin(React) {
  const { useCallback, useEffect, useRef, useState } = React

  /** Inline icon set. */
  function Icon({ name, size = 15 }) {
    const common = {
      width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
      stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round',
      'aria-hidden': true,
    }
    switch (name) {
      case 'play':
        return <svg {...common} fill="currentColor" stroke="none"><path d="M8 5.5v13l10-6.5z" /></svg>
      case 'pause':
        return <svg {...common} fill="currentColor" stroke="none"><rect x="6.5" y="5" width="4" height="14" rx="1" /><rect x="13.5" y="5" width="4" height="14" rx="1" /></svg>
      case 'reset':
        return <svg {...common}><path d="M4 10a8 8 0 1 1 2.3 7.2" /><path d="M4 4v6h6" /></svg>
      case 'grid':
        return <svg {...common}><path d="M3.5 3.5h17v17h-17zM9.1 3.5v17M14.9 3.5v17M3.5 9.1h17M3.5 14.9h17" /></svg>
      case 'wireframe':
        return <svg {...common}><path d="M12 2.8 21 7.4v9.2L12 21.2 3 16.6V7.4z" /><path d="M3 7.4l9 4.6 9-4.6M12 12v9.2M7.5 4.9l9 4.6M16.5 4.9l-9 4.6" /></svg>
      case 'rotate':
        return <svg {...common}><path d="M20 8.5A8 8 0 1 0 21 14" /><path d="M20 3.5v5h-5" /></svg>
      case 'warning':
        return <svg {...common}><path d="M12 3 2.8 20h18.4z" /><path d="M12 9v5M12 17.2v.1" /></svg>
      case 'cube':
        return <svg {...common}><path d="M12 2.8 21 7.4v9.2L12 21.2 3 16.6V7.4z" /><path d="M3 7.4l9 4.6 9-4.6M12 12v9.2" /></svg>
      default:
        return <svg {...common}><circle cx="12" cy="12" r="8" /></svg>
    }
  }

  /** Render one model document. */
  function ModelBody(props) {
    const t = useCallback((key, values) => {
      const raw = typeof props.t === 'function' ? props.t(key) : key
      let text = typeof raw === 'string' && raw !== key ? raw : (EN[key] ?? key)
      for (const [name, value] of Object.entries(values ?? {})) text = text.replaceAll(`{${name}}`, String(value))
      return text
    }, [props.t])

    const address = props.resourceAddress ?? props.useTabInfo?.().tab?.contentId
    const revision = props.content?.revision
    const file = parseFileAddress(address)
    const readRef = useRef(props.readWorkspaceBytes)
    readRef.current = props.readWorkspaceBytes
    const contentRef = useRef(props.content)
    contentRef.current = props.content

    const mountRef = useRef(null)
    const apiRef = useRef(null)
    const [status, setStatus] = useState('loading')
    const [phase, setPhase] = useState('reading')
    const [progress, setProgress] = useState(0)
    const [error, setError] = useState('')
    const [stats, setStats] = useState(null)
    const [format, setFormat] = useState('')
    const [size, setSize] = useState(0)
    const [clips, setClips] = useState([])
    const [activeClip, setActiveClip] = useState('')
    const [playing, setPlaying] = useState(true)
    const [time, setTime] = useState(0)
    const [duration, setDuration] = useState(0)
    const [speed, setSpeed] = useState(1)
    const [loop, setLoop] = useState(true)
    const [grid, setGrid] = useState(true)
    const [wireframe, setWireframe] = useState(false)
    const [autoRotate, setAutoRotate] = useState(false)

    useEffect(() => {
      if (file === undefined || mountRef.current === null) return undefined
      const controller = new AbortController()
      const { signal } = controller
      let disposed = false
      let frame = 0
      let mixer = null
      let action = null
      let clipMap = new Map()
      let model = null
      let gridHelper = null
      let shadowPlane = null
      const externalUrls = []

      setStatus('loading')
      setPhase('reading')
      setProgress(0)
      setError('')
      setStats(null)
      setClips([])
      setActiveClip('')
      setPlaying(true)
      setTime(0)
      setDuration(0)
      setFormat(extensionOf(file.path).toUpperCase())
      setSize(0)

      const mount = mountRef.current
      const scene = new THREE.Scene()
      const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 10000)
      camera.position.set(3.4, 2.4, 4.6)
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.02
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = THREE.PCFSoftShadowMap
      renderer.domElement.setAttribute('aria-label', '3D model viewport')
      renderer.domElement.setAttribute('role', 'img')
      mount.appendChild(renderer.domElement)

      const controls = new OrbitControls(camera, renderer.domElement)
      controls.enableDamping = true
      controls.dampingFactor = 0.075
      controls.screenSpacePanning = true
      controls.autoRotateSpeed = 1.2

      scene.add(new THREE.HemisphereLight(0xffffff, 0x2a3140, 2.1))
      const keyLight = new THREE.DirectionalLight(0xffffff, 2.9)
      keyLight.position.set(5, 9, 6)
      keyLight.castShadow = true
      keyLight.shadow.mapSize.set(2048, 2048)
      keyLight.shadow.bias = -0.0004
      keyLight.shadow.normalBias = 0.02
      scene.add(keyLight)
      const fillLight = new THREE.DirectionalLight(0x9bb8ff, 0.85)
      fillLight.position.set(-7, 4, -5)
      scene.add(fillLight)
      const rimLight = new THREE.DirectionalLight(0xffd6a8, 0.55)
      rimLight.position.set(0, 5, -9)
      scene.add(rimLight)

      gridHelper = new THREE.GridHelper(10, 20, 0x7d8794, 0x424b57)
      gridHelper.material.transparent = true
      gridHelper.material.opacity = 0.42
      gridHelper.material.depthWrite = false
      scene.add(gridHelper)
      shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.ShadowMaterial({ opacity: 0.18 }))
      shadowPlane.rotation.x = -Math.PI / 2
      shadowPlane.position.y = 0.001
      shadowPlane.receiveShadow = true
      scene.add(shadowPlane)

      const resize = () => {
        const width = Math.max(1, mount.clientWidth)
        const height = Math.max(1, mount.clientHeight)
        renderer.setSize(width, height, false)
        camera.aspect = width / height
        camera.updateProjectionMatrix()
      }
      const observer = new ResizeObserver(resize)
      observer.observe(mount)
      resize()

      const fit = (root) => {
        const box = new THREE.Box3().setFromObject(root)
        if (box.isEmpty()) return
        const size3 = box.getSize(new THREE.Vector3())
        const center = box.getCenter(new THREE.Vector3())
        root.position.x -= center.x
        root.position.z -= center.z
        root.position.y -= box.min.y
        const maxDim = Math.max(size3.x, size3.y, size3.z, 0.001)
        const radius = 0.5 * Math.sqrt(size3.x * size3.x + size3.y * size3.y + size3.z * size3.z)
        const vertical = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5))
        const horizontal = vertical * Math.max(0.25, camera.aspect)
        const distance = (radius / Math.min(vertical, horizontal)) * 1.5
        const direction = new THREE.Vector3(0.72, 0.48, 1).normalize()
        camera.near = Math.max(0.0005, maxDim / 2000)
        camera.far = Math.max(200, maxDim * 140)
        controls.target.set(0, size3.y * 0.45, 0)
        camera.position.copy(controls.target).addScaledVector(direction, distance)
        camera.updateProjectionMatrix()
        controls.minDistance = maxDim * 0.02
        controls.maxDistance = maxDim * 20
        controls.update()
        gridHelper.scale.setScalar(Math.max(0.35, maxDim / 4))
        shadowPlane.scale.setScalar(Math.max(0.35, maxDim / 4))
        keyLight.shadow.camera.left = -maxDim * 3
        keyLight.shadow.camera.right = maxDim * 3
        keyLight.shadow.camera.top = maxDim * 3
        keyLight.shadow.camera.bottom = -maxDim * 3
        keyLight.shadow.camera.near = 0.1
        keyLight.shadow.camera.far = maxDim * 30
        keyLight.shadow.camera.updateProjectionMatrix()
      }

      const clock = new THREE.Clock()
      const playingRef = { value: true }
      const speedRef = { value: 1 }
      let lastUi = 0

      const animate = (now) => {
        if (disposed) return
        frame = requestAnimationFrame(animate)
        const delta = Math.min(clock.getDelta(), 0.1)
        if (mixer !== null && action !== null && playingRef.value) {
          mixer.update(delta * Math.max(0.05, speedRef.value))
          if (action.loop === THREE.LoopOnce && action.time >= action.getClip().duration - 0.001) {
            playingRef.value = false
            setPlaying(false)
            action.paused = true
          }
        }
        controls.update()
        renderer.render(scene, camera)
        if (now - lastUi > 90 && action !== null) {
          lastUi = now
          setTime(Math.min(action.time, action.getClip().duration))
        }
      }
      frame = requestAnimationFrame(animate)

      const stopAction = () => {
        if (action !== null) {
          action.stop()
          action = null
        }
      }

      const makeAction = (name, autoplay) => {
        const clip = clipMap.get(name)
        if (clip === undefined || mixer === null) return null
        stopAction()
        action = mixer.clipAction(clip)
        action.setLoop(loopRef.value ? THREE.LoopRepeat : THREE.LoopOnce, Infinity)
        action.clampWhenFinished = !loopRef.value
        action.enabled = true
        action.paused = !autoplay
        action.play()
        setActiveClip(name)
        setDuration(clip.duration)
        setTime(0)
        return action
      }
      const loopRef = { value: true }

      const finish = (root, animations) => {
        if (disposed) {
          disposeObject(root)
          return
        }
        model = root
        root.traverse((object) => {
          if (!object.isMesh) return
          object.castShadow = true
          object.receiveShadow = true
          if (wireframeRef.value) {
            const list = Array.isArray(object.material) ? object.material : [object.material]
            for (const material of list) {
              if (material && 'wireframe' in material) material.wireframe = true
            }
          }
        })
        scene.add(root)
        fit(root)
        const usable = (animations ?? []).filter((clip) => clip !== null && typeof clip === 'object' && Array.isArray(clip.tracks) && clip.tracks.length > 0)
        // Keep every clip. Some exporters emit several clips with the same
        // (or no) name; keying by name alone would silently hide the rest.
        clipMap = new Map()
        const usedNames = new Map()
        for (const [index, clip] of usable.entries()) {
          const base = clip.name?.trim() || `Animation ${index + 1}`
          const seen = (usedNames.get(base) ?? 0) + 1
          usedNames.set(base, seen)
          const name = seen === 1 ? base : `${base} (${seen})`
          clipMap.set(name, clip)
        }
        setClips([...clipMap.entries()].map(([name, clip]) => ({ name, duration: clip.duration })))
        if (usable.length > 0) {
          mixer = new THREE.AnimationMixer(root)
          const first = [...clipMap.keys()][0]
          makeAction(first, true)
          setPlaying(true)
        } else {
          setPlaying(false)
        }
        try {
          const computed = collectStats(root)
          setStats(computed)
        } catch {
          setStats(null)
        }
        setProgress(1)
        setStatus('ready')
      }
      const wireframeRef = { value: false }

      const fail = (cause) => {
        if (disposed) return
        const raw = cause instanceof Error ? cause.message : String(cause)
        if (raw === '__too_large__') {
          setError(t('error.tooLarge'))
        } else if (/DRACOLoader|KTX2Loader|MeshoptDecoder|KHR_draco_mesh_compression|KHR_texture_basisu|EXT_meshopt_compression/i.test(raw)) {
          setError(`${raw} ${t('error.compressed')}`)
        } else {
          setError(raw || t('error'))
        }
        setStatus('error')
      }

      const loadModel = async () => {
        const { bytes, version } = await readAllBytes(readRef.current, file.path, undefined, signal, (fraction) => {
          if (!disposed) setProgress(fraction * 0.35)
        })
        if (disposed) return
        setSize(bytes.byteLength)
        contentRef.current?.loaded?.(version)
        if (bytes.byteLength === 0) throw new Error(t('error.empty'))
        const ext = extensionOf(file.path)
        setProgress(0.4)

        if (ext === 'glb' || ext === 'gltf') {
          const json = gltfJsonOf(bytes, ext)
          const uris = externalUrisOf(json)
          const manager = new THREE.LoadingManager()
          if (uris.length > 0) {
            setPhase('assets')
            let done = 0
            const map = new Map()
            for (const uri of uris) {
              if (disposed) return
              const { bytes: asset } = await readAllBytes(readRef.current, uri, file.path, signal, (fraction) => {
                if (!disposed) setProgress(0.4 + ((done + fraction) / uris.length) * 0.35)
              })
              const url = URL.createObjectURL(new Blob([asset], { type: mimeOf(uri) }))
              externalUrls.push(url)
              map.set(uri, url)
              try { map.set(decodeURIComponent(uri), url) } catch { /* malformed escape */ }
              done += 1
            }
            manager.setURLModifier((url) => {
              const relative = url.startsWith(GLTF_BASE) ? url.slice(GLTF_BASE.length) : url
              let decoded = relative
              try { decoded = decodeURIComponent(relative) } catch { /* keep raw */ }
              return map.get(relative) ?? map.get(decoded) ?? url
            })
          }
          setPhase('reading')
          const loader = new GLTFLoader(manager)
          await new Promise((resolve, reject) => {
            const onLoad = (gltf) => {
              try { finish(gltf.scene, gltf.animations); resolve() } catch (cause) { reject(cause) }
            }
            if (ext === 'glb') {
              const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
              loader.parse(copy, GLTF_BASE, onLoad, reject)
            } else {
              loader.parse(new TextDecoder().decode(bytes), GLTF_BASE, onLoad, reject)
            }
          })
          return
        }

        setPhase('reading')
        const modelUrl = URL.createObjectURL(new Blob([bytes], { type: mimeOf(file.path) }))
        externalUrls.push(modelUrl)
        const onLoad = (root, animations) => {
          try { finish(root, animations) } catch (cause) { fail(cause) }
        }
        if (ext === 'fbx') {
          new FBXLoader().load(modelUrl, (object) => onLoad(object, object.animations), undefined, fail)
        } else if (ext === 'obj') {
          new OBJLoader().load(modelUrl, (object) => onLoad(object, []), undefined, fail)
        } else if (ext === 'stl') {
          new STLLoader().load(modelUrl, (geometry) => {
            geometry.computeVertexNormals()
            onLoad(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xb8c2cf, roughness: 0.52, metalness: 0.22 })), [])
          }, undefined, fail)
        } else if (ext === 'ply') {
          new PLYLoader().load(modelUrl, (geometry) => {
            geometry.computeVertexNormals()
            onLoad(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
              vertexColors: Boolean(geometry.attributes.color),
              color: geometry.attributes.color ? 0xffffff : 0xb8c2cf,
              roughness: 0.55,
              metalness: 0.15,
            })), [])
          }, undefined, fail)
        } else {
          fail(new Error(t('error.unsupported')))
        }
      }

      const api = {
        toggle() {
          const next = !playingRef.value
          playingRef.value = next
          if (action !== null) action.paused = !next
          setPlaying(next)
        },
        seek(value) {
          if (action === null) return
          const clamped = Math.max(0, Math.min(action.getClip().duration, value))
          action.time = clamped
          mixer?.update(0)
          setTime(clamped)
        },
        selectClip(name) {
          if (!clipMap.has(name)) return
          makeAction(name, playingRef.value)
          setTime(0)
        },
        setSpeed(value) {
          speedRef.value = value
          setSpeed(value)
        },
        setLoop(value) {
          loopRef.value = value
          if (action !== null) {
            action.setLoop(value ? THREE.LoopRepeat : THREE.LoopOnce, Infinity)
            action.clampWhenFinished = !value
          }
          setLoop(value)
        },
        setGrid(value) {
          gridHelper.visible = value
          shadowPlane.visible = value
          setGrid(value)
        },
        setWireframe(value) {
          wireframeRef.value = value
          if (model !== null) {
            model.traverse((object) => {
              if (!object.isMesh) return
              const list = Array.isArray(object.material) ? object.material : [object.material]
              for (const material of list) {
                if (material && 'wireframe' in material) material.wireframe = value
              }
            })
          }
          setWireframe(value)
        },
        setAutoRotate(value) {
          controls.autoRotate = value
          setAutoRotate(value)
        },
        resetView() {
          if (model === null) return
          const box = new THREE.Box3().setFromObject(model)
          if (box.isEmpty()) return
          const size3 = box.getSize(new THREE.Vector3())
          const maxDim = Math.max(size3.x, size3.y, size3.z, 0.001)
          const radius = 0.5 * Math.sqrt(size3.x * size3.x + size3.y * size3.y + size3.z * size3.z)
          const vertical = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5))
          const horizontal = vertical * Math.max(0.25, camera.aspect)
          const distance = (radius / Math.min(vertical, horizontal)) * 1.5
          const direction = new THREE.Vector3(0.72, 0.48, 1).normalize()
          controls.target.set(0, size3.y * 0.45, 0)
          camera.position.copy(controls.target).addScaledVector(direction, distance)
          controls.update()
        },
        dispose() {
          disposed = true
          if (frame !== 0) cancelAnimationFrame(frame)
          observer.disconnect()
          controls.dispose()
          stopAction()
          mixer?.stopAllAction()
          if (model !== null) {
            scene.remove(model)
            disposeObject(model)
            model = null
          }
          gridHelper.geometry.dispose()
          gridHelper.material.dispose()
          shadowPlane.geometry.dispose()
          shadowPlane.material.dispose()
          for (const url of externalUrls) URL.revokeObjectURL(url)
          apiRef.current = null
          renderer.dispose()
          renderer.domElement.remove()
        },
      }
      apiRef.current = api
      api.setGrid(gridRef.value)
      api.setAutoRotate(rotateRef.value)
      if (wireframeRef.value) api.setWireframe(true)

      loadModel().catch((cause) => {
        if (signal.aborted || disposed) return
        if (cause?.name === 'AbortError') return
        fail(cause)
        contentRef.current?.failed?.()
      })

      return () => {
        controller.abort()
        apiRef.current = null
        api.dispose()
      }
    }, [address, revision])

    const gridRef = useRef(grid)
    gridRef.current = grid
    const rotateRef = useRef(autoRotate)
    rotateRef.current = autoRotate

    const disabled = status !== 'ready'
    const formatLabel = format || extensionOf(file?.path ?? '').toUpperCase()
    const showTransport = status === 'ready' && clips.length > 0
    const showNoClips = status === 'ready' && clips.length === 0

    if (file === undefined) {
      return (
        <div className="d3v-root">
          <style>{CSS}</style>
          <div className="d3v-error">
            <div className="d3v-error-icon"><Icon name="warning" size={30} /></div>
            <div className="d3v-error-title">{t('error')}</div>
            <div className="d3v-error-message">{t('error.noSession')}</div>
          </div>
        </div>
      )
    }

    return (
      <div className="d3v-root">
        <style>{CSS}</style>
        <div className="d3v-stage">
          <div ref={mountRef} className="d3v-canvas" />
          <div className="d3v-top">
            <span className="d3v-chip accent"><Icon name="cube" size={11} />{formatLabel}</span>
            {stats !== null && (
              <span className="d3v-chip d3v-narrow">
                {t('meshes', { count: stats.meshes })} · {t('triangles', { count: stats.triangles.toLocaleString() })}
              </span>
            )}
            <div className="d3v-tools">
              <button type="button" className="d3v-tool" title={t('reset')} aria-label={t('reset')} onClick={() => apiRef.current?.resetView()} disabled={disabled}><Icon name="reset" /></button>
              <button type="button" className="d3v-tool" title={t('grid')} aria-label={t('grid')} aria-pressed={grid} onClick={() => apiRef.current?.setGrid(!grid)}><Icon name="grid" /></button>
              <button type="button" className="d3v-tool" title={t('wireframe')} aria-label={t('wireframe')} aria-pressed={wireframe} onClick={() => apiRef.current?.setWireframe(!wireframe)}><Icon name="wireframe" /></button>
              <button type="button" className="d3v-tool" title={t('rotate')} aria-label={t('rotate')} aria-pressed={autoRotate} onClick={() => apiRef.current?.setAutoRotate(!autoRotate)}><Icon name="rotate" /></button>
            </div>
          </div>

          {status === 'loading' && (
            <div className="d3v-loading">
              <div className="d3v-spinner" />
              <div className="d3v-loading-text">{t(phase === 'assets' ? 'assets' : 'reading')}</div>
              {phase === 'assets' && size > 0 && <div className="d3v-loading-text">{formatBytes(size)}</div>}
              <div className="d3v-progress"><span style={{ width: `${Math.round(progress * 100)}%` }} /></div>
            </div>
          )}

          {status === 'error' && (
            <div className="d3v-error">
              <div className="d3v-error-icon"><Icon name="warning" size={30} /></div>
              <div className="d3v-error-title">{t('error')}</div>
              <div className="d3v-error-message">{error}</div>
            </div>
          )}

          {showTransport && (
            <div className="d3v-transport">
              <div className="d3v-row">
                <button type="button" className="d3v-play" onClick={() => apiRef.current?.toggle()} aria-label={playing ? t('pause') : t('play')} title={playing ? t('pause') : t('play')}>
                  <Icon name={playing ? 'pause' : 'play'} size={16} />
                </button>
                <input
                  className="d3v-scrub"
                  type="range"
                  min="0"
                  max={Math.max(duration, 0.001)}
                  step="0.001"
                  value={Math.min(time, duration)}
                  aria-label={t('timeline')}
                  onChange={(event) => apiRef.current?.seek(Number(event.target.value))}
                />
                <span className="d3v-time">{formatClock(time)} / {formatClock(duration)}</span>
              </div>
              <div className="d3v-row">
                <label className="d3v-label d3v-narrow" htmlFor="d3v-clip">{t('clip')}</label>
                <select id="d3v-clip" className="d3v-select" value={activeClip} onChange={(event) => apiRef.current?.selectClip(event.target.value)}>
                  {clips.map((clip) => <option key={clip.name} value={clip.name}>{clip.name}</option>)}
                </select>
                <span className="d3v-spacer" />
                <label className="d3v-label d3v-narrow" htmlFor="d3v-speed">{t('speed')}</label>
                <select id="d3v-speed" className="d3v-select" style={{ maxWidth: '70px' }} value={String(speed)} onChange={(event) => apiRef.current?.setSpeed(Number(event.target.value))}>
                  <option value="0.25">0.25×</option>
                  <option value="0.5">0.5×</option>
                  <option value="1">1×</option>
                  <option value="1.5">1.5×</option>
                  <option value="2">2×</option>
                </select>
                <button type="button" className="d3v-toggle" aria-pressed={loop} onClick={() => apiRef.current?.setLoop(!loop)}>
                  <span className="d3v-narrow">{t('loop')}</span>
                  <span className="d3v-switch" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {showNoClips && <div className="d3v-note">{t('noClips')}</div>}
        </div>
      </div>
    )
  }

  return {
    inject: ['slots', 'locale', 'documentPreviews', 'remote', 'remote.workspaceFiles'],
    apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { en: EN, zh: ZH }), 'dsh-3d-inspector: dictionaries')
      ctx.effect(() => ctx.documentPreviews.register({
        id: MODEL_ID,
        extensions: EXTENSIONS,
        binaryExtensions: EXTENSIONS,
        priority: 'extension',
        title: () => ctx.locale.bind(NS)('title'),
        loading: 'renderer',
        wrap: false,
      }), 'dsh-3d-inspector: preview metadata')
      ctx.effect(() => ctx.slots.inject('sidebar.right.tab.document', () => ctx.slots.register({
        name: 'sidebar.right.tab.document',
        key: MODEL_ID,
        locale: NS,
        inject: (sessionId) => ({
          readWorkspaceBytes: async (path, options, signal) => unwrapRemote(await ctx.remote.workspaceFiles.readBytes(sessionId, path, options, signal)),
        }),
      }, ModelBody)), 'dsh-3d-inspector: preview body')
    },
  }
}

export { EN, ZH }
