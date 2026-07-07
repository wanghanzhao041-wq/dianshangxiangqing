import cors from 'cors'
import dotenv from 'dotenv'
import express from 'express'
import OpenAI, { toFile } from 'openai'
import { ProxyAgent, setGlobalDispatcher } from 'undici'

dotenv.config()

const app = express()
const port = process.env.PORT || 8787
const openAiEnabled = process.env.OPENAI_ENABLED === 'true'
const proxyUrl = process.env.HTTPS_PROXY || process.env.HTTP_PROXY

if (proxyUrl) {
  setGlobalDispatcher(new ProxyAgent(proxyUrl))
}

const client =
  openAiEnabled && process.env.OPENAI_API_KEY
    ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 600000, maxRetries: 1 })
    : null

app.use(cors())
app.use(express.json({ limit: '20mb' }))

app.post('/api/analyze-image', async (req, res) => {
  const { image, productName = '' } = req.body ?? {}

  if (!client || !image) {
    return res.json(buildImageAnalysisFallback(productName))
  }

  try {
    const completion = await client.chat.completions.create(
      {
        model: process.env.OPENAI_VISION_MODEL || 'gpt-4.1-mini',
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'You analyze product photos for Chinese ecommerce. Focus on the main visible product in the image. Ignore stale form text, browser UI text, watermarks, and old product names if they conflict with the visual product. Return strict JSON with productName, sellingPoints, audience, price. sellingPoints should be a Chinese comma-separated string with 4-6 concise benefits.',
          },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: `Analyze this image for ecommerce listing copy. The existing product name is only a weak hint and may be wrong: ${productName || 'unknown'}. If the image shows a different product, identify the product from the image and overwrite the hint.`,
              },
              {
                type: 'image_url',
                image_url: { url: image },
              },
            ],
          },
        ],
      },
      { timeout: 20000 },
    )

    const content = completion.choices[0]?.message?.content
    const parsed = content ? JSON.parse(content) : buildImageAnalysisFallback(productName)
    res.json(normalizeAnalysis(parsed, productName))
  } catch (error) {
    console.error(error)
    res.json(buildImageAnalysisFallback(productName))
  }
})

app.post('/api/generate', async (req, res) => {
  const { productName, sellingPoints, audience, price, assetType, tone } = req.body ?? {}

  if (!client) {
    return res.json(buildCreativeFallback({ productName, sellingPoints, audience, price, assetType, tone }))
  }

  try {
    const completion = await client.chat.completions.create(
      {
        model: process.env.OPENAI_TEXT_MODEL || 'gpt-4.1-mini',
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'You are an expert Chinese ecommerce creative director. Return strict JSON with headline, subheadline, bullets array, and prompt. Keep Chinese ad copy concise and conversion focused.',
          },
          {
            role: 'user',
            content: JSON.stringify({
              productName,
              sellingPoints,
              audience,
              price,
              assetType,
              tone,
              instruction:
                'Generate Chinese ecommerce ad copy and an English image prompt. Leave clean areas for Chinese text and product placement.',
            }),
          },
        ],
      },
      { timeout: 20000 },
    )

    const content = completion.choices[0]?.message?.content
    const parsed = content ? JSON.parse(content) : buildCreativeFallback(req.body)
    res.json(normalizeCreative(parsed, req.body))
  } catch (error) {
    console.error(error)
    res.json(buildCreativeFallback({ productName, sellingPoints, audience, price, assetType, tone }))
  }
})

