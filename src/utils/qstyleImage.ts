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

/** 平涂：按色阶量化，模拟手办上色的色块感 */
function posterize(data: Uint8ClampedArray, levels: number) {
  const step = 255 / (levels - 1)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.round(data[i] / step) * step
    data[i + 1] = Math.round(data[i + 1] / step) * step
    data[i + 2] = Math.round(data[i + 2] / step) * step
  }
}

/** 中间提亮 + 四周压暗，做出棚拍柔光，弱化照片背景 */
function studioGlow(data: Uint8ClampedArray, width: number, height: number) {
  const half = width / 2
  const centerX = width / 2
  const centerY = height / 2
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const dx = (x - centerX) / half
      const dy = (y - centerY) / half
      const distance = Math.min(1, Math.sqrt(dx * dx + dy * dy))
      const light = Math.pow(1 - distance, 1.6) * 26 - distance * 8
      const offset = (y * width + x) * 4
      data[offset] = Math.min(255, Math.max(0, data[offset] + light * 1.05))
      data[offset + 1] = Math.min(255, Math.max(0, data[offset + 1] + light))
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
  const small = Math.min(200, Math.max(96, Math.round(size / 3.6)))
  const { canvas: baseCanvas, context: baseContext } = createCanvas(small, small)
  baseContext.imageSmoothingEnabled = true
  baseContext.imageSmoothingQuality = 'high'
  baseContext.filter = 'saturate(1.42) contrast(1.06) brightness(1.05) blur(1.1px)'
  baseContext.drawImage(image, x, y, side, side, 0, 0, small, small)

  const pixels = baseContext.getImageData(0, 0, small, small)
  posterize(pixels.data, 6)
  studioGlow(pixels.data, small, small)
  baseContext.putImageData(pixels, 0, 0)

  // 再放大到输出尺寸，得到柔和的色块边缘
  const { canvas, context } = createCanvas(size, size)
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  context.filter = 'saturate(1.08) contrast(1.02)'
  context.drawImage(baseCanvas, 0, 0, small, small, 0, 0, size, size)

  if (image instanceof HTMLImageElement) {
    image.removeAttribute('src')
  } else {
    image.close()
  }

  return canvas.toDataURL('image/png')
}
