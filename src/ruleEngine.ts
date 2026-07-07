export type RecommendationInput = {
  outputType: string
  platformId: string
  industryId: string
  productInfo: Record<string, string>
  uploadedAssets: {
    productImage: boolean
    sceneImage: boolean
    detailImages?: boolean
    packagingImage?: boolean
  }
  selectedQuality: string
  selectedDetailPackage: string
  variants: number
  estimatedCreditCost: number
}

export type RecommendationReport = {
  platformName: string
  outputTypeName: string
  industryName: string
  recommendedTemplate: string
  recommendedTemplateName: string
  fallbackTemplate: string
  recommendedDetailPackage: 'basic8' | 'standard12' | 'premium16'
  recommendedQuality: string
  suitabilityScore: number
  assetCompletenessScore: number
  missingFields: string[]
  missingAssets: string[]
  riskWarnings: string[]
  blockedReasons: string[]
  notRecommendedTemplates: string[]
  estimatedCreditCost: number
  advice: string
}

type AnyRule = Record<string, unknown>

const ruleModules = import.meta.glob('../rules/**/*.json', { eager: true, import: 'default' }) as Record<string, AnyRule>

const fieldLabels: Record<string, string> = {
  productName: '商品名称',
  sellingPoints: '核心卖点',
  productMaterial: '材质',
  productSize: '尺寸/规格',
  audience: '目标人群',
  price: '价格/利益点',
  surfaceCraft: '表面工艺',
  installMethod: '安装方式',
  deliveryMethod: '发货/运输方式',
  afterSalesPolicy: '售后政策',
}

const outputTypeMap: Record<string, string> = {
  detail: 'detail_page',
  main: 'main_image',
  poster: 'marketing_poster',
  social: 'marketing_poster',
  render: 'render_image',
  placement: 'scene_composite',
}

const platformMap: Record<string, string> = {
  'taobao-detail': 'taobao',
  'tmall-detail': 'taobao',
  'taobao-main': 'taobao',
  'jd-main': '1688',
  'poster-34': 'taobao',
  xhs: 'xiaohongshu',
  douyin: 'douyin',
  'render-43': 'taobao',
  'render-169': 'taobao',
  'placement-43': 'taobao',
  'placement-169': 'taobao',
}

const industryMap: Record<string, string> = {
  apparel: 'clothing',
  electronics: 'electronics',
  beauty: 'beauty',
  food: 'food',
  furniture: 'furniture',
  sculpture: 'sculpture',
  tools: 'tools',
  daily_goods: 'daily_goods',
  maternal: 'maternal',
  car_products: 'car_products',
  general: 'daily_goods',
}

function rulesFrom(folder: string) {
  return Object.entries(ruleModules)
    .filter(([path]) => path.includes(`/rules/${folder}/`) || path.includes(`\\rules\\${folder}\\`))
    .map(([, rule]) => rule)
}

function findRule(folder: string, key: string, value: string) {
  return rulesFrom(folder).find((rule) => rule[key] === value)
}