app.post('/api/generate-artwork', async (req, res) => {
  const {
    image,
    sceneImage = '',
    productName = '',
    sellingPoints = '',
    audience = '',
    price = '',
    assetType = '详情长图',
    tone = '高级简约',
    customPrompt = '',
    targetWidth = 1080,
    targetHeight = 1440,
    quality = process.env.OPENAI_IMAGE_QUALITY || 'high',
  } = req.body ?? {}

  if (!client || !image) {
    return res.status(400).json({ message: 'OpenAI image API is not configured or image is missing.' })
  }

  try {
    const prompt =
      customPrompt ||
      [
        `Create a premium Chinese ecommerce ${assetType} image for this product.`,
        `Product: ${productName}.`,
        `Selling points: ${sellingPoints}.`,
        `Audience: ${audience}.`,
        `Price or offer: ${price}.`,
        `Visual style: ${tone}.`,
        `Target platform export size: ${targetWidth}x${targetHeight}.`,
        'Use the uploaded product as the main subject and preserve its shape/material as much as possible.',
        'Use a complete commercial ecommerce composition with clear visual hierarchy, polished lighting, realistic product details, clean background/scene, and generous negative space.',
        'Important: do not render readable text, Chinese characters, fake logos, dense typography, or UI labels. The app will add crisp Chinese copy as a separate export layer.',
        'Keep each page visually clear for mobile ecommerce upload.',
      ].join('\n')
    const finalPrompt = sceneImage
      ? [
          'You are editing with two reference images.',
          'The first image is the site/scene photo and must remain the main environment.',
          'The second image is the product/object to insert into the site photo.',
          'Place the product naturally into the site with correct perspective, scale, contact shadows, reflections, and lighting.',
          prompt,
        ].join('\n')
      : prompt

    const file = await dataUrlToFile(image, 'product')
    const sceneFile = sceneImage ? await dataUrlToFile(sceneImage, 'scene') : null
    const size = chooseOpenAIImageSize(Number(targetWidth), Number(targetHeight))
    const result = await client.images.edit(
      {
        model: process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2',
        image: sceneFile ? [sceneFile, file] : file,
        prompt: finalPrompt,
        size,
        quality: sanitizeImageQuality(quality),
        output_format: 'jpeg',
      },
      { timeout: 600000 },
    )

    const b64 = result.data?.[0]?.b64_json
    if (!b64) throw new Error('No image returned from OpenAI.')

    res.json({
      imageUrl: `data:image/jpeg;base64,${b64}`,
      revisedPrompt: result.data?.[0]?.revised_prompt || finalPrompt,
      usedPrompt: finalPrompt,
      modelSize: size,
      targetWidth: Number(targetWidth),
      targetHeight: Number(targetHeight),
    })
  } catch (error) {
    console.error(error)
    res.status(500).json({
      message: 'Image generation failed.',
      detail: error?.message || 'Unknown OpenAI image generation error.',
    })
  }
})

app.listen(port, () => {
  console.log(`AI ecommerce studio API running at http://localhost:${port}`)
  console.log(`OpenAI enabled: ${openAiEnabled && Boolean(process.env.OPENAI_API_KEY)}`)
  console.log(`Proxy enabled: ${Boolean(proxyUrl)}`)
})

function normalizeAnalysis(parsed, productName) {
  return {
    productName: String(parsed.productName || productName || ''),
    sellingPoints: String(parsed.sellingPoints || '外观精致、使用方便、适合日常场景、提升生活质感'),
    audience: String(parsed.audience || '电商用户、礼品用户、品质生活人群'),
    price: String(parsed.price || '¥99'),
  }
}

function normalizeCreative(parsed, source) {
  const fallback = buildCreativeFallback(source)
  return {
    headline: String(parsed.headline || fallback.headline),
    subheadline: String(parsed.subheadline || fallback.subheadline),
    bullets: Array.isArray(parsed.bullets) ? parsed.bullets.slice(0, 4).map(String) : fallback.bullets,
    prompt: String(parsed.prompt || fallback.prompt),
  }
}

function buildImageAnalysisFallback(productName = '') {
  const name = productName || '商品'
  return {
    productName: name,
    sellingPoints: '外观精致、摆放有质感、适合礼品场景、提升空间氛围',
    audience: '家居装饰用户、礼品用户、品质生活人群',
    price: '¥99',
  }
}

function buildCreativeFallback({
  productName = '商品',
  sellingPoints = '',
  audience = '目标用户',
  price = '',
  assetType = '宣传图',
  tone = '高级简约',
} = {}) {
  const bullets = String(sellingPoints)
    .split(/[、,，]/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 4)

  return {
    headline: `${productName}，让好卖点一眼看见`,
    subheadline: `${tone}风格${assetType}方案，面向${audience}，突出${price || '核心利益点'}。`,
    bullets: bullets.length ? bullets : ['核心卖点清晰', '画面质感升级', '适配多平台', '提升点击转化'],
    prompt: `Create a polished ecommerce ${assetType} for ${productName}. Style: ${tone}. Audience: ${audience}. Selling points: ${sellingPoints}. Use premium lighting, strong product focus, clean composition, and reserved space for Chinese typography.`,
  }
}

async function dataUrlToFile(dataUrl, name = 'product') {
  const match = String(dataUrl).match(/^data:([^;]+);base64,(.+)$/)
  if (!match) throw new Error('Invalid image data URL.')
  const mimeType = match[1]
  const buffer = Buffer.from(match[2], 'base64')
  const extension = mimeType.includes('png') ? 'png' : 'jpg'
  return toFile(buffer, `${name}.${extension}`, { type: mimeType })
}

function chooseOpenAIImageSize(width, height) {
  const ratio = width / height
  if (ratio > 1.15) return '1536x1024'
  if (ratio < 0.85) return '1024x1536'
  return '1024x1024'
}

function sanitizeImageQuality(value) {
  return ['low', 'medium', 'high'].includes(value) ? value : 'high'
}
