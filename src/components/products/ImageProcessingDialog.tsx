import { useState, useEffect, useRef, useCallback } from 'react'
import { Loader2, Crop, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { getPresets, processImages } from '@/api/productsApi'
import { toast } from 'sonner'
import type { ProcessingPreset } from '@/types'

interface CropArea {
  x: number
  y: number
  width: number
  height: number
}

interface ImageCropState {
  url: string
  crop: CropArea | null
  isCropping: boolean
}

interface Props {
  open: boolean
  onClose: () => void
  productId: string
  variantId: string
  imageUrls: string[]
  onProcessed: () => void
}

export default function ImageProcessingDialog({
  open, onClose, productId, variantId, imageUrls, onProcessed,
}: Props) {
  const [presets, setPresets] = useState<ProcessingPreset[]>([])
  const [selectedPresetId, setSelectedPresetId] = useState<string>('')
  const [images, setImages] = useState<ImageCropState[]>([])
  const [processing, setProcessing] = useState(false)
  const [activeCropIndex, setActiveCropIndex] = useState<number | null>(null)

  useEffect(() => {
    if (!open) return
    getPresets().then(res => {
      setPresets(res.data)
      if (res.data.length > 0) setSelectedPresetId(res.data[0].id)
    })
    setImages(imageUrls.map(url => ({ url, crop: null, isCropping: false })))
  }, [open, imageUrls])

  const handleProcess = async () => {
    if (!selectedPresetId) {
      toast.error('Виберіть пресет')
      return
    }
    setProcessing(true)
    try {
      const items = images.map(img => ({
        url: img.url,
        ...(img.crop ? {
          cropX: Math.round(img.crop.x),
          cropY: Math.round(img.crop.y),
          cropWidth: Math.round(img.crop.width),
          cropHeight: Math.round(img.crop.height),
        } : {}),
      }))
      await processImages(productId, variantId, selectedPresetId, items)
      toast.success(`Оброблено ${images.length} фото`)
      onProcessed()
      onClose()
    } catch {
      toast.error('Помилка обробки')
    } finally {
      setProcessing(false)
    }
  }

  const toggleCrop = (index: number) => {
    if (activeCropIndex === index) {
      setActiveCropIndex(null)
    } else {
      setActiveCropIndex(index)
    }
  }

  const resetCrop = (index: number) => {
    setImages(prev => prev.map((img, i) => i === index ? { ...img, crop: null } : img))
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Обробка зображень ({images.length})</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Пресет</Label>
            <Select value={selectedPresetId} onValueChange={setSelectedPresetId}>
              <SelectTrigger>
                <SelectValue placeholder="Виберіть пресет" />
              </SelectTrigger>
              <SelectContent>
                {presets.map(p => (
                  <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {images.map((img, index) => (
              <div key={img.url} className="border border-border rounded-lg overflow-hidden">
                <div className="relative">
                  <CropableImage
                    url={img.url}
                    crop={img.crop}
                    isActive={activeCropIndex === index}
                    onCropChange={(crop) =>
                      setImages(prev => prev.map((im, i) => i === index ? { ...im, crop } : im))
                    }
                  />
                </div>
                <div className="flex items-center gap-1 p-2 bg-muted/50">
                  <Button
                    type="button"
                    variant={activeCropIndex === index ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => toggleCrop(index)}
                  >
                    <Crop size={13} className="mr-1" />
                    Crop
                  </Button>
                  {img.crop && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => resetCrop(index)}>
                      <RotateCcw size={13} className="mr-1" />
                      Скинути
                    </Button>
                  )}
                  {img.crop && (
                    <span className="text-xs text-muted-foreground ml-auto">
                      {Math.round(img.crop.width)}×{Math.round(img.crop.height)}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={processing}>
            Скасувати
          </Button>
          <Button onClick={handleProcess} disabled={processing || !selectedPresetId}>
            {processing && <Loader2 size={14} className="mr-1 animate-spin" />}
            Обробити
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function CropableImage({
  url, crop, isActive, onCropChange,
}: {
  url: string
  crop: CropArea | null
  isActive: boolean
  onCropChange: (crop: CropArea) => void
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [imgSize, setImgSize] = useState({ width: 0, height: 0 })
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 })
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null)
  const [currentCrop, setCurrentCrop] = useState<CropArea | null>(null)

  const scale = naturalSize.width > 0 ? imgSize.width / naturalSize.width : 1

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget
    setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight })
    setImgSize({ width: img.clientWidth, height: img.clientHeight })
  }

  const getRelativePos = useCallback((e: React.MouseEvent) => {
    if (!containerRef.current) return { x: 0, y: 0 }
    const rect = containerRef.current.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(e.clientX - rect.left, imgSize.width)),
      y: Math.max(0, Math.min(e.clientY - rect.top, imgSize.height)),
    }
  }, [imgSize])

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!isActive) return
    e.preventDefault()
    setDragStart(getRelativePos(e))
    setCurrentCrop(null)
  }

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragStart || !isActive) return
    const pos = getRelativePos(e)
    setCurrentCrop({
      x: Math.min(dragStart.x, pos.x),
      y: Math.min(dragStart.y, pos.y),
      width: Math.abs(pos.x - dragStart.x),
      height: Math.abs(pos.y - dragStart.y),
    })
  }

  const handleMouseUp = () => {
    if (!dragStart || !currentCrop || !isActive) {
      setDragStart(null)
      return
    }
    if (currentCrop.width > 10 && currentCrop.height > 10) {
      onCropChange({
        x: currentCrop.x / scale,
        y: currentCrop.y / scale,
        width: currentCrop.width / scale,
        height: currentCrop.height / scale,
      })
    }
    setDragStart(null)
    setCurrentCrop(null)
  }

  const displayCrop = currentCrop ?? (crop ? {
    x: crop.x * scale,
    y: crop.y * scale,
    width: crop.width * scale,
    height: crop.height * scale,
  } : null)

  return (
    <div
      ref={containerRef}
      className={`relative select-none ${isActive ? 'cursor-crosshair' : ''}`}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      <img
        src={url}
        alt=""
        className="w-full h-auto block"
        onLoad={handleImageLoad}
        draggable={false}
      />
      {displayCrop && displayCrop.width > 0 && (
        <>
          <div className="absolute inset-0 bg-black/40 pointer-events-none" />
          <div
            className="absolute border-2 border-white pointer-events-none"
            style={{
              left: displayCrop.x,
              top: displayCrop.y,
              width: displayCrop.width,
              height: displayCrop.height,
              boxShadow: '0 0 0 9999px rgba(0,0,0,0)',
              background: `url(${url})`,
              backgroundPosition: `-${displayCrop.x}px -${displayCrop.y}px`,
              backgroundSize: `${imgSize.width}px ${imgSize.height}px`,
            }}
          />
        </>
      )}
    </div>
  )
}