function asStringArray(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

function getRuleName(rule: AnyRule | undefined, fallback: string) {
  return String(rule?.name || rule?.platform_name || rule?.industry_name || fallback)
}

function labelFields(fields: string[]) {
  return fields.map((field) => fieldLabels[field] || field)
}

function scoreAssets(input: RecommendationInput) {
  let score = 0
  const value = (key: string) => input.productInfo[key]?.trim()
  if (input.uploadedAssets.productImage) score += 20
  if (value('productName')) score += 12
  if (value('sellingPoints')) score += 15
  if (value('productMaterial')) score += 12
  if (value('productSize')) score += 10
  if (value('audience')) score += 8
  if (value('surfaceCraft')) score += 6
  if (value('deliveryMethod')) score += 5
  if (value('afterSalesPolicy')) score += 5
  if (input.uploadedAssets.sceneImage) score += 7
  return Math.min(score, 100)
}

function pickPackage(score: number): 'basic8' | 'standard12' | 'premium16' {
  if (score >= 85) return 'premium16'
  if (score >= 70) return 'standard12'
  return 'basic8'
}

function creditByPackage(pkg: 'basic8' | 'standard12' | 'premium16', quality: string, fallback: number) {
  const pages = pkg === 'premium16' ? 16 : pkg === 'standard12' ? 12 : 8
  const point = quality === 'high' ? 8 : quality === 'low' ? 1 : 3
  return pages * point || fallback
}

function findTemplate(industryId: string, outputTypeId: string, pkg: 'basic8' | 'standard12' | 'premium16') {
  const templates = rulesFrom('templates')
  const exact = templates.find((rule) => rule.industry === industryId && rule.output_type === outputTypeId && Number(rule.pages || 0) === (pkg === 'premium16' ? 16 : pkg === 'standard12' ? 12 : 8))
  const sameIndustry = templates.find((rule) => rule.industry === industryId && rule.output_type === outputTypeId)
  const sameOutput = templates.find((rule) => rule.output_type === outputTypeId)
  return exact || sameIndustry || sameOutput || templates[0]
}

export function templateRecommendation(input: RecommendationInput): RecommendationReport {
  const platformRuleId = platformMap[input.platformId] || input.platformId
  const outputTypeId = outputTypeMap[input.outputType] || input.outputType
  const industryRuleId = industryMap[input.industryId] || input.industryId
  const platformRule = findRule('platforms', 'platform_id', platformRuleId)
  const outputRule = findRule('output_types', 'output_type_id', outputTypeId)
  const industryRule = findRule('industries', 'industry_id', industryRuleId)
  const assetScore = scoreAssets(input)
  const recommendedDetailPackage = outputTypeId === 'detail_page' ? pickPackage(assetScore) : input.selectedDetailPackage as RecommendationReport['recommendedDetailPackage']
  const template = findTemplate(industryRuleId, outputTypeId, recommendedDetailPackage)

  const requiredFields = [...asStringArray(outputRule?.required_inputs), ...asStringArray(industryRule?.required_fields), ...asStringArray(template?.required_fields)]
  const uniqueRequiredFields = Array.from(new Set(requiredFields.filter((field) => !field.endsWith('_image') && !field.endsWith('_photo'))))
  const missingFields = uniqueRequiredFields.filter((field) => !input.productInfo[field]?.trim())
  const missingAssets: string[] = []
  if (!input.uploadedAssets.productImage) missingAssets.push('商品图')
  if (outputTypeId === 'scene_composite' && !input.uploadedAssets.sceneImage) missingAssets.push('现场照片')
  if (outputTypeId === 'detail_page' && !input.uploadedAssets.detailImages) missingAssets.push('细节图（可选但建议补充）')
  if (outputTypeId === 'detail_page' && !input.uploadedAssets.packagingImage) missingAssets.push('包装/发货图（可选但建议补充）')

  const supportedOutputTypes = asStringArray(platformRule?.supported_output_types)
  const riskWarnings: string[] = []
  const blockedReasons: string[] = []
  if (supportedOutputTypes.length && !supportedOutputTypes.includes(outputTypeId)) blockedReasons.push('当前平台不支持该出图类型')
  if (!input.uploadedAssets.productImage) blockedReasons.push('缺少商品图，不能生成图片')
  if (outputTypeId === 'scene_composite' && !input.uploadedAssets.sceneImage) blockedReasons.push('现场P图必须上传现场照片')
  if (!input.productInfo.productMaterial?.trim()) riskWarnings.push('缺少材质，模型可能误判材质，建议补充后再生成')
  if (!input.productInfo.productSize?.trim()) riskWarnings.push('缺少尺寸，详情页参数页会弱化或不建议生成')
  if (assetScore < 40) riskWarnings.push('素材完整度低于 40 分，不建议直接生成完整详情页')
  if (outputTypeId === 'detail_page' && input.selectedDetailPackage === 'premium16' && (missingFields.length > 0 || assetScore < 70)) {
    blockedReasons.push('高级 16 页套餐需要更完整字段和素材，请先补充资料或使用推荐方案')
  }
  if (outputTypeId === 'detail_page' && input.selectedDetailPackage === 'standard12' && assetScore < 55) {
    riskWarnings.push('当前素材更适合 8 页基础版，12 页可能出现内容重复')
  }

  const fallbackTemplate = String(template?.fallback_template || 'small_product_detail_8')
  const recommendedQuality = assetScore >= 85 ? input.selectedQuality : 'medium'
  const estimatedCreditCost = outputTypeId === 'detail_page'
    ? creditByPackage(recommendedDetailPackage, recommendedQuality, input.estimatedCreditCost)
    : input.estimatedCreditCost
  const suitabilityScore = Math.max(0, Math.min(100, assetScore - missingFields.length * 5 - blockedReasons.length * 20))
  const notRecommendedTemplates = rulesFrom('templates')
    .filter((rule) => rule.output_type === outputTypeId && rule.template_id !== template?.template_id)
    .slice(0, 3)
    .map((rule) => getRuleName(rule, String(rule.template_id || '未命名模板')))

  return {
    platformName: getRuleName(platformRule, platformRuleId),
    outputTypeName: getRuleName(outputRule, outputTypeId),
    industryName: getRuleName(industryRule, industryRuleId),
    recommendedTemplate: String(template?.template_id || fallbackTemplate),
    recommendedTemplateName: getRuleName(template, '基础推荐模板'),
    fallbackTemplate,
    recommendedDetailPackage,
    recommendedQuality,
    suitabilityScore,
    assetCompletenessScore: assetScore,
    missingFields: labelFields(missingFields),
    missingAssets,
    riskWarnings: [...riskWarnings, ...asStringArray(platformRule?.risk_notes).slice(0, 2), ...asStringArray(industryRule?.common_risks).slice(0, 2)],
    blockedReasons,
    notRecommendedTemplates,
    estimatedCreditCost,
    advice: blockedReasons.length
      ? '请先处理禁止项，再生成，避免浪费积分。'
      : assetScore >= 85
        ? '素材和字段较完整，可以生成高级方案。'
        : assetScore >= 70
          ? '建议使用标准方案，画面和内容完整度更稳。'
          : assetScore >= 40
            ? '建议使用 8 页基础版，先保证成图稳定。'
            : '建议先补充商品图、卖点、材质和尺寸，或先生成主图测试。',
  }
}
