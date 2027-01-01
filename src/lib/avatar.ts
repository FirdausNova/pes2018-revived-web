import { clearToast, toast } from './toast'

const t = (en:string,id:string) => document.documentElement.lang==='id' ? id : en
const max = 1024*1024
const errors:Record<string,string> = {
  GIF_REQUIRES_ADMIN:t('Only admins can upload GIFs. Choose a PNG or JPG.','Hanya admin yang bisa mengunggah GIF. Pilih PNG atau JPG.'),
  INVALID_IMAGE:t('Cannot read this image. Try another file.','Gambar tidak bisa dibaca. Coba berkas lain.'),
  INVALID_DIMENSIONS:t('Each side of a GIF must be 16–512 pixels.','Setiap sisi GIF harus berukuran 16–512 piksel.'),
  TOO_MANY_FRAMES:t('GIFs can have up to 60 frames.','GIF maksimal 60 frame.'),
  PAYLOAD_TOO_LARGE:t('Use a GIF up to 2 MiB or a processed photo up to 1 MiB.','Ukuran maksimal GIF 2 MiB atau foto setelah diproses 1 MiB.'),
  UNSUPPORTED_MEDIA_TYPE:t('Choose a PNG or JPG. Admins can also use GIF.','Pilih PNG atau JPG. Admin juga bisa menggunakan GIF.'),
  NOT_FOUND:t('Photo not found. Refresh your profile.','Foto tidak ditemukan. Muat ulang profil.'),
  INVALID_PARAM:t('Photo request rejected. Refresh and try again.','Permintaan foto ditolak. Muat ulang dan coba lagi.')
}
export function avatarError(code:string) {
  return Object.hasOwn(errors,code) ? errors[code] : undefined
}

async function prepare(file:File, admin:boolean):Promise<Blob> {
  const bytes = new Uint8Array(await file.slice(0,10).arrayBuffer())
  const starts = (...prefix:number[]) => prefix.every((v,i)=>bytes[i]===v)
  if (/^GIF8[79]a/.test(String.fromCharCode(...bytes))) {
    if (!admin) throw new Error('GIF_REQUIRES_ADMIN')
    if (file.size>2*max) throw new Error('PAYLOAD_TOO_LARGE')
    const header = new DataView(bytes.buffer)
    const sides = [header.getUint16(6,true),header.getUint16(8,true)]
    if (sides.some(n=>n<16 || n>512)) throw new Error('INVALID_DIMENSIONS')
    // Keep animation and original bytes. The server validates the frame count.
    return file.slice(0,file.size,'image/gif')
  }
  const png = starts(137,80,78,71,13,10,26,10)
  if (!png && !starts(255,216,255)) throw new Error('UNSUPPORTED_MEDIA_TYPE')
  const bitmap = await createImageBitmap(file,{imageOrientation:'from-image'})
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  try {
    const ctx = canvas.getContext('2d')!
    const {width,height} = bitmap
    const side = Math.min(width,height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap,(width-side)/2,(height-side)/2,side,side,0,0,512,512)
  } finally { bitmap.close() }
  const encode = (type:string)=>new Promise<Blob>((resolve,reject)=>
    canvas.toBlob(blob=>blob ? resolve(blob) : reject(new Error('INVALID_IMAGE')),type,0.92))
  let photo = await encode(png ? 'image/png' : 'image/jpeg')
  if (photo.size>max) {
    const ctx = canvas.getContext('2d')!
    ctx.globalCompositeOperation = 'destination-over'
    ctx.fillStyle = '#09151f'
    ctx.fillRect(0,0,512,512)
    photo = await encode('image/jpeg')
  }
  if (photo.size>max) throw new Error('PAYLOAD_TOO_LARGE')
  return photo
}

type Options = {
  base:URL
  admin:boolean
  url:unknown
  save:(photo?:Blob)=>Promise<string|null>
  report:(error:unknown)=>void
}

