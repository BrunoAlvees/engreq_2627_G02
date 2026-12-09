import { useState } from 'react'
import { ApiError } from '../shared/apiError.ts'
import { api } from './api.ts'

// US1 photo (Bruno, 09/12): the producer takes it with the phone or picks a file. The image is made smaller here
// (at most 1600 px, JPEG) before it is sent, so a 5 MB phone photo becomes a few hundred kB. The form gets the
// photo's address in a hidden "photoUrl" field.
const MAX_SIDE = 1600

async function shrink(file: File): Promise<Blob> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new ApiError('INVALID_PHOTO', 'not an image the browser can read')
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
  if (!blob) throw new ApiError('INVALID_PHOTO', 'the image could not be converted')
  return blob
}

export default function PhotoField(props: {
  label: string
  hint: string
  uploading: string
  alt: string
  defaultUrl?: string
  onError: (e: unknown) => void
}) {
  const [url, setUrl] = useState(props.defaultUrl ?? '')
  const [busy, setBusy] = useState(false)
  const [broken, setBroken] = useState('') // an old address that no longer loads shows no picture

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    try {
      const photo = await api.uploadPhoto(await shrink(file))
      setUrl(photo.url)
    } catch (e) {
      props.onError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="ui-field cat-photo">
      <span>{props.label}</span>
      <div className="cat-photo-row">
        {url && url !== broken && <img src={url} alt={props.alt} onError={() => setBroken(url)} />}
        <input
          className="ui-input"
          type="file"
          accept="image/*"
          aria-label={props.label}
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
      </div>
      <small className="cat-hint">{busy ? props.uploading : props.hint}</small>
      <input type="hidden" name="photoUrl" value={url} />
    </div>
  )
}
