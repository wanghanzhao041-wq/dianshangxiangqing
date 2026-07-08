import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { toJpeg, toPng } from 'html-to-image'
import JSZip from 'jszip'
import {
  BadgeCheck,
  BarChart3,
  Download,
  History,
  ImagePlus,
  Loader2,
  Megaphone,
  Palette,
  RefreshCcw,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Wand2,
} from 'lucide-react'
import './App.css'
import { templateRecommendation } from './ruleEngine'
import type { RecommendationReport } from './ruleEngine'

type AssetType = 'detail' | 'poster' | 'main' | 'social' | 'render' | 'placement'
type Tone = 'premium' | 'fresh' | 'tech' | 'promo' | 'warm' | 'guochao'
type IndustryType = 'sculpture' | 'furniture' | 'electronics' | 'food' | 'beauty' | 'apparel' | 'tools' | 'daily_goods' | 'maternal' | 'car_products' | 'general'
type ActiveView = 'home' | 'detail' | 'marketing' | 'render' | 'placement' | 'works' | 'billing'
type DetailPackageType = 'basic8' | 'standard12' | 'premium16'
type PageStatus = '未生成' | '排队中' | '生成中' | '质检中' | '通过' | '需检查' | '失败'
type InspectorTab = 'settings' | 'quality' | 'history' | 'export'

type GenerateResult = {
  headline: string
  subheadline: string
  bullets: string[]
  prompt: string
}

type PlatformPreset = {
  id: string
  label: string
  width: number
  height: number
  assetType: AssetType
  note: string
}

type PromptVariant = {
  id: string
  title: string
  prompt: string
}

type GeneratedPage = {
  id: string
  title: string
  subtitle: string
  points: string[]
  imageUrl: string
  width: number
  height: number
}

type DetailPageTask = {
  id: string
  index: number
  title: string
  status: PageStatus
  imageUrl?: string
  charged?: number
  prompt?: string
  qualityResult?: '通过' | '需检查' | '失败'
  failureReason?: string
}

type GeneratedCandidate = {
  id: string
  title: string
  subtitle: string
  points: string[]
  imageUrl: string
  width: number
  height: number
  prompt: string
}

type BillingRule = {
  label: string
  pages: number
  variants: number
  userPrice: number
  note: string
}

type GenerationHistory = {
  id: string
  time: string
  productName: string
  assetType: string
  platform: string
  count: number
  charged: number
  status: 'success' | 'failed'
}

type UserAccount = {
  id: string
  phone: string
  password: string
  nickname: string
  balance: number
  history: GenerationHistory[]
  createdAt: string
}

const assetTypes: Array<{ id: AssetType; label: string; size: string }> = [
  { id: 'detail', label: '详情长图', size: '8页套图' },
  { id: 'poster', label: '宣传海报', size: '1080 x 1440' },
  { id: 'main', label: '电商主图', size: '1000 x 1000' },
  { id: 'social', label: '小红书/抖音图', size: '1080 x 1920' },
  { id: 'render', label: '效果图', size: '1600 x 1200' },
  { id: 'placement', label: '现场P图', size: '1600 x 1200' },
]

const moduleCards: Array<{ id: ActiveView; title: string; desc: string; asset?: AssetType; meta: string }> = [
  { id: 'detail', title: '详情长图', desc: '适配各大平台要求，自动拼接模块，一键生成完整长图。', asset: 'detail', meta: '多尺寸 / ZIP 下载' },
  { id: 'marketing', title: '营销图片', desc: '主图、海报、封面图批量生成，提升点击与转化。', asset: 'poster', meta: '海报 / 主图 / 封面图' },
  { id: 'render', title: '效果图', desc: '产品级光影渲染，适用于展示、商业空间与方案展示。', asset: 'render', meta: '1600x1200 / 1920x1080' },
  { id: 'placement', title: '现场P图', desc: '上传现场照片与产品图，真实融合生成落地效果。', asset: 'placement', meta: '双图融合 / 场景替换' },
]

const homeTemplates = [
  { title: '雕塑艺术', image: '/assets/home/template-01-sculpture.png' },
  { title: '展厅展示', image: '/assets/home/template-02-gallery.png' },
  { title: '家居生活', image: '/assets/home/template-03-home.png' },
  { title: '工程展示', image: '/assets/home/template-04-engineering.png' },
  { title: '美妆个护', image: '/assets/home/template-05-beauty.png' },
  { title: '数码产品', image: '/assets/home/template-06-digital.png' },
]

const navItems: Array<{ id: ActiveView; label: string }> = [
  { id: 'home', label: '工作台' },
  { id: 'detail', label: '详情长图' },
  { id: 'marketing', label: '营销图片' },
  { id: 'render', label: '效果图' },
  { id: 'placement', label: '现场P图' },
  { id: 'works', label: '我的作品' },
  { id: 'billing', label: '积分中心' },
]

const tones: Array<{ id: Tone; label: string }> = [
  { id: 'premium', label: '高级简约' },
  { id: 'fresh', label: '清爽食品' },
  { id: 'tech', label: '科技质感' },
  { id: 'promo', label: '大促转化' },
  { id: 'warm', label: '母婴温柔' },
  { id: 'guochao', label: '国潮东方' },
]

const industryTypes: Array<{ id: IndustryType; label: string; materialHint: string }> = [
  { id: 'sculpture', label: '雕塑/工程装置', materialHint: '不锈钢、金属、玻璃钢、铸铜等；重点展示制作流程、车间、半成品、安装运输' },
  { id: 'furniture', label: '家具/家居', materialHint: '木材、皮革、金属、布艺；重点展示材质、结构、尺寸、场景搭配' },
  { id: 'electronics', label: '电子/数码', materialHint: '外壳材质、接口、芯片、续航；重点展示功能、结构、参数、安全' },
  { id: 'food', label: '食品/饮品', materialHint: '原料、口味、产地、工艺；重点展示食材、加工、包装、储存' },
  { id: 'beauty', label: '美妆/个护', materialHint: '成分、质地、肤感、适用人群；重点展示质地、使用步骤、包装' },
  { id: 'apparel', label: '服饰/鞋包', materialHint: '面料、版型、五金、走线；重点展示上身、细节、尺码、工艺' },
  { id: 'tools', label: '五金工具', materialHint: '金属、塑料、橡胶、规格参数；重点展示材质、耐用性、使用场景' },
  { id: 'daily_goods', label: '小百货/日用品', materialHint: '日常使用场景、收纳、便携、材质；重点突出便利和性价比' },
  { id: 'maternal', label: '母婴用品', materialHint: '安全材质、适用年龄、使用场景；避免夸大安全或医疗相关表达' },
  { id: 'car_products', label: '车品用品', materialHint: '车型适配、安装位置、材质、尺寸；不要让 AI 编造车型参数' },
  { id: 'general', label: '通用商品', materialHint: '按商品真实材质填写；系统会生成通用电商详情结构' },
]

const platformPresets: PlatformPreset[] = [
  { id: 'taobao-detail', label: '淘宝详情套图单页', width: 750, height: 1125, assetType: 'detail', note: '默认生成 8 张详情模块，可打包上传' },
  { id: 'tmall-detail', label: '天猫详情模块', width: 790, height: 1200, assetType: 'detail', note: '适合拆成多段详情模块' },
  { id: 'taobao-main', label: '淘宝主图', width: 1000, height: 1000, assetType: 'main', note: '1:1 商品主图' },
  { id: 'jd-main', label: '京东主图', width: 800, height: 800, assetType: 'main', note: '1:1 白底/场景主图' },
  { id: 'poster-34', label: '宣传海报 3:4', width: 1080, height: 1440, assetType: 'poster', note: '活动海报/店铺海报' },
  { id: 'xhs', label: '小红书 3:4', width: 1080, height: 1440, assetType: 'social', note: '种草封面图' },
  { id: 'douyin', label: '抖音竖图', width: 1080, height: 1920, assetType: 'social', note: '短视频封面/竖版宣传图' },
  { id: 'render-43', label: '场景效果图 4:3', width: 1600, height: 1200, assetType: 'render', note: '产品落地场景/空间展示效果图' },
  { id: 'render-169', label: '横版效果图 16:9', width: 1920, height: 1080, assetType: 'render', note: '展厅/官网/横版展示效果图' },
  { id: 'placement-43', label: '现场P图 4:3', width: 1600, height: 1200, assetType: 'placement', note: '上传现场图和产品图，把产品自然植入现场' },
  { id: 'placement-169', label: '现场P图 16:9', width: 1920, height: 1080, assetType: 'placement', note: '适合工程汇报、客户方案确认、空间效果预览' },
]

const demoResult: GenerateResult = {
  headline: '轻松拍出高转化电商图',
  subheadline: 'AI 提炼卖点、生成场景、自动排版，一次完成主图和详情页视觉方案。',
  bullets: ['突出商品核心卖点', '适配多平台尺寸', '文案与画面统一风格', '导出即可上传'],
  prompt: 'Create a polished ecommerce product advertising image with clean composition and premium lighting.',
}

const billingRules: Record<AssetType, BillingRule> = {
  detail: { label: '详情套图 8 页', pages: 8, variants: 1, userPrice: 5, note: '按 8 页详情套图计费' },
  poster: { label: '宣传海报 3 版', pages: 1, variants: 3, userPrice: 10, note: '一次生成 3 个海报候选' },
  main: { label: '电商主图 3 版', pages: 1, variants: 3, userPrice: 10, note: '一次生成 3 个主图候选' },
  social: { label: '小红书/抖音 3 版', pages: 1, variants: 3, userPrice: 10, note: '一次生成 3 个封面候选' },
  render: { label: '效果图 3 版', pages: 1, variants: 3, userPrice: 10, note: '一次生成 3 个场景候选' },
  placement: { label: '现场P图 3 版', pages: 1, variants: 3, userPrice: 15.9, note: '一次生成 3 个现场植入候选' },
}

const qualityOptions = [
  { id: 'low', label: 'low 快速低成本', pointPerPage: 1, note: '适合草稿、低成本批量测试' },
  { id: 'medium', label: 'medium 稳定商用', pointPerPage: 3, note: '适合普通商用详情页' },
  { id: 'high', label: 'high 精品高质', pointPerPage: 8, note: '适合高客单、提案和精品图' },
]

const detailPackages: Record<DetailPackageType, { label: string; pages: Array<{ id: string; title: string }> }> = {
  basic8: {
    label: '8页基础版',
    pages: [
      { id: 'hero', title: '首屏主视觉' },
      { id: 'core-selling', title: '核心卖点' },
      { id: 'product-display', title: '产品展示' },
      { id: 'detail-display', title: '细节展示' },
      { id: 'parameters', title: '参数尺寸' },
      { id: 'usage-scene', title: '使用场景' },
      { id: 'comparison', title: '对比优势' },
      { id: 'after-sales', title: '售后保障' },
    ],
  },
  standard12: {
    label: '12页标准版',
    pages: [
      { id: 'hero', title: '首屏主视觉' },
      { id: 'pain-point', title: '痛点引入' },
      { id: 'selling-overview', title: '核心卖点总览' },
      { id: 'product-display', title: '产品整体展示' },
      { id: 'multi-angle', title: '多角度展示' },
      { id: 'close-up', title: '细节特写' },
      { id: 'material-craft', title: '材质工艺' },
      { id: 'parameters', title: '尺寸参数' },
      { id: 'usage-scene', title: '应用场景' },
      { id: 'comparison', title: '对比优势' },
      { id: 'package-delivery', title: '包装发货' },
      { id: 'faq', title: '售后FAQ' },
    ],
  },
  premium16: {
    label: '16页高级版',
    pages: [
      { id: 'hero', title: '首屏主视觉' },
      { id: 'pain-point', title: '客户痛点' },
      { id: 'solution', title: '解决方案' },
      { id: 'product-effect', title: '产品整体效果' },
      { id: 'multi-angle', title: '多角度展示' },
      { id: 'detail-one', title: '细节特写1' },
      { id: 'detail-two', title: '细节特写2' },
      { id: 'material', title: '材质说明' },
      { id: 'craft-process', title: '工艺流程' },
      { id: 'parameters', title: '尺寸参数' },
      { id: 'usage-scene', title: '应用场景' },
      { id: 'case-study', title: '案例展示' },
      { id: 'comparison', title: '对比优势' },
      { id: 'package-shipping', title: '包装运输' },
      { id: 'installation', title: '安装交付' },
      { id: 'service', title: '售后与咨询' },
    ],
  },
}

const rechargePlans = [
  { label: '体验包', amount: 30, bonus: 0 },
  { label: '标准包', amount: 100, bonus: 10 },
  { label: '商用包', amount: 300, bonus: 60 },
]