export function mountAvatar({base,admin,url,save,report}:Options) {
  const root = document.querySelector<HTMLElement>('#avatar')!
  const dialog = root.querySelector('dialog')!
  const card = root.querySelector<HTMLImageElement>('#avatar-open img')!
  const image = dialog.querySelector('img')!
  const open = root.querySelector<HTMLButtonElement>('#avatar-open')!
  const edit = document.getElementById('edit-avatar')!
  const close = root.querySelector<HTMLButtonElement>('#avatar-close')!
  const notification = document.getElementById('toast')!
  const input = root.querySelector('input')!
  const pick = root.querySelector<HTMLButtonElement>('#avatar-pick')!
  const upload = root.querySelector<HTMLButtonElement>('#avatar-save')!
  const cancel = root.querySelector<HTMLButtonElement>('#avatar-cancel')!
  const remove = root.querySelector<HTMLButtonElement>('#avatar-delete')!
  const status = root.querySelector<HTMLElement>('#avatar-status')!
  const asset = (path:unknown)=>typeof path==='string' && /^\/api\/web\/v1\/assets\/avatar\/[a-f0-9]{32}\.(png|jpg|gif)$/.test(path)
    ? new URL(path,base.origin).href : ''
  let saved = asset(url)
  let pending:Blob|undefined
  let preview = ''
  let disposed = false
  root.hidden = false
  root.querySelector<HTMLElement>('#avatar-gif')!.hidden = !admin
  pick.setAttribute('aria-describedby',admin ? 'avatar-info avatar-gif' : 'avatar-info')
  input.accept = admin ? 'image/png,image/jpeg,image/gif' : 'image/png,image/jpeg'

  function busy(value:boolean) {
    for (const button of [pick,upload,cancel,remove,close]) button.disabled=value
    status.textContent = value ? t('Processing...','Memproses...') : ''
  }
  function render(photo?:Blob) {
    if (preview) URL.revokeObjectURL(preview)
    pending = photo
    preview = photo ? URL.createObjectURL(photo) : ''
    card.hidden = !saved
    if (saved) card.src = saved
    else card.removeAttribute('src')
    const src = preview || saved
    image.hidden = !src
    if (src) image.src = src
    else image.removeAttribute('src')
    pick.hidden = !!photo
    remove.hidden = !saved || !!photo
    cancel.hidden = upload.hidden = !photo
    busy(false)
    if (photo) status.textContent = t('Preview · Not uploaded yet','Pratinjau · Belum diunggah')
  }
  card.onerror = ()=>{ card.hidden = true }
  image.onerror = ()=>{
    image.hidden = true
    status.textContent = t('Photo could not be displayed.','Foto tidak bisa ditampilkan.')
  }
  render()
  // A modal dialog makes the rest of the document inert, including the global alert.
  function dismiss() {
    clearToast()
    document.body.insertBefore(notification,document.querySelector('main'))
    dialog.close()
    render()
  }
  open.onclick = edit.onclick = ()=>{
    clearToast()
    dialog.append(notification)
    dialog.showModal()
    pick.focus()
  }
  close.onclick = dismiss
  dialog.oncancel = event=>{
    event.preventDefault()
    if (!close.disabled) dismiss()
  }
  pick.onclick = ()=>input.click()
  input.onchange = async ()=>{
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    clearToast()
    busy(true)
    try {
      const photo = await prepare(file,admin)
      if (disposed) return
      render(photo)
      upload.focus({preventScroll:true})
    } catch (error) {
      if (disposed) return
      busy(false)
      toast((error instanceof Error && avatarError(error.message)) || errors.INVALID_IMAGE)
    }
  }
  cancel.onclick = ()=>{ render(); pick.focus({preventScroll:true}) }
  async function update(photo?:Blob) {
    clearToast()
    busy(true)
    try {
      const path = await save(photo)
      if (disposed) return
      saved = asset(path)
      dismiss()
      toast(photo ? t('Profile picture updated.','Foto profil diperbarui.') : t('Profile picture removed.','Foto profil dihapus.'),{kind:'success'})
    } catch (error) {
      if (disposed) return
      busy(false)
      if (photo) status.textContent = t('Preview · Not uploaded yet','Pratinjau · Belum diunggah')
      report(error)
    }
  }
  upload.onclick = ()=>{ if (pending) void update(pending) }
  remove.onclick = ()=>{
    if (window.confirm(t('Remove your profile picture?','Hapus foto profil kamu?'))) void update()
  }
  return ()=>{
    disposed = true
    if (dialog.open) dismiss()
    open.onclick = edit.onclick = close.onclick = dialog.oncancel = card.onerror = null
    image.onerror = input.onchange = pick.onclick = cancel.onclick = upload.onclick = remove.onclick = null
    root.hidden = true
    saved = ''
    render()
  }
}
