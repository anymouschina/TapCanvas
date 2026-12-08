import { describe, expect, it } from 'vitest'
import { OBJECT_STORAGE_PUBLIC_BASES } from '../../../config/objectStorageAssets'
import { buildImageDeliveryUrl } from './imageUrlTransform'

const TOS_BASE = OBJECT_STORAGE_PUBLIC_BASES.tos
const TOS_IMAGE = `${TOS_BASE}/gen/images/example.png`

describe('buildImageDeliveryUrl', () => {
  it('builds a bounded WebP variant with EXIF auto-orient for a TOS image', () => {
    const output = new URL(buildImageDeliveryUrl(TOS_IMAGE, { width: 512 }))

    expect(output.origin + output.pathname).toBe(TOS_IMAGE)
    expect(output.searchParams.get('x-tos-process')).toBe('image/auto-orient,1/resize,w_512,m_lfit/format,webp')
  })

  it('keeps focused-original requests unchanged', () => {
    expect(buildImageDeliveryUrl(TOS_IMAGE)).toBe(TOS_IMAGE)
  })

  it('does not invent transform contracts for R2 or third-party hosts', () => {
    const r2Image = `${OBJECT_STORAGE_PUBLIC_BASES.r2}/gen/images/example.png`
    const thirdPartyImage = 'https://images.example.com/example.png'

    expect(buildImageDeliveryUrl(r2Image, { width: 512 })).toBe(r2Image)
    expect(buildImageDeliveryUrl(thirdPartyImage, { width: 512 })).toBe(thirdPartyImage)
  })

  it('preserves existing query parameters and does not stack TOS transforms', () => {
    const first = buildImageDeliveryUrl(`${TOS_IMAGE}?version=2`, { width: 1024 })
    const second = buildImageDeliveryUrl(first, { width: 512 })
    const output = new URL(second)

    expect(output.searchParams.get('version')).toBe('2')
    expect(output.searchParams.getAll('x-tos-process')).toEqual(['image/auto-orient,1/resize,w_1024,m_lfit/format,webp'])
  })

  it('unwraps historical Cloudflare variants before applying the TOS contract', () => {
    const legacy = `${TOS_BASE}/cdn-cgi/image/width=512/gen/images/example.png`
    const output = new URL(buildImageDeliveryUrl(legacy, { width: 512 }))

    expect(output.pathname).toBe('/gen/images/example.png')
    expect(output.searchParams.get('x-tos-process')).toBe('image/auto-orient,1/resize,w_512,m_lfit/format,webp')
  })

  it('leaves animated and vector formats untouched', () => {
    expect(buildImageDeliveryUrl(TOS_IMAGE.replace('.png', '.gif'), { width: 512 }))
      .toBe(TOS_IMAGE.replace('.png', '.gif'))
    expect(buildImageDeliveryUrl(TOS_IMAGE.replace('.png', '.svg'), { width: 512 }))
      .toBe(TOS_IMAGE.replace('.png', '.svg'))
  })

  it('builds the same bounded WebP variant for Aliyun OSS images', () => {
    const ossImage = 'https://xiangyuhuabu.oss-accelerate.aliyuncs.com/new-api/image/2a/example.png'
    const regional = 'https://bucket.oss-cn-hangzhou.aliyuncs.com/gen/example.jpg'

    expect(new URL(buildImageDeliveryUrl(ossImage, { width: 512 })).searchParams.get('x-oss-process'))
      .toBe('image/auto-orient,1/resize,w_512,m_lfit/format,webp')
    expect(new URL(buildImageDeliveryUrl(regional, { width: 750 })).searchParams.get('x-oss-process'))
      .toBe('image/auto-orient,1/resize,w_750,m_lfit/format,webp')
    expect(buildImageDeliveryUrl(ossImage)).toBe(ossImage)
  })

  it('never rewrites a signed OSS URL or stacks OSS transforms', () => {
    const signed = 'https://bucket.oss-cn-hangzhou.aliyuncs.com/gen/example.png?OSSAccessKeyId=k&Expires=1&Signature=s'
    const v4 = 'https://bucket.oss-cn-hangzhou.aliyuncs.com/gen/example.png?x-oss-signature=s&x-oss-credential=c'
    expect(buildImageDeliveryUrl(signed, { width: 512 })).toBe(signed)
    expect(buildImageDeliveryUrl(v4, { width: 512 })).toBe(v4)

    const first = buildImageDeliveryUrl('https://bucket.oss-cn-hangzhou.aliyuncs.com/gen/example.png', { width: 1024 })
    expect(new URL(buildImageDeliveryUrl(first, { width: 512 })).searchParams.getAll('x-oss-process'))
      .toEqual(['image/auto-orient,1/resize,w_1024,m_lfit/format,webp'])
  })
})