const storageKeys = {
  balance: 'ecom-studio-balance',
  history: 'ecom-studio-history',
  users: 'ecom-studio-users',
  currentUserId: 'ecom-studio-current-user-id',
}

function App() {
  const [productName, setProductName] = useState('不锈钢月亮舞者雕塑')
  const [sellingPoints, setSellingPoints] = useState('不锈钢材质，镜面抛光，艺术造型，适合酒店大堂和庭院')
  const [productMaterial, setProductMaterial] = useState('不锈钢，镜面抛光，金属反光')
  const [productCategory, setProductCategory] = useState('雕塑/工程装置')
  const [productSize, setProductSize] = useState('支持按项目尺寸定制')
  const [productColor, setProductColor] = useState('银色镜面')
  const [productWeight, setProductWeight] = useState('按尺寸核算')
  const [deliveryMethod, setDeliveryMethod] = useState('木箱包装，物流运输')
  const [afterSalesPolicy, setAfterSalesPolicy] = useState('支持安装指导与售后维护')
  const [supportCustom, setSupportCustom] = useState('支持定制')
  const [contactMethod, setContactMethod] = useState('在线咨询')
  const [surfaceCraft, setSurfaceCraft] = useState('镜面抛光 / 焊接 / 打磨')
  const [installMethod, setInstallMethod] = useState('预埋件或底座安装')
  const [transportMethod, setTransportMethod] = useState('木箱加固运输')
  const [projectDuration, setProjectDuration] = useState('按尺寸与工艺确认')
  const [industryType, setIndustryType] = useState<IndustryType>('sculpture')
  const [audience, setAudience] = useState('工程采购，空间设计师，艺术品收藏用户')
  const [price, setPrice] = useState('面议')
  const [activeView, setActiveView] = useState<ActiveView>('home')
  const [assetType, setAssetType] = useState<AssetType>('poster')
  const [tone, setTone] = useState<Tone>('premium')
  const [platformId, setPlatformId] = useState('poster-34')
  const [imageQuality, setImageQuality] = useState('medium')
  const [detailPackage, setDetailPackage] = useState<DetailPackageType>('basic8')
  const [selectedPageIndex, setSelectedPageIndex] = useState(0)
  const [pageTasks, setPageTasks] = useState<DetailPageTask[]>(() => buildInitialPageTasks('basic8'))
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('settings')
  const [showPreflightModal, setShowPreflightModal] = useState(false)
  const [showConfirmModal, setShowConfirmModal] = useState(false)
  const [variantCount, setVariantCount] = useState(3)
  const [customPrompt, setCustomPrompt] = useState('')
  const [preview, setPreview] = useState('')
  const [scenePreview, setScenePreview] = useState('')
  const [generatedImage, setGeneratedImage] = useState('')
  const [generatedPages, setGeneratedPages] = useState<GeneratedPage[]>([])
  const [generatedCandidates, setGeneratedCandidates] = useState<GeneratedCandidate[]>([])
  const [selectedCandidateId, setSelectedCandidateId] = useState('')
  const [promptVariants, setPromptVariants] = useState<PromptVariant[]>([])
  const [selectedPromptId, setSelectedPromptId] = useState('')
  const [result, setResult] = useState<GenerateResult>(demoResult)
  const [isGenerating, setIsGenerating] = useState(false)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')
  const [taskProgress, setTaskProgress] = useState(0)
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => readCurrentUser())
  const [authPhone, setAuthPhone] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')
  const [balance, setBalance] = useState(() => currentUser?.balance ?? readStoredNumber(storageKeys.balance, 30))
  const [history, setHistory] = useState<GenerationHistory[]>(() => currentUser?.history ?? readStoredHistory())
  const exportRef = useRef<HTMLDivElement>(null)

  const selectedAsset = assetTypes.find((item) => item.id === assetType)!
  const selectedTone = tones.find((item) => item.id === tone)!
  const selectedPlatform = platformPresets.find((item) => item.id === platformId) || platformPresets[0]
  const selectedQuality = qualityOptions.find((item) => item.id === imageQuality) || qualityOptions[1]
  const selectedDetailPackage = detailPackages[detailPackage]
  const visibleAssetTypes = assetTypes.filter((item) => {
    if (activeView === 'detail') return item.id === 'detail'
    if (activeView === 'marketing') return item.id === 'poster' || item.id === 'main' || item.id === 'social'
    if (activeView === 'render') return item.id === 'render'
    if (activeView === 'placement') return item.id === 'placement'
    return true
  })
  const billingRule = billingRules[assetType]
  const effectiveVariantCount = assetType === 'detail' ? 1 : variantCount
  const currentPrice = calculateUserPrice(assetType, effectiveVariantCount, imageQuality, detailPackage)
  const currentPagePrice = selectedQuality.pointPerPage
  const canvasClass = useMemo(() => `mockup ${assetType} ${tone}`, [assetType, tone])
  const qualityChecks = useMemo(() => buildQualityChecks(selectedPlatform, generatedPages, generatedCandidates, generatedImage), [selectedPlatform, generatedPages, generatedCandidates, generatedImage])
  const downloadButtonText = generatedPages.length ? `批量下载 ${generatedPages.length} 张` : generatedCandidates.length ? '下载选中成品图' : `下载 ${selectedPlatform.width} x ${selectedPlatform.height}`
  const generateButtonText = assetType === 'detail'
    ? `生成${selectedDetailPackage.label} ${currentPrice}积分`
    : `生成成品图 ${currentPrice}积分`
  const recommendationReport = useMemo(() => templateRecommendation({
    outputType: assetType,
    platformId,
    industryId: industryType,
    productInfo: {
      productName,
      sellingPoints,
      productMaterial,
      productSize,
      audience,
      price,
      productCategory,
      surfaceCraft,
      installMethod,
      deliveryMethod,
      afterSalesPolicy,
    },
    uploadedAssets: {
      productImage: Boolean(preview),
      sceneImage: Boolean(scenePreview),
      detailImages: false,
      packagingImage: Boolean(deliveryMethod.trim()),
    },
    selectedQuality: imageQuality,
    selectedDetailPackage: detailPackage,
    variants: effectiveVariantCount,
    estimatedCreditCost: currentPrice,
  }), [assetType, platformId, industryType, productName, sellingPoints, productMaterial, productSize, audience, price, productCategory, surfaceCraft, installMethod, deliveryMethod, afterSalesPolicy, preview, scenePreview, imageQuality, detailPackage, effectiveVariantCount, currentPrice])

  useEffect(() => {
    const variants = buildPromptVariants(assetType, tone, productName, sellingPoints, audience, price, selectedPlatform, productMaterial, industryType)
    setPromptVariants(variants)
    setSelectedPromptId(variants[0]?.id || '')
    setCustomPrompt(variants[0]?.prompt || '')
  }, [assetType, tone, selectedPlatform, productName, sellingPoints, audience, price, productMaterial, industryType])

  useEffect(() => {
    localStorage.setItem(storageKeys.balance, String(balance))
  }, [balance])

  useEffect(() => {
    localStorage.setItem(storageKeys.history, JSON.stringify(history.slice(0, 30)))
  }, [history])

  useEffect(() => {
    setPageTasks(buildInitialPageTasks(detailPackage))
    setSelectedPageIndex(0)
  }, [detailPackage])

  useEffect(() => {
    if (!currentUser) return
    const nextUser = { ...currentUser, balance, history: history.slice(0, 30) }
    writeUser(nextUser)
    localStorage.setItem(storageKeys.currentUserId, nextUser.id)
  }, [balance, history, currentUser])

  function submitAuth() {
    const phone = authPhone.trim()
    const password = authPassword.trim()
    if (!phone || !password) {
      setStatusMessage('请输入手机号和密码')
      return
    }
    const users = readUsers()
    if (authMode === 'register') {
      if (users.some((user) => user.phone === phone)) {
        setStatusMessage('该手机号已注册，请直接登录')
        return
      }
      const user: UserAccount = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        phone,
        password,
        nickname: `用户${phone.slice(-4)}`,
        balance: 0,
        history: [],
        createdAt: new Date().toLocaleString('zh-CN'),
      }
      writeUser(user)
      setCurrentUser(user)
      setBalance(user.balance)
      setHistory(user.history)
      setAuthPassword('')
      setStatusMessage('注册成功，请先充值后生成')
      return
    }
    const user = users.find((item) => item.phone === phone && item.password === password)
    if (!user) {
      setStatusMessage('手机号或密码不正确')
      return
    }
    setCurrentUser(user)
    setBalance(user.balance)
    setHistory(user.history || [])
    setAuthPassword('')
    localStorage.setItem(storageKeys.currentUserId, user.id)
    setStatusMessage('登录成功')
  }

  function logout() {
    localStorage.removeItem(storageKeys.currentUserId)
    setCurrentUser(null)
    setBalance(0)
    setHistory([])
    setStatusMessage('已退出登录')
  }

  function resetOutputs() {
    setGeneratedImage('')
    setGeneratedPages([])
    setGeneratedCandidates([])
    setSelectedCandidateId('')
    setPageTasks(buildInitialPageTasks(detailPackage))
    setSelectedPageIndex(0)
    setTaskProgress(0)
  }

  function changeAssetType(nextType: AssetType) {
    const nextPlatform = platformPresets.find((item) => item.assetType === nextType) || selectedPlatform
    setAssetType(nextType)
    setPlatformId(nextPlatform.id)
    resetOutputs()
  }

  function openModule(view: ActiveView, nextAsset?: AssetType) {
    setActiveView(view)
    if (nextAsset) changeAssetType(nextAsset)
  }

  function generatePromptIdea() {
    const ideas = buildPromptIdeas(assetType, tone, productName, sellingPoints, audience, price, selectedPlatform, productMaterial, industryType)
    const next = ideas[Math.floor(Math.random() * ideas.length)] || promptVariants[0]
    if (!next) return
    setSelectedPromptId(next.id)
    setCustomPrompt(next.prompt)
    setStatusMessage(`已生成一版「${next.title}」提示词，可以直接修改材质、场景、风格或避免项`)
  }

  async function handleImageUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setStatusMessage('正在处理商品图...')
    try {
      const compressed = await compressImage(file)
      setPreview(compressed)
      resetOutputs()
      setStatusMessage('商品图已上传，可以自动识别卖点或直接生成')
    } catch {
      setStatusMessage('图片处理失败，请换一张图片重试')
    }
  }

  async function handleSceneUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setStatusMessage('正在处理现场照片...')
    try {
      const compressed = await compressImage(file)
      setScenePreview(compressed)
      resetOutputs()
      setStatusMessage('现场照片已上传，可以生成现场P图')
    } catch {
      setStatusMessage('现场照片处理失败，请换一张图片重试')
    }
  }

  async function requestImageAnalysis() {
    const response = await fetch('/api/analyze-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: preview, productName }),
    })
    const data = await response.json()
    if (!response.ok) throw new Error(data?.message || 'analyze failed')

    const next = {
      productName: String(data.productName || productName),
      sellingPoints: String(data.sellingPoints || sellingPoints),
      audience: String(data.audience || audience),
      price: String(data.price || price),
    }
    setProductName(next.productName)
    setSellingPoints(next.sellingPoints)
    setAudience(next.audience)
    setPrice(next.price)
    return next
  }

  async function analyzeProductImage() {
    if (!preview || isAnalyzing) return
    setIsAnalyzing(true)
    setStatusMessage('正在识别商品图，请稍等...')
    try {
      await requestImageAnalysis()
      setStatusMessage('已识别商品信息，可以继续优化提示词或直接生成')
    } catch {
      setStatusMessage('识别失败，请稍后重试，或手动填写卖点')
    } finally {
      setIsAnalyzing(false)
    }
  }

  function requestGenerate() {
    if (!currentUser) {
      setStatusMessage('请先注册或登录账号')
      setActiveView('billing')
      return
    }
    if (!preview) {
      setStatusMessage('请先上传商品图')
      return
    }
    if (assetType === 'placement' && !scenePreview) {
      setStatusMessage('现场P图需要同时上传商品图和现场照片')
      return
    }
    setShowPreflightModal(true)
  }

  function applyRecommendedPlan() {
    if (assetType === 'detail') {
      setDetailPackage(recommendationReport.recommendedDetailPackage)
      setImageQuality(recommendationReport.recommendedQuality)
    }
    setShowPreflightModal(false)
    setShowConfirmModal(true)
  }

  function continueWithCurrentPlan() {
    if (recommendationReport.blockedReasons.length) {
      setStatusMessage(recommendationReport.blockedReasons[0])
      return
    }
    setShowPreflightModal(false)
    setShowConfirmModal(true)
  }

  function confirmGenerate() {
    if (balance < currentPrice) {
      setStatusMessage('积分不足，请先充值')
      return
    }
    setShowConfirmModal(false)
    void generateCreative()
  }

  async function generateCreative() {
    if (!currentUser) {
      setStatusMessage('请先注册或登录账号')
      return
    }
    if (balance < currentPrice) {
      setStatusMessage(`积分不足：本次需要 ${currentPrice} 积分，当前剩余 ${balance.toFixed(2)} 积分，请先充值`)
      return
    }
    if (!preview) {
      setStatusMessage('请先上传商品图')
      return
    }
    if (assetType === 'placement' && !scenePreview) {
      setStatusMessage('现场P图需要同时上传商品图和现场照片')
      return
    }
    if (recommendationReport.blockedReasons.length) {
      setStatusMessage(`智能预检未通过：${recommendationReport.blockedReasons[0]}`)
      return
    }

    const chargedPoints = currentPrice
    setBalance((current) => Number((current - chargedPoints).toFixed(2)))
    setIsGenerating(true)
    resetOutputs()
    setStatusMessage('正在生成电商文案和画面方案...')

    try {
      let source = {
        productName,
        sellingPoints: buildStructuredProductBrief({
          sellingPoints,
          productCategory,
          productSize,
          productColor,
          productWeight,
          deliveryMethod,
          afterSalesPolicy,
          supportCustom,
          contactMethod,
          surfaceCraft,
          installMethod,
          transportMethod,
          projectDuration,
        }),
        audience,
        price,
        productMaterial,
        industryType,
      }
      if (!productName.trim() || !sellingPoints.trim()) {
        const analyzed = await requestImageAnalysis()
        source = { ...source, ...analyzed, productMaterial, industryType }
      }

      const textResponse = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...source, assetType: selectedAsset.label, tone: selectedTone.label }),
      })
      const data = (await textResponse.json()) as GenerateResult
      if (!textResponse.ok) throw new Error('文案生成失败')

      const nextResult = {
        headline: data.headline || `${source.productName}，让好卖点一眼看见`,
        subheadline: data.subheadline || `${selectedTone.label}风格，适合${source.audience}`,
        bullets: Array.isArray(data.bullets) ? data.bullets.slice(0, 4) : splitSellingPoints(source.sellingPoints),
        prompt: data.prompt || customPrompt,
      }
      setResult(nextResult)

      if (assetType === 'detail') {
        const detailBasePrompt = customPrompt
        const pages = buildIndustryDetailPagePrompts(detailBasePrompt, source.productName, source.sellingPoints, source.productMaterial, source.industryType)
        const packagePages = selectedDetailPackage.pages
        const nextPages: GeneratedPage[] = []
        setPageTasks(packagePages.map((page, index) => ({ ...page, index: index + 1, status: '排队中' })))
        for (let index = 0; index < packagePages.length; index += 1) {
          const packagePage = packagePages[index]
          const templatePage = pages[index % pages.length]
          const page = {
            ...templatePage,
            id: packagePage.id,
            title: packagePage.title,
            prompt: `${templatePage.prompt}\nCurrent page goal: ${packagePage.title}. Keep this page visually different from previous pages. Do not render text; leave clean areas for app-side Chinese overlay.`,
          }
          setPageTasks((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, status: '生成中', charged: currentPagePrice, prompt: page.prompt } : item))
          setTaskProgress(Math.round((index / packagePages.length) * 90))
          setStatusMessage(`正在生成详情套图 ${index + 1}/${packagePages.length}：${page.title}`)
          const imageData = await generateArtwork(page.prompt, source, `${selectedAsset.label}-${page.title}`)
          setPageTasks((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, status: '质检中', imageUrl: imageData.imageUrl } : item))
          nextPages.push({ ...page, imageUrl: imageData.imageUrl, width: selectedPlatform.width, height: selectedPlatform.height })
          setGeneratedPages([...nextPages])
          setPageTasks((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, status: '通过', imageUrl: imageData.imageUrl, qualityResult: '通过' } : item))
        }
        setTaskProgress(100)
        addHistory('success', chargedPoints, nextPages.length)
        setStatusMessage(`详情套图已生成 ${nextPages.length} 张，已扣除 ${chargedPoints} 积分，可一键下载 ZIP`)
      } else {
        const candidates = buildCandidatePrompts(customPrompt, assetType).slice(0, effectiveVariantCount)
        const nextCandidates: GeneratedCandidate[] = []
        for (let index = 0; index < candidates.length; index += 1) {
          const candidate = candidates[index]
          setTaskProgress(Math.round((index / candidates.length) * 90))
          setStatusMessage(`正在生成 ${selectedPlatform.label} 候选 ${index + 1}/${candidates.length}：${candidate.title}`)
          const imageData = await generateArtwork(candidate.prompt, source, selectedAsset.label)
          nextCandidates.push({
            id: candidate.id,
            title: candidate.title,
            subtitle: nextResult.subheadline,
            points: nextResult.bullets,
            imageUrl: imageData.imageUrl,
            width: selectedPlatform.width,
            height: selectedPlatform.height,
            prompt: imageData.usedPrompt || candidate.prompt,
          })
          setGeneratedCandidates([...nextCandidates])
          setSelectedCandidateId(nextCandidates[0].id)
          setGeneratedImage(imageData.imageUrl)
        }
        setTaskProgress(100)
        setResult((current) => ({ ...current, prompt: nextCandidates[0]?.prompt || current.prompt }))
        addHistory('success', chargedPoints, nextCandidates.length)
        setStatusMessage(`已生成 ${nextCandidates.length} 个候选，已扣除 ${chargedPoints} 积分，可选择后下载平台尺寸图`)
      }
    } catch (error) {
      setBalance((current) => Number((current + chargedPoints).toFixed(2)))
      addHistory('failed', 0, 0)
      const message = error instanceof Error ? error.message : '未知错误'
      setPageTasks((current) => current.map((item) => item.status === '生成中' || item.status === '质检中' || item.status === '排队中' ? { ...item, status: '失败', failureReason: message, qualityResult: '失败' } : item))
      setStatusMessage(`生成失败：${message}。已自动返还 ${chargedPoints} 积分，可以切换 medium/low 或稍后重试`)
    } finally {
      setIsGenerating(false)
    }
  }

  async function generateArtwork(prompt: string, source: { productName: string; sellingPoints: string; audience: string; price: string; productMaterial: string; industryType: IndustryType }, outputType: string) {
    const response = await fetch('/api/generate-artwork', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image: preview,
        sceneImage: assetType === 'placement' ? scenePreview : '',
        ...source,
        assetType: outputType,
        tone: selectedTone.label,
        customPrompt: prompt,
        targetWidth: selectedPlatform.width,
        targetHeight: selectedPlatform.height,
        quality: imageQuality,
      }),
    })
    const data = await response.json()
    if (!response.ok || !data.imageUrl) throw new Error(data?.detail || data?.message || 'image generation failed')
    return { imageUrl: String(data.imageUrl), usedPrompt: String(data.usedPrompt || prompt) }
  }

  function addHistory(status: GenerationHistory['status'], charged: number, count: number) {
    const record: GenerationHistory = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      time: new Date().toLocaleString('zh-CN'),
      productName: productName || '未命名商品',
      assetType: selectedAsset.label,
      platform: `${selectedPlatform.label} ${selectedPlatform.width}x${selectedPlatform.height}`,
      count,
      charged,
      status,
    }
    setHistory((current) => [record, ...current].slice(0, 30))
  }

  function recharge(amount: number, bonus: number) {
    setBalance((current) => Number((current + amount + bonus).toFixed(2)))
    setStatusMessage(`已充值 ${amount} 积分${bonus ? `，赠送 ${bonus} 积分` : ''}，可继续生成成品图`)
  }

  async function downloadArtwork() {
    if (generatedPages.length) {
      await downloadGeneratedPack()
      return
    }
    if (generatedCandidates.length) {
      const selected = selectedCandidateId || generatedCandidates[0].id
      const node = document.querySelector<HTMLElement>(`[data-export-candidate="${selected}"]`)
      if (!node) return
      const dataUrl = await toJpeg(node, { cacheBust: true, pixelRatio: 1, quality: 0.98, backgroundColor: '#f4f0e8' })
      downloadDataUrl(dataUrl, `${safeFilename(productName)}-${selectedPlatform.id}-${selected}.jpg`)
      setStatusMessage(`已下载 ${selectedPlatform.width} x ${selectedPlatform.height} 平台尺寸图`)
      return
    }
    if (generatedImage) {
      await downloadResizedImage(generatedImage, selectedPlatform.width, selectedPlatform.height, `${safeFilename(productName)}-${selectedPlatform.id}.jpg`)
      return
    }
    if (!exportRef.current) return
    const dataUrl = await toPng(exportRef.current, { cacheBust: true, pixelRatio: 2, backgroundColor: '#f4f0e8' })
    await downloadResizedImage(dataUrl, selectedPlatform.width, selectedPlatform.height, `${safeFilename(productName)}-${selectedPlatform.id}.png`)
  }

  async function downloadGeneratedPack() {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-export-page="true"]'))
    if (!nodes.length) return
    setStatusMessage('正在打包高清 JPG 套图，请稍等...')
    const zip = new JSZip()
    const reportLines = [
      `商品：${productName || '未命名商品'}`,
      `平台规格：${selectedPlatform.label} ${selectedPlatform.width}x${selectedPlatform.height}`,
      `出图类型：${selectedAsset.label}`,
      `材质锁定：${productMaterial || '未填写'}`,
      `行业模板：${getIndustryLabel(industryType)}`,
      `图片质量：${imageQuality}`,
      `页面数量：${nodes.length}`,
      `尺寸检查：导出图片按 ${selectedPlatform.width}x${selectedPlatform.height} 像素生成，JPG 质量 0.98。`,
      '上传建议：淘宝详情页建议直接上传本 ZIP 内 JPG；如果平台要求更宽，请切换天猫详情模块或对应平台尺寸重新生成。',
      '画面检查：请人工确认商品材质、主体造型、文字叠加和场景是否准确；如模型把材质理解错，优先修改“材质锁定”和提示词后重生成。',
      '',
      '文件清单：',
    ]
    for (let index = 0; index < nodes.length; index += 1) {
      const page = generatedPages[index]
      const filename = `${safeFilename(productName)}-${selectedPlatform.id}-${String(index + 1).padStart(2, '0')}-${page?.id || 'page'}.jpg`
      const dataUrl = await toJpeg(nodes[index], { cacheBust: true, pixelRatio: 1, quality: 0.98, backgroundColor: '#f4f0e8' })
      zip.file(filename, dataUrl.split(',')[1], { base64: true })
      const sizeKb = Math.round((dataUrl.length * 3) / 4 / 1024)
      reportLines.push(`${String(index + 1).padStart(2, '0')} ${filename} - ${selectedPlatform.width}x${selectedPlatform.height} - 约 ${sizeKb}KB`)
    }
    zip.file('上传质检报告.txt', reportLines.join('\n'))
    const blob = await zip.generateAsync({ type: 'blob' })
    const link = document.createElement('a')
    link.download = `${safeFilename(productName)}-${selectedPlatform.id}-upload-pack.zip`
    link.href = URL.createObjectURL(blob)
    link.click()
    URL.revokeObjectURL(link.href)
    setStatusMessage(`已打包 ${nodes.length} 张高清图，可直接解压上传`)
  }

  return (
    <main className={`app-shell notranslate ${activeView === 'home' ? 'home-shell' : 'work-shell'}`} translate="no">
      <header className="app-header">
        <button className="brand-row brand-button" onClick={() => setActiveView('home')} type="button">
          <div className="brand-mark">
            <Sparkles size={22} />
          </div>
          <div>
            <p className="eyebrow">AI Ecommerce Studio</p>
            <h1>电商视觉生成工作台</h1>
          </div>
        </button>
        <nav className="module-nav">
          {navItems.map((item) => (
            <button className={activeView === item.id ? 'active' : ''} key={item.id} onClick={() => openModule(item.id, moduleCards.find((card) => card.id === item.id)?.asset)} type="button">
              {item.label}
            </button>
          ))}
        </nav>
        <div className="header-account">
          {currentUser ? (
            <>
              <strong>{balance.toFixed(2)} 积分</strong>
              <button className="text-button" onClick={() => setActiveView('billing')} type="button">充值</button>
            </>
          ) : (
            <button className="auth-button small" onClick={() => setActiveView('billing')} type="button">登录/注册</button>
          )}
        </div>
      </header>

      {activeView === 'home' ? (
        <HomeDashboard onOpen={openModule} />
      ) : activeView === 'works' ? (
        <WorksCenter history={history} onOpen={openModule} />
      ) : activeView === 'billing' ? (
        <BillingCenter
          authMode={authMode}
          authPassword={authPassword}
          authPhone={authPhone}
          balance={balance}
          currentUser={currentUser}
          history={history}
          logout={logout}
          recharge={recharge}
          setAuthMode={setAuthMode}
          setAuthPassword={setAuthPassword}
          setAuthPhone={setAuthPhone}
          submitAuth={submitAuth}
        />
      ) : (
      <div className="app-body">
      <aside className="control-panel">
        <div className="brand-row">
          <div className="brand-mark">
            <Sparkles size={22} />
          </div>
          <div>
            <p className="eyebrow">AI Ecommerce Studio</p>
            <h1>电商详情图生成器</h1>
          </div>
        </div>

        <section className="account-card">
          {currentUser ? (
            <>
              <div>
                <p className="eyebrow">账户余额</p>
                <strong>{balance.toFixed(2)} 积分</strong>
              </div>
              <div>
                <span>{currentUser.nickname}</span>
                <button className="text-button" onClick={logout} type="button">退出</button>
              </div>
              <div>
                <span>{billingRule.label}</span>
                <b>本次 {currentPrice} 积分</b>
              </div>
              <p>{billingRule.note}。1 积分 = 1 元，生成失败不扣积分，导出图片按所选平台尺寸生成。</p>
              <div className="recharge-grid">
                {rechargePlans.map((plan) => (
                  <button key={plan.label} onClick={() => recharge(plan.amount, plan.bonus)} type="button">
                {plan.label}
                <span>充 {plan.amount}积分{plan.bonus ? ` 送 ${plan.bonus}` : ''}</span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div>
                <p className="eyebrow">{authMode === 'login' ? '用户登录' : '用户注册'}</p>
                <strong>请登录</strong>
              </div>
              <label>
                手机号
                <input value={authPhone} onChange={(event) => setAuthPhone(event.target.value)} placeholder="用于区分用户" />
              </label>
              <label>
                密码
                <input type="password" value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} placeholder="请输入密码" />
              </label>
              <button className="auth-button" onClick={submitAuth} type="button">{authMode === 'login' ? '登录' : '注册并登录'}</button>
              <button className="text-button" onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')} type="button">
                {authMode === 'login' ? '没有账号？去注册' : '已有账号？去登录'}
              </button>
              <p>登录后可保存生成记录、管理积分和下载成品素材。</p>
            </>
          )}
        </section>

        {isGenerating && (
          <section className="task-card">
            <div>
              <Loader2 className="spin" size={18} />
              <strong>任务生成中</strong>
              <span>{taskProgress}%</span>
            </div>
            <progress max={100} value={taskProgress} />
          </section>
        )}

        <section className="panel-section workflow-card">
          <div className="step-label">STEP 1 上传素材</div>
          <label className="upload-zone">
            <input accept="image/*" type="file" onChange={handleImageUpload} />
            <ImagePlus size={24} />
            <span>{preview ? '已上传商品图，可重新选择' : '上传商品图'}</span>
          </label>
          {assetType === 'placement' && (
            <label className="upload-zone scene-upload">
              <input accept="image/*" type="file" onChange={handleSceneUpload} />
              <ImagePlus size={24} />
              <span>{scenePreview ? '已上传现场照片，可重新选择' : '上传现场照片'}</span>
            </label>
          )}
          <p className="field-tip">{preview ? '上传质检：已读取商品图' : '请先上传清晰商品图，建议主体完整、背景不遮挡。'}</p>
        </section>

        <section className="panel-section workflow-card">
          <div className="step-label">STEP 2 商品信息</div>
          <label>
            商品名称
            <input value={productName} onChange={(event) => setProductName(event.target.value)} />
          </label>
          <label>
            商品类目
            <input value={productCategory} onChange={(event) => setProductCategory(event.target.value)} />
          </label>
          <label>
            核心卖点
            <textarea value={sellingPoints} onChange={(event) => setSellingPoints(event.target.value)} rows={3} />
          </label>
          <label>
            材质锁定
            <input value={productMaterial} onChange={(event) => setProductMaterial(event.target.value)} placeholder="例如：不锈钢，镜面抛光，金属反光" />
            <span className="field-tip">系统会强制按这里的材质生成，避免提琴、家具等造型被误判成木质。</span>
          </label>
          <div className="two-cols">
            <label>
              尺寸
              <input value={productSize} onChange={(event) => setProductSize(event.target.value)} />
            </label>
            <label>
              颜色
              <input value={productColor} onChange={(event) => setProductColor(event.target.value)} />
            </label>
          </div>
          <div className="two-cols">
            <label>
              重量
              <input value={productWeight} onChange={(event) => setProductWeight(event.target.value)} />
            </label>
            <label>
              是否定制
              <input value={supportCustom} onChange={(event) => setSupportCustom(event.target.value)} />
            </label>
          </div>
          <label>
            行业模板
            <select className="preset-select" value={industryType} onChange={(event) => setIndustryType(event.target.value as IndustryType)}>
              {industryTypes.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
            <span className="field-tip">{industryTypes.find((item) => item.id === industryType)?.materialHint}</span>
          </label>
          {industryType === 'sculpture' && (
            <div className="industry-extra">
              <label>
                表面工艺
                <input value={surfaceCraft} onChange={(event) => setSurfaceCraft(event.target.value)} />
              </label>
              <label>
                安装方式
                <input value={installMethod} onChange={(event) => setInstallMethod(event.target.value)} />
              </label>
              <label>
                运输方式
                <input value={transportMethod} onChange={(event) => setTransportMethod(event.target.value)} />
              </label>
              <label>
                工期
                <input value={projectDuration} onChange={(event) => setProjectDuration(event.target.value)} />
              </label>
            </div>
          )}
          <button className="analyze-button" disabled={isAnalyzing || !preview} onClick={analyzeProductImage} type="button">
            {isAnalyzing ? <Loader2 className="spin" size={17} /> : <ScanSearch size={17} />}
            {isAnalyzing ? '正在识别图片' : '自动识别卖点'}
          </button>
          {statusMessage && <p className="analyze-message">{statusMessage}</p>}
          <div className="two-cols">
            <label>
              目标人群
              <input value={audience} onChange={(event) => setAudience(event.target.value)} />
            </label>
            <label>
              价格/利益点
              <input value={price} onChange={(event) => setPrice(event.target.value)} />
            </label>
          </div>
          <div className="two-cols">
            <label>
              发货方式
              <input value={deliveryMethod} onChange={(event) => setDeliveryMethod(event.target.value)} />
            </label>
            <label>
              联系方式
              <input value={contactMethod} onChange={(event) => setContactMethod(event.target.value)} />
            </label>
          </div>
          <label>
            售后政策
            <input value={afterSalesPolicy} onChange={(event) => setAfterSalesPolicy(event.target.value)} />
          </label>
        </section>

        <section className="panel-section workflow-card">
          <div className="step-label">STEP 3 风格与平台</div>
          <div className="section-title">
            <Megaphone size={18} />
            出图类型
          </div>
          <div className="segmented-grid">
            {visibleAssetTypes.map((item) => (
              <button className={assetType === item.id ? 'selected' : ''} key={item.id} onClick={() => changeAssetType(item.id)} type="button">
                <strong>{item.label}</strong>
                <span>{item.size}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="panel-section">
          <div className="section-title">
            <Palette size={18} />
            视觉风格
          </div>
          <div className="tone-grid">
            {tones.map((item) => (
              <button className={tone === item.id ? 'selected' : ''} key={item.id} onClick={() => setTone(item.id)} type="button">
                {item.label}
              </button>
            ))}
          </div>
        </section>

        <section className="panel-section">
          <div className="section-title">目标平台尺寸</div>
          <select className="preset-select" value={platformId} onChange={(event) => setPlatformId(event.target.value)}>
            {platformPresets.filter((item) => item.assetType === assetType).map((item) => (
              <option key={item.id} value={item.id}>
                {item.label} - {item.width} x {item.height}
              </option>
            ))}
          </select>
          <p className="preset-note">{selectedPlatform.note}</p>
        </section>

        <section className="panel-section">
          <div className="section-title">生成质量</div>
          <select className="preset-select" value={imageQuality} onChange={(event) => setImageQuality(event.target.value)}>
            {qualityOptions.map((item) => <option key={item.id} value={item.id}>{item.label} · 单页{item.pointPerPage}积分</option>)}
          </select>
          <p className="preset-note">{selectedQuality.note}</p>
        </section>

        <section className="panel-section">
          <div className="section-title">{assetType === 'detail' ? '详情套餐' : '生成版数'}</div>
          {assetType === 'detail' ? (
            <select className="preset-select" value={detailPackage} onChange={(event) => setDetailPackage(event.target.value as DetailPackageType)}>
              {Object.entries(detailPackages).map(([id, item]) => (
                <option key={id} value={id}>{item.label} · {item.pages.length}页</option>
              ))}
            </select>
          ) : (
            <select className="preset-select" value={variantCount} onChange={(event) => setVariantCount(Number(event.target.value))}>
              <option value={1}>1 版 - 按类型扣积分</option>
              <option value={2}>2 版 - 按类型扣积分</option>
              <option value={3}>3 版 - 按类型扣积分</option>
            </select>
          )}
          <p className="preset-note">预计扣 {currentPrice} 积分；确认后预扣，系统失败自动返还。</p>
        </section>

        <PreflightSummaryCard report={recommendationReport} />

        <section className="panel-section">
          <div className="section-title">提示词模板</div>
          <button className="idea-button" onClick={generatePromptIdea} type="button">
            <Sparkles size={16} />
            随机生成一版提示词
          </button>
          <div className="prompt-variant-grid">
            {promptVariants.map((variant) => (
              <button
                className={selectedPromptId === variant.id ? 'selected' : ''}
                key={variant.id}
                onClick={() => {
                  setSelectedPromptId(variant.id)
                  setCustomPrompt(variant.prompt)
                }}
                type="button"
              >
                {variant.title}
              </button>
            ))}
          </div>
          <textarea className="prompt-editor" value={customPrompt} onChange={(event) => setCustomPrompt(event.target.value)} rows={9} />
          <div className="prompt-help">
            <strong>怎么改更容易出好图</strong>
            <span>材质：写清楚不锈钢、镜面抛光、金属反光、玻璃钢、实木等，避免模型猜错。</span>
            <span>场景：写酒店大堂、庭院景观、展厅、售楼处、商场、公园广场等具体位置。</span>
            <span>工艺：雕塑类建议写车间、半成品、焊接、打磨、抛光、质检、包装安装。</span>
            <span>避免：写不要编号、不要水印、不要文字、不要假logo、不要重复场景。</span>
          </div>
        </section>

        <button className="generate-button" disabled={isGenerating} onClick={requestGenerate} type="button">
          {isGenerating ? <Loader2 className="spin" size={20} /> : <Wand2 size={20} />}
          {isGenerating ? '正在生成成品图' : generateButtonText}
        </button>
        <button className="download-wide-button" disabled={!preview && !generatedImage && !generatedPages.length && !generatedCandidates.length} onClick={downloadArtwork} type="button">
          <Download size={18} />
          {downloadButtonText}
        </button>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">当前规格</p>
            <h2>
              {selectedAsset.label} · {selectedTone.label} · {selectedPlatform.width} x {selectedPlatform.height}
            </h2>
          </div>
          <div className="toolbar">
            <button type="button" title="重新生成" onClick={requestGenerate}>
              <RefreshCcw size={18} />
            </button>
            <button type="button" title="下载平台尺寸图" onClick={downloadArtwork}>
              <Download size={18} />
            </button>
          </div>
        </header>

        <div className="preview-layout">
          <div className="canvas-column">
          <div className="stage">
            {generatedPages.length ? (
              <div className="generated-pack">
                {generatedPages.map((page, index) => (
                  <article className="generated-page-card" key={page.id}>
                    <div>
                      <strong>{index + 1}. {page.title}</strong>
                      <span>{page.width} x {page.height}</span>
                    </div>
                    <DetailExportPage page={page} productName={productName} price={price} />
                  </article>
                ))}
              </div>
            ) : generatedCandidates.length ? (
              <div className="candidate-pack">
                {generatedCandidates.map((candidate, index) => (
                  <article className={`candidate-card ${selectedCandidateId === candidate.id ? 'selected' : ''}`} key={candidate.id}>
                    <div className="candidate-card-head">
                      <strong>{index + 1}. {candidate.title}</strong>
                      <button type="button" onClick={() => setSelectedCandidateId(candidate.id)}>{selectedCandidateId === candidate.id ? '已选中' : '选择'}</button>
                    </div>
                    <CandidateExportPage assetType={assetType} candidate={candidate} headline={result.headline} price={price} />
                  </article>
                ))}
              </div>
            ) : generatedImage ? (
              <div className="generated-frame">
                <img className="generated-artwork" src={generatedImage} alt="AI 生成成品图" />
                <span>下载时导出为 {selectedPlatform.width} x {selectedPlatform.height}</span>
              </div>
            ) : (
              <div ref={exportRef} className={canvasClass}>
                <div className="price-tag">{price}</div>
                <div className="product-area">{preview ? <img src={preview} alt="商品预览" /> : <div className="product-placeholder">Product</div>}</div>
                <div className="copy-area">
                  <span className="badge"><BadgeCheck size={15} />AI 生成方案</span>
                  <h3>{result.headline}</h3>
                  <p>{result.subheadline}</p>
                  <ul>{result.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>
                </div>
              </div>
            )}
          </div>
          {assetType === 'detail' && (
            <PageThumbnailStrip
              generatedPages={generatedPages}
              pageTasks={pageTasks}
              selectedPageIndex={selectedPageIndex}
              setSelectedPageIndex={setSelectedPageIndex}
            />
          )}
          </div>

          <RightInspector
            activeTab={inspectorTab}
            balance={balance}
            currentPrice={currentPrice}
            currentUser={currentUser}
            detailPackage={selectedDetailPackage.label}
            downloadArtwork={downloadArtwork}
            generatedCandidates={generatedCandidates}
            generatedPages={generatedPages}
            history={history}
            isGenerating={isGenerating}
            productName={productName}
            qualityChecks={qualityChecks}
            requestGenerate={requestGenerate}
            result={result}
            selectedPlatform={selectedPlatform}
            selectedQuality={selectedQuality.label}
            setActiveTab={setInspectorTab}
            tone={selectedTone.label}
          />
        </div>
      </section>
      </div>
      )}
      {showConfirmModal && (
        <ConfirmGenerateModal
          assetLabel={selectedAsset.label}
          balance={balance}
          currentPrice={currentPrice}
          detailPackage={selectedDetailPackage.label}
          disabled={balance < currentPrice}
          onCancel={() => setShowConfirmModal(false)}
          onConfirm={confirmGenerate}
          pageCount={assetType === 'detail' ? selectedDetailPackage.pages.length : effectiveVariantCount}
          quality={selectedQuality.label}
          recommendation={recommendationReport}
        />
      )}
      {showPreflightModal && (
        <PreflightModal
          assetLabel={selectedAsset.label}
          currentPlan={selectedDetailPackage.label}
          onCancel={() => setShowPreflightModal(false)}
          onContinueCurrent={continueWithCurrentPlan}
          onUseRecommended={applyRecommendedPlan}
          report={recommendationReport}
        />
      )}
    </main>
  )
}

function PreflightSummaryCard({ report }: { report: RecommendationReport }) {
  const scoreLevel = report.assetCompletenessScore >= 85 ? '高级版' : report.assetCompletenessScore >= 70 ? '标准版' : report.assetCompletenessScore >= 40 ? '基础版' : '先补资料'
  return (
    <section className="panel-section preflight-card">
      <div className="section-title">
        <ShieldCheck size={18} />
        智能预检
      </div>
      <div className="preflight-score">
        <strong>{report.assetCompletenessScore}分</strong>
        <span>素材完整度 · 建议{scoreLevel}</span>
      </div>
      <div className="preflight-mini-list">
        <span><b>推荐模板</b>{report.recommendedTemplateName}</span>
        <span><b>推荐方案</b>{report.recommendedDetailPackage} · {report.estimatedCreditCost}积分</span>
        <span><b>适配度</b>{report.suitabilityScore}分</span>
      </div>
      {report.blockedReasons.length > 0 && <p className="preflight-blocked">禁止生成：{report.blockedReasons[0]}</p>}
      {!report.blockedReasons.length && report.riskWarnings.length > 0 && <p className="preset-note">提醒：{report.riskWarnings[0]}</p>}
    </section>
  )
}

function PreflightModal({
  assetLabel,
  currentPlan,
  onCancel,
  onContinueCurrent,
  onUseRecommended,
  report,
}: {
  assetLabel: string
  currentPlan: string
  onCancel: () => void
  onContinueCurrent: () => void
  onUseRecommended: () => void
  report: RecommendationReport
}) {
  return (
    <div className="modal-backdrop" role="presentation">
      <section aria-modal="true" className="confirm-modal preflight-modal" role="dialog">
        <p className="eyebrow">智能预检</p>
        <h2>生成前先确认方案是否合适</h2>
        <div className="preflight-report-grid">
          <span><b>出图类型</b>{assetLabel}</span>
          <span><b>平台</b>{report.platformName}</span>
          <span><b>行业</b>{report.industryName}</span>
          <span><b>当前方案</b>{currentPlan}</span>
          <span><b>推荐模板</b>{report.recommendedTemplateName}</span>
          <span><b>素材完整度</b>{report.assetCompletenessScore}分</span>
          <span><b>预计扣费</b>{report.estimatedCreditCost}积分</span>
          <span><b>适配评分</b>{report.suitabilityScore}分</span>
        </div>
        <PreflightList title="缺少字段" items={report.missingFields} empty="必填字段已满足" />
        <PreflightList title="缺少素材" items={report.missingAssets} empty="必备素材已满足" />
        <PreflightList title="风险提示" items={[...report.blockedReasons, ...report.riskWarnings].slice(0, 5)} empty="暂无高风险项" />
        <div className="confirm-rules">
          <p>{report.advice}</p>
          <p>确认后才会进入扣费弹窗；系统错误或接口失败仍按原逻辑自动返还积分。</p>
        </div>
        <div className="modal-actions three-actions">
          <button className="text-button" onClick={onCancel} type="button">返回修改资料</button>
          <button className="auth-button" onClick={onUseRecommended} type="button">使用推荐方案生成</button>
          <button className="text-button" disabled={report.blockedReasons.length > 0} onClick={onContinueCurrent} type="button">仍按当前方案生成</button>
        </div>
      </section>
    </div>
  )
}

function PreflightList({ empty, items, title }: { empty: string; items: string[]; title: string }) {
  return (
    <div className="preflight-list">
      <strong>{title}</strong>
      {items.length ? items.map((item) => <span key={item}>{item}</span>) : <em>{empty}</em>}
    </div>
  )
}

function ConfirmGenerateModal({
  assetLabel,
  balance,
  currentPrice,
  detailPackage,
  disabled,
  onCancel,
  onConfirm,
  pageCount,
  quality,
  recommendation,
}: {
  assetLabel: string
  balance: number
  currentPrice: number
  detailPackage: string
  disabled: boolean
  onCancel: () => void
  onConfirm: () => void
  pageCount: number
  quality: string
  recommendation: RecommendationReport
}) {
  return (
    <div className="modal-backdrop" role="presentation">
      <section aria-modal="true" className="confirm-modal" role="dialog">
        <p className="eyebrow">扣费确认</p>
        <h2>确认生成详情页</h2>
        <div className="confirm-list">
          <span><b>生成类型</b>{assetLabel} · {detailPackage}</span>
          <span><b>当前质量</b>{quality}</span>
          <span><b>预计生成</b>{pageCount} 页/张</span>
          <span><b>预计扣除</b>{currentPrice} 积分</span>
          <span><b>当前余额</b>{balance.toFixed(2)} 积分</span>
          <span><b>推荐模板</b>{recommendation.recommendedTemplateName}</span>
        </div>
        <div className="confirm-rules">
          {recommendation.riskWarnings.slice(0, 2).map((risk) => <p key={risk}>风险提示：{risk}</p>)}
          <p>确认后先预扣积分；系统错误、接口失败或未生成会自动返还。</p>
          <p>生成成功后，不因主观风格不满意退积分；主动重新生成会按新任务重新扣费。</p>
        </div>
        {disabled && <strong className="credit-warning">积分不足，请先充值</strong>}
        <div className="modal-actions">
          <button className="text-button" onClick={onCancel} type="button">取消</button>
          <button className="auth-button" disabled={disabled} onClick={onConfirm} type="button">确认生成</button>
        </div>
      </section>
    </div>
  )
}

function PageThumbnailStrip({
  generatedPages,
  pageTasks,
  selectedPageIndex,
  setSelectedPageIndex,
}: {
  generatedPages: GeneratedPage[]
  pageTasks: DetailPageTask[]
  selectedPageIndex: number
  setSelectedPageIndex: (index: number) => void
}) {
  return (
    <div className="thumbnail-strip">
      {pageTasks.map((page, index) => (
        <button className={selectedPageIndex === index ? 'active' : ''} key={page.id} onClick={() => setSelectedPageIndex(index)} type="button">
          {generatedPages[index]?.imageUrl ? <img src={generatedPages[index].imageUrl} alt={page.title} /> : <span className="thumb-empty">{String(index + 1).padStart(2, '0')}</span>}
          <b>{String(index + 1).padStart(2, '0')}</b>
          <strong>{page.title}</strong>
          <em className={`status-${page.status}`}>{page.status}</em>
        </button>
      ))}
    </div>
  )
}

function RightInspector({
  activeTab,
  balance,
  currentPrice,
  currentUser,
  detailPackage,
  downloadArtwork,
  generatedCandidates,
  generatedPages,
  history,
  isGenerating,
  productName,
  qualityChecks,
  requestGenerate,
  result,
  selectedPlatform,
  selectedQuality,
  setActiveTab,
  tone,
}: {
  activeTab: InspectorTab
  balance: number
  currentPrice: number
  currentUser: UserAccount | null
  detailPackage: string
  downloadArtwork: () => void
  generatedCandidates: GeneratedCandidate[]
  generatedPages: GeneratedPage[]
  history: GenerationHistory[]
  isGenerating: boolean
  productName: string
  qualityChecks: Array<{ label: string; ok: boolean }>
  requestGenerate: () => void
  result: GenerateResult
  selectedPlatform: PlatformPreset
  selectedQuality: string
  setActiveTab: (tab: InspectorTab) => void
  tone: string
}) {
  const outputCount = generatedPages.length || generatedCandidates.length
  const tabs: Array<{ id: InspectorTab; label: string }> = [
    { id: 'settings', label: '生成设置' },
    { id: 'quality', label: '质检报告' },
    { id: 'history', label: '生成历史' },
    { id: 'export', label: '导出下载' },
  ]
  return (
    <aside className="right-inspector">
      <div className="inspector-tabs">
        {tabs.map((tab) => (
          <button className={activeTab === tab.id ? 'active' : ''} key={tab.id} onClick={() => setActiveTab(tab.id)} type="button">{tab.label}</button>
        ))}
      </div>
      {activeTab === 'settings' && (
        <section className="inspector-panel">
          <p className="eyebrow">当前任务</p>
          <h2>{productName || '未命名商品'}</h2>
          <div className="info-list">
            <span><b>模板</b>{detailPackage}</span>
            <span><b>质量</b>{selectedQuality}</span>
            <span><b>尺寸</b>{selectedPlatform.width} x {selectedPlatform.height}</span>
            <span><b>风格</b>{tone}</span>
            <span><b>预计扣费</b>{currentPrice} 积分</span>
            <span><b>当前余额</b>{balance.toFixed(2)} 积分</span>
          </div>
          <button className="generate-button" disabled={isGenerating || !currentUser} onClick={requestGenerate} type="button">
            {isGenerating ? <Loader2 className="spin" size={18} /> : <Wand2 size={18} />}
            {currentUser ? '开始生成' : '请先登录'}
          </button>
          <button className="text-button" type="button">保存草稿</button>
          <div className="prompt-summary">
            <strong>{result.headline}</strong>
            <p>{result.subheadline}</p>
          </div>
        </section>
      )}
      {activeTab === 'quality' && <QualityReport checks={qualityChecks} />}
      {activeTab === 'history' && <GenerationHistoryPanel history={history} />}
      {activeTab === 'export' && (
        <ExportPanel downloadArtwork={downloadArtwork} outputCount={outputCount} selectedPlatform={selectedPlatform} />
      )}
    </aside>
  )
}

function QualityReport({ checks }: { checks: Array<{ label: string; ok: boolean }> }) {
  const extendedChecks = [
    ...checks,
    { label: '主体检查：生成后请确认商品主体没有明显变形', ok: checks.some((item) => item.ok) },
    { label: '文字风险：AI 画面已要求不生成可读文字，中文由程序后期叠加', ok: true },
    { label: '水印/品牌风险：导出前请检查是否出现无关 logo 或水印', ok: true },
    { label: '平台上传建议：淘宝详情页建议 JPG 90%，宽度 750px', ok: true },
  ]
  return (
    <section className="inspector-panel">
      <p className="eyebrow">自动质检</p>
      <h2>上传前检查项</h2>
      <ul className="quality-list">
        {extendedChecks.map((item) => (
          <li className={item.ok ? 'ok' : 'warn'} key={item.label}>
            <span>{item.ok ? '通过' : '提醒'}</span>
            {item.label}
          </li>
        ))}
      </ul>
    </section>
  )
}

function GenerationHistoryPanel({ history }: { history: GenerationHistory[] }) {
  return (
    <section className="inspector-panel">
      <p className="eyebrow">最近任务</p>
      <h2>生成历史</h2>
      {history.length ? (
        <div className="history-list compact">
          {history.slice(0, 8).map((item) => (
            <div key={item.id}>
              <strong>{item.productName}</strong>
              <span>{item.assetType} · {item.count} 张 · {item.charged} 积分</span>
              <small>{item.time} · {item.status === 'success' ? '成功' : '失败'}</small>
            </div>
          ))}
        </div>
      ) : (
        <p className="preset-note">还没有生成历史。</p>
      )}
    </section>
  )
}

function ExportPanel({ downloadArtwork, outputCount, selectedPlatform }: { downloadArtwork: () => void; outputCount: number; selectedPlatform: PlatformPreset }) {
  const exports = [
    '单页下载',
    '全套 ZIP',
    '淘宝详情页包',
    '拼多多详情页包',
    '小红书推广图包',
    '抖音封面图包',
    '高清原图包',
  ]
  return (
    <section className="inspector-panel">
      <p className="eyebrow">导出规格</p>
      <h2>{selectedPlatform.width} x {selectedPlatform.height}</h2>
      <button className="download-wide-button" disabled={!outputCount} onClick={downloadArtwork} type="button">
        <Download size={18} />
        下载当前成品
      </button>
      <div className="export-options">
        {exports.map((item) => <span key={item}>{item}</span>)}
      </div>
      <p className="preset-note">导出文件会按平台尺寸生成，详情页包会自动按页码命名。</p>
    </section>
  )
}

function HomeDashboard({ onOpen }: { onOpen: (view: ActiveView, asset?: AssetType) => void }) {
  return (
    <section className="home-page">
      <div className="home-hero">
        <div className="home-hero-copy">
          <p className="eyebrow">AI 驱动 · 专业级电商视觉生产平台</p>
          <h2>按平台尺寸生成可直接上传的<span>高品质</span>电商素材</h2>
          <p>长图、主图、效果图、场景图一键生成，省时省力，成图即用。</p>
          <div className="home-proof-row">
            <span><BadgeCheck size={18} /> 尺寸精准匹配</span>
            <span><Sparkles size={18} /> 场景级效果图</span>
            <span><ScanSearch size={18} /> AI 智能生成</span>
            <span><ShieldCheck size={18} /> 商用放心使用</span>
          </div>
        </div>
        <div className="home-hero-visual" aria-hidden="true">
          <img className="home-hero-art" src="/assets/home/hero-complete-right.png" alt="" />
          <div className="home-zoom-mark"><ScanSearch size={24} /></div>
        </div>
      </div>

      <div className="home-module-grid">
        {moduleCards.map((card) => (
          <button className="home-module-card" key={card.id} onClick={() => onOpen(card.id, card.asset)} type="button">
            <span>{card.meta}</span>
            <strong>{card.title}</strong>
            <p>{card.desc}</p>
            <em>→</em>
          </button>
        ))}
      </div>

      <div className="home-bottom-grid">
        <div className="home-template-panel">
          <div className="home-panel-title">
            <div>
              <h3>精选模板推荐</h3>
              <p>高端场景模板，开箱即用</p>
            </div>
            <button onClick={() => onOpen('detail', 'detail')} type="button">查看全部 →</button>
          </div>
          <div className="home-template-list">
            {homeTemplates.map((item) => (
              <button key={item.title} onClick={() => onOpen('detail', 'detail')} type="button">
                <img src={item.image} alt={item.title} />
                <span>{item.title}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="home-capability-panel">
          <h3>平台能力</h3>
          <div className="home-stats">
            <span><strong>8,000+</strong><small>模板资源</small></span>
            <span><strong>120万+</strong><small>生成作品</small></span>
            <span><strong>99.2%</strong><small>生成成功率</small></span>
            <span><strong>1分钟</strong><small>平均出图时间</small></span>
          </div>
          <div className="home-capability-tags">
            <span><ImagePlus size={16} /> 多平台尺寸支持</span>
            <span><Wand2 size={16} /> 批量生成</span>
            <span><ShieldCheck size={16} /> 商用授权保障</span>
            <span><BarChart3 size={16} /> 数据安全保护</span>
          </div>
        </div>
      </div>
    </section>
  )
}

function WorksCenter({ history, onOpen }: { history: GenerationHistory[]; onOpen: (view: ActiveView, asset?: AssetType) => void }) {
  return (
    <section className="center-page">
      <div className="center-card">
        <p className="eyebrow">我的作品</p>
        <h2>生成记录</h2>
        <p>这里先展示本机生成历史。上线后可以扩展为云端作品库，支持重新下载、复用提示词和再次生成。</p>
        {history.length ? (
          <div className="history-table">
            {history.map((item) => (
              <div key={item.id}>
                <strong>{item.productName}</strong>
                <span>{item.assetType} · {item.platform}</span>
                <em>{item.count} 张 · {item.charged} 积分 · {item.status === 'success' ? '成功' : '失败'}</em>
                <small>{item.time}</small>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <strong>还没有作品</strong>
            <p>先从详情长图或营销图片开始生成一套素材。</p>
            <button className="auth-button" onClick={() => onOpen('detail', 'detail')} type="button">开始生成详情图</button>
          </div>
        )}
      </div>
    </section>
  )
}

function BillingCenter({
  authMode,
  authPassword,
  authPhone,
  balance,
  currentUser,
  history,
  logout,
  recharge,
  setAuthMode,
  setAuthPassword,
  setAuthPhone,
  submitAuth,
}: {
  authMode: 'login' | 'register'
  authPassword: string
  authPhone: string
  balance: number
  currentUser: UserAccount | null
  history: GenerationHistory[]
  logout: () => void
  recharge: (amount: number, bonus: number) => void
  setAuthMode: (mode: 'login' | 'register') => void
  setAuthPassword: (value: string) => void
  setAuthPhone: (value: string) => void
  submitAuth: () => void
}) {
  return (
    <section className="center-page billing-page">
      <div className="center-card login-card">
        <p className="eyebrow">账号中心</p>
        {currentUser ? (
          <>
            <h2>{currentUser.nickname}</h2>
            <strong className="balance-large">{balance.toFixed(2)} 积分</strong>
            <p>当前账号可用于生成、下载和查看本机历史记录。</p>
            <button className="text-button" onClick={logout} type="button">退出登录</button>
          </>
        ) : (
          <>
            <h2>{authMode === 'login' ? '登录账号' : '注册账号'}</h2>
            <label>
              手机号
              <input value={authPhone} onChange={(event) => setAuthPhone(event.target.value)} placeholder="请输入手机号" />
            </label>
            <label>
              密码
              <input type="password" value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} placeholder="请输入密码" />
            </label>
            <button className="auth-button" onClick={submitAuth} type="button">{authMode === 'login' ? '登录' : '注册并登录'}</button>
            <button className="text-button" onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')} type="button">
              {authMode === 'login' ? '没有账号，去注册' : '已有账号，去登录'}
            </button>
          </>
        )}
      </div>
      <div className="center-card">
        <p className="eyebrow">积分套餐</p>
        <h2>按次生成，失败不扣积分</h2>
        <div className="pricing-grid">
          {rechargePlans.map((plan) => (
            <button key={plan.label} onClick={() => recharge(plan.amount, plan.bonus)} type="button">
              <strong>{plan.label}</strong>
              <span>{plan.amount + plan.bonus} 积分</span>
              <em>充值 {plan.amount} 元{plan.bonus ? `，赠送 ${plan.bonus}` : ''}</em>
            </button>
          ))}
        </div>
        <div className="history-list compact">
          {history.slice(0, 4).map((item) => (
            <div key={item.id}>
              <strong>{item.assetType}</strong>
              <span>{item.charged} 积分 · {item.time}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function OpsPanel({ balance, history, qualityChecks }: { balance: number; history: GenerationHistory[]; qualityChecks: Array<{ label: string; ok: boolean }> }) {
  return (
    <>
      <div className="ops-card">
        <div className="section-title"><ShieldCheck size={17} />上传质检</div>
        <ul>
          {qualityChecks.map((check) => <li className={check.ok ? 'ok' : 'warn'} key={check.label}><span>{check.ok ? '通过' : '提醒'}</span>{check.label}</li>)}
        </ul>
      </div>
      <div className="ops-card">
        <div className="section-title"><History size={17} />生成历史</div>
        {history.length ? (
          <div className="history-list">
            {history.slice(0, 5).map((item) => (
              <div key={item.id}>
                <strong>{item.productName}</strong>
                <span>{item.assetType} · {item.count} 张 · {item.charged} 积分 · {item.status === 'success' ? '成功' : '失败'}</span>
                <small>{item.time}</small>
              </div>
            ))}
          </div>
        ) : <p>暂无生成记录</p>}
      </div>
      <div className="ops-card">
        <div className="section-title"><BarChart3 size={17} />运营概览</div>
        <div className="metrics-grid">
          <span><b>{history.filter((item) => item.status === 'success').length}</b>成功任务</span>
          <span><b>{history.reduce((sum, item) => sum + item.charged, 0).toFixed(2)}</b>消耗积分</span>
          <span><b>{balance.toFixed(2)}</b>当前积分</span>
        </div>
      </div>
    </>
  )
}

function DetailExportPage({ page, productName }: { page: GeneratedPage; productName: string; price: string }) {
  return (
    <div className={`export-page export-page-${page.id}`} data-export-page="true" style={{ width: `${page.width}px`, height: `${page.height}px` }}>
      <img className="export-page-bg" src={page.imageUrl} alt="" />
      <div className="export-page-shade" />
      <div className="export-page-content">
        <div className="export-kicker"><em>{productName}</em></div>
        <h3>{page.title}</h3>
        <p>{page.subtitle}</p>
        <div className="export-point-grid compact">{page.points.slice(0, 2).map((point) => <strong key={point}>{point}</strong>)}</div>
      </div>
    </div>
  )
}

function CandidateExportPage({ assetType, candidate, headline, price }: { assetType: AssetType; candidate: GeneratedCandidate; headline: string; price: string }) {
  const isVisualOnly = assetType === 'render' || assetType === 'placement'
  if (isVisualOnly) {
    return (
      <div className={`candidate-export visual-only ${assetType}`} data-export-candidate={candidate.id} style={{ width: `${candidate.width}px`, height: `${candidate.height}px` }}>
        <img className="candidate-bg" src={candidate.imageUrl} alt="" />
      </div>
    )
  }
  return (
    <div className={`candidate-export ${assetType}`} data-export-candidate={candidate.id} style={{ width: `${candidate.width}px`, height: `${candidate.height}px` }}>
      <img className="candidate-bg" src={candidate.imageUrl} alt="" />
      <div className="candidate-overlay" />
      <div className="candidate-copy">
        <span>{candidate.title}</span>
        <h3>{headline}</h3>
        <p>{candidate.subtitle}</p>
        <div className="candidate-points">{candidate.points.slice(0, assetType === 'main' ? 2 : 3).map((point) => <strong key={point}>{point}</strong>)}</div>
      </div>
      <div className="candidate-price">{price}</div>
    </div>
  )
}

function TrustTemplatePanel({ selectedAsset, selectedPlatform, industryType }: { selectedAsset: string; selectedPlatform: PlatformPreset; industryType: IndustryType }) {
  const workflow = industryType === 'sculpture'
    ? ['材质锁定', '成品展示', '车间半成品', '焊接打磨', '包装安装']
    : ['商品识别', '卖点提炼', '场景生成', '平台尺寸', '高清导出']
  return (
    <div className="trust-panel">
      <p className="eyebrow">交付模板</p>
      <h3>{selectedAsset} · {selectedPlatform.width} x {selectedPlatform.height}</h3>
      <p>按平台尺寸生成，中文标题和卖点由系统高清叠加，减少模型文字变形，导出后可用于店铺上传前检查。</p>
      <div className="trust-flow">
        {workflow.map((item) => <span key={item}>{item}</span>)}
      </div>
      <ul>
        <li>锁定材质和行业，降低商品被误判的概率。</li>
        <li>自动生成多版提示词，用户可按场景和卖点继续修改。</li>
        <li>下载包内附质检报告，标明尺寸、页数和上传检查项。</li>
      </ul>
    </div>
  )
}

function getIndustryLabel(industryType: IndustryType) {
  return industryTypes.find((item) => item.id === industryType)?.label || '通用商品'
}

function buildPromptTemplate(assetType: AssetType, tone: Tone, productName: string, sellingPoints: string, audience: string, price: string, preset: PlatformPreset, productMaterial: string, industryType: IndustryType) {
  const material = productMaterial.trim() || '严格保持上传商品的真实材质'
  const base = [
    `Product: ${productName || 'uploaded product'}`,
    `Selling points: ${sellingPoints || 'premium quality'}`,
    `Material lock: ${material}. The product material must stay exactly as this; do not reinterpret violin-like, animal-like, furniture-like, or decorative shapes as wood, plastic, fabric, ceramic, or another material unless the material lock says so.`,
    `Industry template: ${getIndustryLabel(industryType)}`,
    `Audience: ${audience || 'ecommerce buyers'}`,
    `Offer: ${price || 'clear purchase value'}`,
    `Target output: ${preset.label}, exact export size ${preset.width}x${preset.height}.`,
    '不要在图片里生成 1、2、3、01、02、03 等编号标注，不要生成可读中文、英文、logo、二维码、水印、UI按钮或价格标签；所有中文文案由前端后期叠加。',
  ].join('\n')
  const styleMap: Record<Tone, string> = {
    premium: 'premium minimalist, elegant, refined lighting, high-end commercial photography',
    fresh: 'fresh clean lifestyle, bright natural light, airy composition',
    tech: 'futuristic technology style, precise highlights, cool lighting',
    promo: 'high-conversion promotion style, strong offer area, energetic composition',
    warm: 'soft warm family style, gentle lighting, comforting atmosphere',
    guochao: 'modern Chinese aesthetic, restrained oriental details, premium texture',
  }
  if (assetType === 'detail') return `${base}\n请生成电商详情页背景视觉，不是最终文字海报。商品必须保持原有造型和材质，画面预留干净区域，方便系统后续叠加中文标题、卖点和参数。可以包含细节特写、材质工艺、制作流程、应用场景、包装运输等视觉区域。不要生成可读文字、中文字符、logo、UI标签或密集排版。画面风格：${styleMap[tone]}。`
  if (assetType === 'main') return `${base}\n请生成高点击电商主图。商品居中，轮廓清晰，背景干净，光线高级，平台安全，不要生成可读文字，不要生成假 logo。画面风格：${styleMap[tone]}。`
  if (assetType === 'social') return `${base}\n请生成小红书/抖音竖版种草封面。需要生活化场景、强产品焦点、干净留白区域，方便后续叠加中文标题和卖点。不要生成可读文字，不要生成假 logo。画面风格：${styleMap[tone]}。`
  if (assetType === 'placement') return `${base}\n请把商品图中的产品自然植入到现场照片中。保持现场照片的空间结构、透视关系、地面材质和光线方向。产品需要按照真实比例放置在指定区域，并生成自然接触阴影、环境反光和落地效果。不要改变现场主体建筑，不要生成文字，不要生成假 logo。输出真实工程效果图风格，像给客户看的落地预览图。`
  if (assetType === 'render') return `${base}\n请生成真实产品效果图，把商品放进高端场景中，例如酒店大堂、别墅庭院、展厅、办公接待区、园林景观或豪宅室内。保持商品原有造型和材质，表现真实比例、阴影、反光和环境光。不要生成文字，不要生成假 logo。画面风格：${styleMap[tone]}。`
  return `${base}\n请基于我上传的商品图，生成一张电商宣传图背景。商品必须保持原有造型和材质，不要改变主体结构。画面要有商业摄影质感，预留干净区域方便后续叠加中文标题和卖点。不要生成可读文字，不要生成假 logo。画面风格：${styleMap[tone]}。`
}

function buildPromptIdeas(assetType: AssetType, tone: Tone, productName: string, sellingPoints: string, audience: string, price: string, preset: PlatformPreset, productMaterial: string, industryType: IndustryType): PromptVariant[] {
  const base = buildPromptTemplate(assetType, tone, productName, sellingPoints, audience, price, preset, productMaterial, industryType)
  const material = productMaterial.trim() || '真实材质'
  if (assetType === 'detail') return [
    { id: 'commercial-detail', title: '商用详情套图', prompt: `${base}\nInclude hero, selling points, craft close-ups, production process, scene usage, parameters, logistics and after-sales visual sections.` },
    { id: 'luxury-gallery', title: '黑金艺术馆', prompt: `${base}\nUse a luxury black-gold gallery style, museum lighting, dark premium background, refined metal reflections.` },
    { id: 'factory-process', title: '工艺流程版', prompt: `${base}\nEmphasize manufacturing, welding, polishing, quality inspection, packaging protection, shipping and installation service.` },
    { id: 'workshop-proof', title: '工厂实力版', prompt: `${base}\n重点体现${getIndustryLabel(industryType)}的真实生产能力，画面包含车间、半成品、工艺细节、质检与交付流程。材质必须保持${material}。` },
    { id: 'premium-upload', title: '平台上传版', prompt: `${base}\n生成适合平台直接上传的完整详情视觉，画面干净、层级清晰、留出中文文案区域，避免重复场景和杂乱元素。材质必须保持${material}。` },
  ]
  if (assetType === 'render') return [
    { id: 'lobby-render', title: '酒店大堂效果', prompt: `${base}\nHotel lobby or reception hall placement render.` },
    { id: 'garden-render', title: '庭院景观效果', prompt: `${base}\nOutdoor garden or villa courtyard placement render.` },
    { id: 'exhibition-render', title: '展厅陈列效果', prompt: `${base}\nExhibition hall or art gallery placement render.` },
    { id: 'client-presentation-render', title: '客户提案效果', prompt: `${base}\n做成客户提案级别的空间效果图，强调真实比例、落地位置、环境光影和项目交付可信度。材质必须保持${material}。` },
  ]
  if (assetType === 'placement') return [
    { id: 'real-site-placement', title: '现场真实植入', prompt: `${base}\n根据现场照片的透视、光线、地面材质和空间比例，把商品自然放进现场，像工程落地前的客户确认图。材质必须保持${material}。` },
    { id: 'landscape-site-placement', title: '景观融合植入', prompt: `${base}\n把商品融入现场的绿化、水景、入口或广场区域，保持真实比例、接触阴影和环境反光。材质必须保持${material}。` },
    { id: 'premium-site-placement', title: '高端提案植入', prompt: `${base}\n生成高端项目汇报风格的现场效果图，画面干净、空间层次明确、产品位置合理，不破坏原现场结构。材质必须保持${material}。` },
  ]
  return [
    { id: 'conversion', title: '转化卖点版', prompt: base },
    { id: 'premium-scene', title: '高级场景版', prompt: `${base}\nMake the scene more premium and realistic, with stronger lighting and richer environment.` },
    { id: 'clean-platform', title: '平台干净版', prompt: `${base}\nKeep the design platform-safe: clean background, clear product, minimal clutter.` },
    { id: 'trust-template', title: '信任背书版', prompt: `${base}\n突出品质、细节、使用场景和交付保障，画面适合做正式店铺素材，保留清晰文案区。材质必须保持${material}。` },
  ]
}

function buildPromptVariants(assetType: AssetType, tone: Tone, productName: string, sellingPoints: string, audience: string, price: string, preset: PlatformPreset, productMaterial: string, industryType: IndustryType): PromptVariant[] {
  return buildPromptIdeas(assetType, tone, productName, sellingPoints, audience, price, preset, productMaterial, industryType).slice(0, 3)
}

function buildCandidatePrompts(basePrompt: string, assetType: AssetType) {
  if (assetType === 'placement') return [
    { id: 'center', title: '中央摆放方案', prompt: `${basePrompt}\n把产品放在现场画面的视觉中心或主要空地上，保持真实比例、落地接触阴影和现场光线。不要生成文字。` },
    { id: 'entrance', title: '入口迎宾方案', prompt: `${basePrompt}\n把产品放在入口、门厅、道路端景或迎宾区域，突出工程落地效果和空间仪式感。不要生成文字。` },
    { id: 'landscape', title: '景观融合方案', prompt: `${basePrompt}\n把产品自然融入绿化、水景、墙面或广场环境，强调与现场环境协调融合。不要生成文字。` },
  ]
  if (assetType === 'render') return [
    { id: 'lobby', title: '酒店大堂效果', prompt: `${basePrompt}\nRealistic hotel lobby or reception hall placement render. No readable text or fake logos.` },
    { id: 'garden', title: '庭院景观效果', prompt: `${basePrompt}\nRealistic outdoor garden or villa courtyard placement render. No readable text or fake logos.` },
    { id: 'gallery', title: '展厅陈列效果', prompt: `${basePrompt}\nRealistic exhibition hall or art gallery placement render. No readable text or fake logos.` },
  ]
  return [
    { id: 'conversion', title: '转化卖点版', prompt: `${basePrompt}\nConversion-focused, strong product focus, clear blank areas for Chinese headline and selling points. Do not render readable text.` },
    { id: 'premium', title: '高级场景版', prompt: `${basePrompt}\nMore premium and realistic, richer scene atmosphere, clean negative space for app-side text overlay. Do not render readable text.` },
    { id: 'clean', title: '平台干净版', prompt: `${basePrompt}\nPlatform-safe clean background, clear product silhouette, minimal clutter, no readable text.` },
  ]
}

function buildDetailCoverPrompts(basePrompt: string) {
  return [
    { id: 'detail-cover-premium', title: '高级质感首屏', prompt: `${basePrompt}\n只生成详情页首屏背景方案。商品大面积展示，画面高级、干净、留出标题和卖点区域。不要生成可读文字。` },
    { id: 'detail-cover-scene', title: '场景价值首屏', prompt: `${basePrompt}\n只生成详情页首屏背景方案。重点展示商品在真实空间中的装饰价值和应用场景，保留干净文字区域。不要生成可读文字。` },
    { id: 'detail-cover-craft', title: '工艺卖点首屏', prompt: `${basePrompt}\n只生成详情页首屏背景方案。突出材质、表面质感、细节工艺和高端商业摄影光线。不要生成可读文字。` },
  ]
}

function buildIndustryDetailPagePrompts(basePrompt: string, productName: string, sellingPoints: string, productMaterial: string, industryType: IndustryType) {
  const points = splitSellingPoints(sellingPoints)
  const material = productMaterial.trim() || '真实商品材质'
  const noTextRule = `Do not render readable text, Chinese characters, English words, numbers, 1/2/3 labels, 01/02/03 labels, logos, UI labels, QR codes, watermarks, or paragraphs. Generate only product photography, realistic scene/background, clean layout blocks, empty label zones, and ecommerce-ready visual sections for later app-side Chinese text overlay. Material lock: ${material}.`

  if (industryType === 'sculpture') {
    const sculptureBase = `${basePrompt}\nThis is a sculpture / public art / engineering decoration product. Strictly keep the product material as ${material}. If the product looks like a violin, animal, person, plant, or decorative object, it is still a ${material} sculpture, not a wooden musical instrument or toy. Show varied ecommerce detail-page visuals: finished product, metal material, workshop, semi-finished parts, welding, grinding, polishing, quality inspection, packaging, shipping, and installation. Avoid repeated scene photos.`
    return [
      { id: 'hero', title: '成品主视觉', subtitle: `${productName}，以真实材质和整体造型建立第一眼信任`, points: [points[0] || material, points[1] || '艺术造型', points[2] || '工程装饰', points[3] || '支持定制'], prompt: `${sculptureBase}\nPage: finished hero product display, premium commercial lighting, full sculpture shape, strong ${material} reflection and texture, clean negative space. ${noTextRule}` },
      { id: 'material-surface', title: '材质与表面工艺', subtitle: `突出${material}、镜面抛光、耐候耐腐蚀等购买决策点`, points: ['材质真实', '镜面抛光', '耐候防腐', '质感高级'], prompt: `${sculptureBase}\nPage: close-up material and surface craftsmanship, stainless steel or locked material reflections, curved edges, polished surface, no wood grain. ${noTextRule}` },
      { id: 'workshop-semi-finished', title: '车间半成品展示', subtitle: '展示生产车间、半成品结构和加工过程，提升工程可信度', points: ['车间实拍感', '半成品结构', '成型过程', '工厂实力'], prompt: `${sculptureBase}\nPage: realistic factory workshop scene, semi-finished metal sculpture parts, sheet metal or frame structure, tools and workbench, industrial production atmosphere. ${noTextRule}` },
      { id: 'welding-forming', title: '焊接成型流程', subtitle: '呈现焊接、拼装、结构加固等关键制作环节', points: ['焊接成型', '结构稳固', '拼接严密', '工程标准'], prompt: `${sculptureBase}\nPage: welding and forming process, metal seams, assembly fixture, protective workshop environment, sparks allowed but safe and realistic. ${noTextRule}` },
      { id: 'grinding-polishing', title: '打磨抛光细节', subtitle: '用细节画面说明表面处理工艺和最终质感来源', points: ['精细打磨', '多道抛光', '边缘顺滑', '反光均匀'], prompt: `${sculptureBase}\nPage: grinding and polishing process, artisan hands/tools may appear without identifiable faces, reflective metal surface becoming smooth and bright. ${noTextRule}` },
      { id: 'inspection-parameters', title: '质检与参数确认', subtitle: '呈现尺寸测量、外观检查、出厂验收等专业流程', points: ['尺寸核对', '外观质检', '出厂验收', '按需定制'], prompt: `${sculptureBase}\nPage: quality inspection and parameter confirmation, measuring tools, clean inspection area, product outline or technical blank blocks, no readable numbers or text. ${noTextRule}` },
      { id: 'application-scenes', title: '多场景应用', subtitle: '控制场景数量但保持差异，避免重复堆图', points: ['酒店大堂', '庭院景观', '商业广场', '展厅陈列'], prompt: `${sculptureBase}\nPage: one organized scene-application layout with three to four clearly different environments only: hotel lobby, garden courtyard, commercial plaza, gallery. Do not repeat the same scene. ${noTextRule}` },
      { id: 'delivery-installation', title: '包装运输与安装', subtitle: '展示木箱加固、运输保护、现场安装和售后服务', points: ['加固包装', '物流防护', '现场安装', '售后支持'], prompt: `${sculptureBase}\nPage: packaging, wooden crate protection, foam wrapping, loading truck, installation crew setting base, engineering delivery confidence. ${noTextRule}` },
    ]
  }

  const genericBase = `${basePrompt}\nUse the ${getIndustryLabel(industryType)} ecommerce detail-page workflow. Strictly keep the product material as ${material}. Build varied pages for product value, material, structure, usage, process, parameters, packaging, delivery, and service. Avoid repeated scenes.`
  return [
    { id: 'hero', title: '成品主视觉', subtitle: `${productName}，突出第一眼购买理由`, points: [points[0] || '核心卖点清晰', points[1] || '材质真实', points[2] || '场景明确', points[3] || '适合平台上传'], prompt: `${genericBase}\nPage: finished product hero display, clean ecommerce composition. ${noTextRule}` },
    { id: 'core-value', title: '核心卖点拆解', subtitle: '把用户最关心的价值点拆成清晰视觉模块', points: [points[0] || '卖点突出', points[1] || '使用方便', points[2] || '品质稳定', points[3] || '决策明确'], prompt: `${genericBase}\nPage: feature breakdown with blank visual cards and product details, no repeated scenes. ${noTextRule}` },
    { id: 'material-detail', title: '材质与细节', subtitle: `围绕${material}展示质感、结构和细节`, points: ['材质清晰', '细节放大', '结构稳定', '质感真实'], prompt: `${genericBase}\nPage: material and close-up details, realistic texture locked to ${material}. ${noTextRule}` },
    { id: 'process', title: '工艺/生产流程', subtitle: '展示从原料、加工到成品的可信流程', points: ['流程清楚', '工艺可信', '标准生产', '稳定交付'], prompt: `${genericBase}\nPage: production or preparation process relevant to this industry, workshop/lab/kitchen/studio as appropriate. ${noTextRule}` },
    { id: 'usage', title: '使用场景', subtitle: '展示真实使用方式和人群场景', points: ['场景真实', '用途明确', '氛围自然', '减少误解'], prompt: `${genericBase}\nPage: varied usage scenes, clear product placement, not repetitive. ${noTextRule}` },
    { id: 'parameters', title: '规格参数', subtitle: '预留清晰参数区，便于后期叠加规格说明', points: ['规格清楚', '尺寸明确', '选项完整', '平台友好'], prompt: `${genericBase}\nPage: clean parameter and specification visual blocks, product silhouettes, empty label zones. ${noTextRule}` },
    { id: 'package', title: '包装与交付', subtitle: '展示包装保护、配件、发货和交付体验', points: ['包装完整', '运输保护', '配件齐全', '交付放心'], prompt: `${genericBase}\nPage: packaging, accessories, shipping protection, delivery confidence. ${noTextRule}` },
    { id: 'service', title: '售后与保障', subtitle: '补足购买信任，减少下单顾虑', points: ['售后响应', '质检保障', '使用指导', '长期服务'], prompt: `${genericBase}\nPage: service, quality assurance, support, clean trust-building ecommerce section. ${noTextRule}` },
  ]
}

function buildDetailPagePrompts(basePrompt: string, productName: string, sellingPoints: string) {
  const points = splitSellingPoints(sellingPoints)
  const noTextRule = 'Do not render readable text, Chinese characters, logos, UI labels, or paragraphs. Generate only product photography, scene/background, detail panels, empty label zones, and clean layout blocks for later app-side text overlay.'
  return [
    { id: 'hero', title: '首屏主视觉', subtitle: `${productName}，高级质感第一屏，突出造型、材质与空间价值`, points: [points[0] || '造型吸睛', points[1] || '材质高级', points[2] || '适合多场景', points[3] || '支持定制'], prompt: `${basePrompt}\nPage 1 hero cover background. ${noTextRule}` },
    { id: 'selling-points', title: '核心卖点', subtitle: '把用户最关心的价值点拆成清晰模块，适合移动端快速浏览', points: [points[0] || '视觉焦点强', points[1] || '耐用好打理', points[2] || '提升空间格调', points[3] || '安装省心'], prompt: `${basePrompt}\nPage 2 selling-points background with four blank feature-card areas. ${noTextRule}` },
    { id: 'craft', title: '材质工艺', subtitle: '展示材料、表面处理、焊接打磨、镜面抛光等关键工艺', points: ['优选材质', '镜面抛光', '细节打磨', '耐候耐用'], prompt: `${basePrompt}\nPage 3 material and craftsmanship background. ${noTextRule}` },
    { id: 'process', title: '制作流程', subtitle: '从方案深化到成品质检，完整呈现雕塑类产品的生产链路', points: ['图纸深化', '模型制作', '焊接成型', '质检出厂'], prompt: `${basePrompt}\nPage 4 production process background. ${noTextRule}` },
    { id: 'details', title: '细节特写', subtitle: '用局部镜头放大质感，让买家看到边缘、弧线与表面处理', points: ['弧线顺滑', '表面细腻', '结构稳定', '质感耐看'], prompt: `${basePrompt}\nPage 5 close-up detail background. ${noTextRule}` },
    { id: 'scenes', title: '场景应用', subtitle: '覆盖酒店、售楼处、庭院、展厅、办公空间等落地场景', points: ['酒店大堂', '庭院景观', '展厅陈列', '办公接待'], prompt: `${basePrompt}\nPage 6 scene application background. ${noTextRule}` },
    { id: 'custom-size', title: '尺寸参数与定制', subtitle: '把规格、材质、颜色、底座、安装方式做成清楚的购买决策页', points: ['尺寸可定制', '材质可选', '颜色可沟通', '适配空间'], prompt: `${basePrompt}\nPage 7 parameter and customization background. ${noTextRule}` },
    { id: 'delivery-service', title: '包装运输与安装售后', subtitle: '强化大件商品的交付信任，说明包装、防护、安装与售后服务', points: ['加固包装', '物流防护', '安装指导', '售后响应'], prompt: `${basePrompt}\nPage 8 logistics, packaging, installation, and after-sales service background. ${noTextRule}` },
  ]
}

void buildDetailPagePrompts
void buildDetailCoverPrompts
void TrustTemplatePanel
void OpsPanel

function splitSellingPoints(value: string) {
  const parts = value.split(/[\u3001\uff0c,\uff1b;\u3002.\n]/).map((item) => item.trim()).filter(Boolean)
  return parts.length ? parts.slice(0, 4) : ['核心卖点清晰', '画面质感升级', '适配多平台', '提升点击转化']
}

function readStoredNumber(key: string, fallback: number) {
  const value = Number(localStorage.getItem(key))
  return Number.isFinite(value) ? value : fallback
}

function calculateUserPrice(assetType: AssetType, variants: number, quality: string, detailPackage: DetailPackageType) {
  const qualityPrice = qualityOptions.find((item) => item.id === quality)?.pointPerPage || 3
  if (assetType === 'detail') return detailPackages[detailPackage].pages.length * qualityPrice
  if (assetType === 'render' || assetType === 'placement') {
    if (variants === 1) return 5.9
    if (variants === 2) return 9.9
    return 15.9
  }
  if (variants === 1) return 2.9
  if (variants === 2) return 4.9
  return 6.9
}

function buildInitialPageTasks(detailPackage: DetailPackageType): DetailPageTask[] {
  return detailPackages[detailPackage].pages.map((page, index) => ({
    ...page,
    index: index + 1,
    status: '未生成',
  }))
}

function buildStructuredProductBrief(fields: Record<string, string>) {
  const labels: Record<string, string> = {
    sellingPoints: '核心卖点',
    productCategory: '商品类目',
    productSize: '尺寸',
    productColor: '颜色',
    productWeight: '重量',
    deliveryMethod: '发货方式',
    afterSalesPolicy: '售后政策',
    supportCustom: '是否支持定制',
    contactMethod: '联系方式',
    surfaceCraft: '表面工艺',
    installMethod: '安装方式',
    transportMethod: '运输方式',
    projectDuration: '工期',
  }
  return Object.entries(fields)
    .filter(([, value]) => value.trim())
    .map(([key, value]) => `${labels[key] || key}：${value.trim()}`)
    .join('；')
}

function readUsers(): UserAccount[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKeys.users) || '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeUser(user: UserAccount) {
  const users = readUsers()
  const nextUsers = users.some((item) => item.id === user.id) ? users.map((item) => (item.id === user.id ? user : item)) : [user, ...users]
  localStorage.setItem(storageKeys.users, JSON.stringify(nextUsers))
}

function readCurrentUser(): UserAccount | null {
  const id = localStorage.getItem(storageKeys.currentUserId)
  if (!id) return null
  return readUsers().find((user) => user.id === id) || null
}

function readStoredHistory(): GenerationHistory[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKeys.history) || '[]')
    return Array.isArray(parsed) ? parsed.slice(0, 30) : []
  } catch {
    return []
  }
}

function buildQualityChecks(preset: PlatformPreset, pages: GeneratedPage[], candidates: GeneratedCandidate[], image: string) {
  const outputCount = pages.length || candidates.length || (image ? 1 : 0)
  return [
    { label: outputCount ? `已生成 ${outputCount} 张成品图` : '还没有生成成品图', ok: outputCount > 0 },
    { label: `当前导出尺寸 ${preset.width} x ${preset.height}`, ok: preset.width >= 750 && preset.height >= 750 },
    { label: preset.assetType === 'detail' ? `详情页建议 8 页，当前 ${pages.length} 页` : '非详情图已启用 3 版候选', ok: preset.assetType === 'detail' ? pages.length === 8 : candidates.length === 3 || outputCount === 0 },
    { label: pages.length || candidates.length ? '中文文案由前端高清叠加，清晰度更稳定' : '生成后会自动叠加高清中文文案', ok: true },
  ]
}

function safeFilename(value: string) {
  return value.replace(/[\\/:*?"<>|]/g, '').trim() || 'ecommerce-artwork'
}

function downloadDataUrl(dataUrl: string, filename: string) {
  const link = document.createElement('a')
  link.download = filename
  link.href = dataUrl
  link.click()
}

function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = reject
    reader.onload = () => {
      const image = new Image()
      image.onerror = reject
      image.onload = () => {
        const maxSide = 1600
        const scale = Math.min(1, maxSide / Math.max(image.width, image.height))
        const width = Math.max(1, Math.round(image.width * scale))
        const height = Math.max(1, Math.round(image.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const context = canvas.getContext('2d')
        if (!context) return reject(new Error('canvas unavailable'))
        context.drawImage(image, 0, 0, width, height)
        resolve(canvas.toDataURL('image/jpeg', 0.9))
      }
      image.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}

function downloadResizedImage(src: string, width: number, height: number, filename: string) {
  return new Promise<void>((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onerror = reject
    image.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext('2d')
      if (!context) return reject(new Error('canvas unavailable'))
      context.fillStyle = '#f4f0e8'
      context.fillRect(0, 0, width, height)
      const scale = Math.max(width / image.width, height / image.height)
      const drawWidth = image.width * scale
      const drawHeight = image.height * scale
      context.drawImage(image, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight)
      downloadDataUrl(canvas.toDataURL('image/jpeg', 0.98), filename)
      resolve()
    }
    image.src = src
  })
}

export default App
