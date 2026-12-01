/**
 * 本地 Q 版化预览（纯前端，不依赖任何服务）
 *
 * 用途：在「图片 Q 版化 Key」还没填之前，先让页面有个看得见的效果。
 * 页面上会明确标注「本地预览」，它不会被当成 AI 结果，也不会替代真实接口。
 */

function loadBitmap(source: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(source)
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(source)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('图片读取失败'))
    }
    image.src = url
  })
}

function sizeOf(image: ImageBitmap | HTMLImageElement) {
  if (image instanceof HTMLImageElement) {
    return { width: image.naturalWidth, height: image.naturalHeight }
  }
  return { width: image.width, height: image.height }
}

function createCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('当前浏览器不支持 Canvas')
  return { canvas, context }
}

/** 中心裁切正方形，人物/宠物主体偏上时更好看 */
function cropSquare(width: number, height: number) {
  const side = Math.min(width, height)
  const x = (width - side) / 2
  const y = Math.min(height - side, (height - side) * 0.6)
  return { x, y, side }
}

/** 平涂：按色阶量化，模拟手办上色的色块感；带轻微抖动避免出现硬边色带 */
function posterize(data: Uint8ClampedArray, levels: number) {
  const step = 255 / (levels - 1)
  for (let i = 0; i < data.length; i += 4) {
    const dither = (Math.random() - 0.5) * step * 0.35
    data[i] = Math.min(255, Math.max(0, Math.round((data[i] + dither) / step) * step))
    data[i + 1] = Math.min(255, Math.max(0, Math.round((data[i + 1] + dither) / step) * step))
    data[i + 2] = Math.min(255, Math.max(0, Math.round((data[i + 2] + dither) / step) * step))
  }
}

/** 左上主光 + 轻微暗角，接近手办棚拍的布光 */
function studioLight(data: Uint8ClampedArray, width: number, height: number) {
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const nx = x / width
      const ny = y / height
      // 左上柔和主光
      const key = Math.pow(Math.max(0, 1 - Math.hypot(nx - 0.28, ny - 0.2) / 1.05), 2) * 20
      // 四周轻压，突出主体
      const edge = Math.max(0, Math.hypot(nx - 0.5, ny - 0.5) - 0.34) * 26
      const light = key - edge
      const offset = (y * width + x) * 4
      data[offset] = Math.min(255, Math.max(0, data[offset] + light))
      data[offset + 1] = Math.min(255, Math.max(0, data[offset + 1] + light * 0.97))
      data[offset + 2] = Math.min(255, Math.max(0, data[offset + 2] + light * 0.92))
    }
  }
}

/**
 * 生成 Q 版预览图，返回 dataURL。
 * @param source 用户上传的原图
 * @param size 输出边长（像素）
 */
export async function createLocalQstyle(source: Blob, size = 720): Promise<string> {
  const image = await loadBitmap(source)
  const { width, height } = sizeOf(image)
  if (!width || !height) throw new Error('图片尺寸异常')

  const { x, y, side } = cropSquare(width, height)

  // 先缩到小尺寸并轻微模糊，抹掉照片细节，只保留大色块
  const small = Math.min(220, Math.max(110, Math.round(size / 3.2)))
  const { canvas: baseCanvas, context: baseContext } = createCanvas(small, small)
  baseContext.imageSmoothingEnabled = true
  baseContext.imageSmoothingQuality = 'high'
  baseContext.filter = 'saturate(1.18) brightness(1.07) contrast(1.02) blur(1.2px)'
  baseContext.drawImage(image, x, y, side, side, 0, 0, small, small)

  const pixels = baseContext.getImageData(0, 0, small, small)
  posterize(pixels.data, 14)
  studioLight(pixels.data, small, small)
  baseContext.putImageData(pixels, 0, 0)

  // 再放大到输出尺寸，得到柔和的色块边缘
  const { canvas, context } = createCanvas(size, size)
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  context.filter = 'saturate(1.06) contrast(1.04)'
  context.drawImage(baseCanvas, 0, 0, small, small, 0, 0, size, size)

  if (image instanceof HTMLImageElement) {
    image.removeAttribute('src')
  } else {
    image.close()
  }

  return canvas.toDataURL('image/png')
}
