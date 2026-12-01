<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { ArrowRight, Check, FolderOpened, Picture } from '@element-plus/icons-vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { useRoute } from 'vue-router'
import ReferenceUploader from '@/components/custom/ReferenceUploader.vue'
import ModelFileUploader from '@/components/custom/ModelFileUploader.vue'
import UploadModeSwitch from '@/components/custom/UploadModeSwitch.vue'
import ReliefPreview from '@/components/custom/ReliefPreview.vue'
import QstyleCard from '@/components/custom/QstyleCard.vue'
import ModelGenerateDialog from '@/components/custom/ModelGenerateDialog.vue'
import NoteAttachmentUploader from '@/components/custom/NoteAttachmentUploader.vue'
import { isMockMode, submitCustomOrder, uploadModelFile, uploadReferenceImage } from '@/api/custom'
import { useCustomFlow } from '@/composables/useCustomFlow'
import { useModelUpload } from '@/composables/useModelUpload'
import { getProductById } from '@/services/catalog'
import type { ReferenceFile } from '@/types/upload'
import {
  MODEL_ARCHIVE_LABEL,
  MODEL_FILE_FORMAT_LABEL,
  formatModelFileSize,
  getModelFileKind,
} from '@/utils/modelFile'
import { readStorage, STORAGE_KEYS, writeStorage } from '@/utils/storage'

const ModelViewer = defineAsyncComponent(() => import('@/components/store/ModelViewer.vue'))
const LocalModelViewer = defineAsyncComponent(
  () => import('@/components/custom/LocalModelViewer.vue'),
)

const GUIDE_PHOTO = '/images/custom/reference-photo.jpg'
const GUIDE_MODEL = '/images/custom/reference-model.jpg'

const route = useRoute()

/** 定制入口：照片生成 / 自有模型，共用一个页面 */
const mode = ref<'photo' | 'model'>('photo')

/** 上传组件输出的参考图（含上传状态与后端文件 ID） */
const references = ref<ReferenceFile[]>([])
/** 首张参考图的本地预览（独立于上传组件，避免组件收回 ObjectURL 后预览失效） */
const previewSrc = ref('')
const uploaderRef = ref<InstanceType<typeof ReferenceUploader> | null>(null)

const hasUpload = computed(() => references.value.length > 0)
const readyReferences = computed(() =>
  references.value.filter((item) => item.status === 'done' && item.referenceId),
)
const uploadingCount = computed(
  () => references.value.filter((item) => item.status === 'uploading').length,
)
const failedCount = computed(
  () => references.value.filter((item) => item.status === 'error').length,
)
const canSubmitPhoto = computed(
  () =>
    readyReferences.value.length > 0 &&
    uploadingCount.value === 0 &&
    failedCount.value === 0,
)

/* ---------------- 自有模型文件 ---------------- */

const {
  files: modelFiles,
  rejects: modelRejects,
  max: modelMax,
  count: modelCount,
  totalSizeText: modelTotalSize,
  uploadingCount: modelUploadingCount,
  failedCount: modelFailedCount,
  doneCount: modelDoneCount,
  readyIds: modelFileIds,
  previewFile: modelPreviewFile,
  canSubmit: canSubmitModel,
  addFiles: addModelFiles,
  removeItem: removeModelItem,
  retryItem: retryModelItem,
  clearAll: clearModelFiles,
  dismissRejects,
  reset: resetModelUpload,
} = useModelUpload({ uploader: uploadModelFile })

/** 列表第一个文件：用来展示格式 / 大小 / 不可预览说明 */
const modelPrimaryFile = computed(() => modelFiles.value[0] ?? null)

const canSubmit = computed(() =>
  mode.value === 'photo' ? canSubmitPhoto.value : canSubmitModel.value,
)

const pageTitle = computed(() =>
  mode.value === 'photo' ? '上传照片，生成你的 3D 模型' : '上传模型文件，直接进入打印',
)
const pageNote = computed(() =>
  mode.value === 'photo'
    ? '上传参考图后自动生成 Q 版形象，确认效果即可一键出 3D 模型并下单。'
    : '已有 STL / STEP / OBJ / 3MF 文件？上传后由工坊核对结构与壁厚，直接报价打印。',
)

const product = computed(() => {
  const id = route.query.product
  return getProductById(typeof id === 'string' ? id : null)
})

/* ---------------- Q 版 + 3D 流程 ---------------- */

const {
  qstylePhase,
  qstyleProgress,
  qstyleImage,
  qstyleError,
  qstyleLocal,
  qstyleBusy,
  qstyleReady,
  modelingPhase,
  modelingProgress,
  modelingBusy,
  modelingModelUrl,
  modelingErrorMessage,
  retryModeling,
  modelDialogVisible,
  modelRequesting,
  regenerateQstyle,
  useLocalQstyle,
  openModelDialog,
  confirmModelGenerate,
  resetFlow,
} = useCustomFlow({
  references,
  referenceIds: () => readyReferences.value.map((item) => item.referenceId!),
  productId: () => product.value?.id,
  onError: (message) => ElMessage.error(message),
})

/* ---------------- 预览图 ---------------- */

watch(
  () => references.value[0]?.uid,
  () => {
    if (previewSrc.value.startsWith('blob:')) URL.revokeObjectURL(previewSrc.value)
    const first = references.value[0]
    previewSrc.value = first ? URL.createObjectURL(first.file) : ''
  },
)

onBeforeUnmount(() => {
  if (previewSrc.value.startsWith('blob:')) URL.revokeObjectURL(previewSrc.value)
})

/* ---------------- 上传提示 ---------------- */

const guideVisible = ref(!readStorage<boolean>(STORAGE_KEYS.guideSeen, false))

/** 上传说明只属于照片模式：切到自有模型时立即关闭，避免遮挡上传区 */
watch(mode, (value) => {
  if (value === 'model') guideVisible.value = false
})

function markGuideSeen() {
  writeStorage(STORAGE_KEYS.guideSeen, true)
}

function dismissGuide() {
  markGuideSeen()
  guideVisible.value = false
}

function startUpload() {
  dismissGuide()
  void nextTick(() => uploaderRef.value?.openPicker())
}

function openGuide() {
  guideVisible.value = true
}

/* ---------------- 生成订单 ---------------- */

const dialogVisible = ref(false)
const submitting = ref(false)
const orderId = ref('')
const orderNo = ref('')
const formRef = ref<FormInstance>()
const form = reactive({
  name: '',
  phone: '',
  address: '',
  note: '',
})

/* ---------------- 尺寸 ---------------- */

/** 常用成品尺寸；CUSTOM 表示自己填 */
const SIZE_OPTIONS = ['7cm', '8cm', '10cm', '12cm', '15cm'] as const
const SIZE_CUSTOM = 'custom'
const DEFAULT_SIZE: string = SIZE_OPTIONS[0]

const sizeChoice = ref<string>(DEFAULT_SIZE)
/** 自定义尺寸只存数字，单位由前端统一补 cm */
const customSize = ref('')

const isCustomSize = computed(() => sizeChoice.value === SIZE_CUSTOM)

/** 最终提交的尺寸文案；自定义未填时为空，用于拦截提交 */
const finalSize = computed(() => {
  if (!isCustomSize.value) return sizeChoice.value
  const value = Number(customSize.value)
  if (!customSize.value || !Number.isFinite(value) || value <= 0) return ''
  return `${value}cm`
})

function selectSize(value: string) {
  sizeChoice.value = value
}

/** 只允许数字和一个小数点，避免粘进 “18cm” 后拼成 18cmcm */
function onCustomSizeInput(raw: string) {
  const cleaned = raw.replace(/[^\d.]/g, '').replace(/^(\d*\.\d*).*$/, '$1')
  customSize.value = cleaned.slice(0, 5)
}

/* ---------------- 备注附件 ---------------- */

const attachments = ref<ReferenceFile[]>([])
const readyAttachments = computed(() =>
  attachments.value.filter((item) => item.status === 'done' && item.referenceId),
)
const attachmentUploading = computed(
  () => attachments.value.filter((item) => item.status === 'uploading').length,
)
const attachmentFailed = computed(
  () => attachments.value.filter((item) => item.status === 'error').length,
)

const rules: FormRules = {
  name: [{ required: true, message: '请填写联系人', trigger: 'blur' }],
  phone: [
    { required: true, message: '请填写手机号', trigger: 'blur' },
    { pattern: /^1[3-9]\d{9}$/, message: '手机号格式不正确', trigger: 'blur' },
  ],
  address: [{ required: true, message: '请填写收货地址', trigger: 'blur' }],
}

function openDialog() {
  if (mode.value === 'photo') {
    if (!hasUpload.value) {
      ElMessage.warning('请先上传一张参考图')
      return
    }
    if (uploadingCount.value > 0) {
      ElMessage.warning('参考图还在上传，请稍候')
      return
    }
    if (failedCount.value > 0) {
      ElMessage.warning('有参考图上传失败，请重试或移除后再提交')
      return
    }
  } else {
    if (!modelFiles.value.length) {
      ElMessage.warning('请先上传模型文件')
      return
    }
    if (modelUploadingCount.value > 0) {
      ElMessage.warning('模型文件还在上传，请稍候')
      return
    }
    if (modelFailedCount.value > 0) {
      ElMessage.warning('有模型文件上传失败，请重试或移除后再提交')
      return
    }
  }

  orderId.value = ''
  orderNo.value = ''
  dialogVisible.value = true
}

async function handleSubmit() {
  if (!formRef.value) return

  if (!finalSize.value) {
    ElMessage.warning(isCustomSize.value ? '请填写成品尺寸，如 18cm' : '请选择尺寸')
    return
  }

  const customValue = Number(customSize.value)
  if (isCustomSize.value && (customValue < 3 || customValue > 40)) {
    ElMessage.warning('自定义尺寸建议在 3–40cm 之间，特殊情况请在备注说明')
    return
  }

  if (attachmentUploading.value > 0) {
    ElMessage.warning('备注图片还在上传，请稍候')
    return
  }
  if (attachmentFailed.value > 0) {
    ElMessage.warning('有备注图片上传失败，请点击图片重试或移除')
    return
  }

  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return

  if (!canSubmit.value) {
    ElMessage.warning(
      mode.value === 'photo'
        ? '参考图尚未全部上传成功，请稍后再试'
        : '模型文件尚未全部上传成功，请稍后再试',
    )
    return
  }

  submitting.value = true
  try {
    const result = await submitCustomOrder({
      productId: product.value?.id,
      note: form.note.trim() || undefined,
      size: finalSize.value,
      attachmentIds: readyAttachments.value.map((item) => item.referenceId!),
      uploadMode: mode.value,
      referenceIds:
        mode.value === 'photo' ? readyReferences.value.map((item) => item.referenceId!) : [],
      modelFileIds: mode.value === 'model' ? modelFileIds.value : undefined,
      customer: {
        name: form.name.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
      },
    })
    orderId.value = result.orderId
    orderNo.value = result.orderNo
    ElMessage.success('订单已生成')
  } catch {
    // 请求异常已由 axios 拦截器统一提示
  } finally {
    submitting.value = false
  }
}

function handleClosed() {
  if (!orderId.value) return
  orderId.value = ''
  orderNo.value = ''
  // 表单在订单成功时已被卸载，这里直接重置数据源
  form.name = ''
  form.phone = ''
  form.address = ''
  form.note = ''
  sizeChoice.value = DEFAULT_SIZE
  customSize.value = ''
  attachments.value = []
  resetFlow()
  uploaderRef.value?.reset()
  resetModelUpload()
}
</script>

<template>
  <div class="custom-page">
    <div class="page-section custom-page__head">
      <div>
        <span class="custom-page__eyebrow">Bespoke — 定制</span>
        <h1>{{ pageTitle }}</h1>
      </div>
      <p>{{ pageNote }}</p>
    </div>

    <div class="page-section custom-page__bar">
      <UploadModeSwitch v-model="mode" />
      <span class="custom-page__bar-hint">
        {{
          mode === 'photo'
            ? '照片 → Q 版 → 3D 模型，全程自动'
            : '自带模型文件，工坊核对后直接报价打印'
        }}
      </span>
    </div>

    <div v-if="mode === 'photo'" class="page-section custom-layout">
      <section class="custom-card custom-card--upload">
        <header class="custom-card__head">
          <span class="custom-card__title"><b>01</b>参考图</span>
          <div class="custom-card__head-actions">
            <small>{{ hasUpload ? `已选 ${references.length} 张` : '支持 JPG / PNG / WEBP' }}</small>
            <button class="custom-card__guide" type="button" @click="openGuide">上传说明</button>
          </div>
        </header>

        <ReferenceUploader
          ref="uploaderRef"
          v-model="references"
          :uploader="uploadReferenceImage"
        />

        <p class="custom-card__note">
          第一张参考图会自动生成 Q 版形象，后续几张用于补充细节。
        </p>
      </section>

      <QstyleCard
        class="custom-card--qstyle"
        :has-upload="hasUpload"
        :reference-count="references.length"
        :original-preview="previewSrc"
        :phase="qstylePhase"
        :progress="qstyleProgress"
        :image-url="qstyleImage"
        :error-message="qstyleError"
        :is-local="qstyleLocal"
        :is-busy="qstyleBusy"
        :is-ready="qstyleReady"
        @regenerate="regenerateQstyle"
        @use-local="useLocalQstyle"
        @generate-model="openModelDialog"
      />

      <section class="custom-card custom-card--preview">
        <header class="custom-card__head">
          <span class="custom-card__title"><b>03</b>3D 模型</span>
          <small>
            {{
              modelingBusy
                ? `建模中 ${modelingProgress}%`
                : modelingPhase === 'succeeded'
                  ? modelingModelUrl
                    ? '已生成'
                    : '本地预览'
                  : modelingPhase === 'failed'
                    ? '生成失败'
                    : hasUpload
                      ? '待生成'
                      : '待上传'
            }}
          </small>
        </header>

        <div
          class="custom-preview"
          :class="{ 'has-model': !!previewSrc || !!modelingModelUrl }"
        >
          <template v-if="modelingPhase === 'failed'">
            <div class="custom-preview__state is-error">
              <p>{{ modelingErrorMessage || '建模失败，请稍后重试' }}</p>
              <button class="custom-preview__retry" type="button" @click="retryModeling">
                重试建模
              </button>
            </div>
          </template>

          <ModelViewer
            v-else-if="modelingModelUrl"
            :src="modelingModelUrl"
            :poster="previewSrc"
            :variant="product?.id"
          />

          <ReliefPreview v-else-if="previewSrc" :src="previewSrc" />

          <div v-else-if="!hasUpload" class="custom-preview__empty">
            <span class="custom-preview__empty-icon">
              <el-icon :size="22"><Picture /></el-icon>
            </span>
            <p>上传照片后替换为你的作品</p>
          </div>

          <span v-if="modelingModelUrl" class="custom-preview__tag">
            3D 模型 · 拖拽查看
          </span>
          <span v-else-if="previewSrc" class="custom-preview__tag is-muted">
            {{ modelingBusy ? '正在生成 3D 模型…' : '本地浮雕预览' }}
          </span>
        </div>

        <p v-if="product" class="custom-preview__product">
          基于「{{ product.title }}」定制
        </p>

        <button
          class="btn btn--primary custom-card__cta"
          type="button"
          :disabled="!canSubmit || modelingBusy"
          @click="openDialog"
        >
          {{ modelingBusy ? '建模中…' : uploadingCount > 0 ? '上传中…' : '生成定制方案' }}
          <el-icon :size="14"><ArrowRight /></el-icon>
        </button>
      </section>
    </div>

    <div v-else class="page-section custom-layout custom-layout--model">
      <section class="custom-card custom-card--model-upload">
        <header class="custom-card__head">
          <span class="custom-card__title"><b>01</b>模型文件</span>
          <div class="custom-card__head-actions">
            <small>{{ modelCount ? `已选 ${modelCount} 个` : MODEL_FILE_FORMAT_LABEL }}</small>
          </div>
        </header>

        <ModelFileUploader
          :files="modelFiles"
          :rejects="modelRejects"
          :max="modelMax"
          :demo="isMockMode"
          @add="addModelFiles"
          @remove="removeModelItem"
          @retry="retryModelItem"
          @clear="clearModelFiles"
          @dismiss-rejects="dismissRejects"
        />

        <ul class="model-notes">
          <li>全彩打印可上传 {{ MODEL_ARCHIVE_LABEL }} 压缩包，工坊统一解压处理。</li>
          <li>壁厚需大于 1.2mm，薄处不低于 0.8mm，否则易碎。</li>
          <li>文件仅用于本次建模与打印，默认 30 天后删除。</li>
        </ul>
      </section>

      <section class="custom-card custom-card--preview custom-card--model-preview">
        <header class="custom-card__head">
          <span class="custom-card__title"><b>02</b>模型预览</span>
          <small>
            {{
              modelPrimaryFile
                ? `${modelPrimaryFile.ext.toUpperCase()} · ${formatModelFileSize(modelPrimaryFile.file.size)}`
                : '待上传'
            }}
          </small>
        </header>

        <div class="custom-preview" :class="{ 'has-model': !!modelPreviewFile }">
          <LocalModelViewer
            v-if="modelPreviewFile"
            :key="modelPreviewFile.uid"
            :file="modelPreviewFile.file"
            :ext="modelPreviewFile.ext"
          />

          <div v-else-if="modelPrimaryFile" class="model-file-card">
            <span class="model-file-card__badge">
              {{ modelPrimaryFile.ext.toUpperCase() }}
            </span>
            <p class="model-file-card__name">{{ modelPrimaryFile.file.name }}</p>
            <span class="model-file-card__size">
              {{ formatModelFileSize(modelPrimaryFile.file.size) }}
            </span>
            <p class="model-file-card__hint">
              {{
                getModelFileKind(modelPrimaryFile.ext) === 'archive'
                  ? '压缩包不参与在线预览，工坊会在下单后解压核对模型与壁厚。'
                  : 'CAD 源文件暂不支持在线预览，提交后由工坊转档并核对壁厚。'
              }}
            </p>
          </div>

          <div v-else class="custom-preview__empty">
            <span class="custom-preview__empty-icon">
              <el-icon :size="22"><FolderOpened /></el-icon>
            </span>
            <p>上传 STL / OBJ / 3MF 后可在此预览</p>
          </div>

          <span v-if="modelPreviewFile" class="custom-preview__tag">模型预览 · 拖拽查看</span>
          <span v-else-if="modelPrimaryFile" class="custom-preview__tag is-muted">
            该格式不支持在线预览
          </span>
        </div>

        <div v-if="modelCount" class="model-summary">
          <span>{{ modelCount }} 个文件</span>
          <i>·</i>
          <span>共 {{ modelTotalSize }}</span>
          <i>·</i>
          <span :class="{ 'is-warn': modelFailedCount > 0 }">
            {{
              modelUploadingCount > 0
                ? `上传中 ${modelUploadingCount} 个`
                : modelFailedCount > 0
                  ? `${modelFailedCount} 个上传失败`
                  : `已上传 ${modelDoneCount} 个`
            }}
          </span>
        </div>

        <p v-if="product" class="custom-preview__product">基于「{{ product.title }}」定制</p>

        <button
          class="btn btn--primary custom-card__cta"
          type="button"
          :disabled="!canSubmit || submitting"
          @click="openDialog"
        >
          {{ modelUploadingCount > 0 ? '上传中…' : '生成定制方案' }}
          <el-icon :size="14"><ArrowRight /></el-icon>
        </button>
      </section>
    </div>

    <ModelGenerateDialog
      v-model="modelDialogVisible"
      :original-preview="previewSrc"
      :qstyle-image="qstyleImage"
      :is-local="qstyleLocal"
      :reference-count="readyReferences.length"
      :product-title="product?.title"
      :submitting="modelRequesting"
      @confirm="confirmModelGenerate"
    />

    <el-dialog
      v-model="guideVisible"
      width="min(560px, 92vw)"
      align-center
      class="custom-dialog guide-dialog"
      @closed="markGuideSeen"
    >
      <template #header>
        <div class="custom-dialog__head">
          <span class="custom-dialog__eyebrow">Bespoke — 提示</span>
          <h2>上传参考图片</h2>
        </div>
      </template>

      <div class="guide">
        <div class="guide__upload">
          <span class="guide__formats" aria-hidden="true">
            <i>PNG</i>
            <i>JPG</i>
            <i>WebP</i>
            <b>＋</b>
          </span>
          <p>拖拽图片或点击此处选择图片</p>
          <small>支持 JPG / PNG / WEBP，单张不超过 10MB</small>
        </div>

        <div class="guide__example">
          <div class="guide__pair">
            <figure>
              <img :src="GUIDE_PHOTO" alt="参考照片示例" />
              <figcaption>参考照片</figcaption>
            </figure>
            <span class="guide__arrow" aria-hidden="true">→</span>
            <figure>
              <img :src="GUIDE_MODEL" alt="生成模型示例" />
              <figcaption>生成模型</figcaption>
            </figure>
          </div>
          <p>需要上传你的特征参考图片，才可生成对应模型。</p>
        </div>
      </div>

      <template #footer>
        <div class="custom-dialog__footer">
          <button class="btn btn--ghost" type="button" @click="dismissGuide">
            知道了
          </button>
          <button class="btn btn--primary" type="button" @click="startUpload">
            去上传
            <el-icon :size="14"><ArrowRight /></el-icon>
          </button>
        </div>
      </template>
    </el-dialog>

    <el-dialog
      v-model="dialogVisible"
      width="min(480px, 92vw)"
      align-center
      class="custom-dialog"
      :close-on-click-modal="false"
      @closed="handleClosed"
    >
      <template #header>
        <div class="custom-dialog__head">
          <span class="custom-dialog__eyebrow">{{ orderId ? 'Progress — 订单' : 'Bespoke — 下单' }}</span>
          <h2>{{ orderId ? '我们已收到你的需求' : '填写收货资料' }}</h2>
        </div>
      </template>

      <div v-if="orderId" class="order-done">
        <span class="order-done__icon">
          <el-icon :size="20"><Check /></el-icon>
        </span>
        <p class="order-done__id">订单号 {{ orderNo || orderId }}</p>
        <p class="order-done__note">1 个工作日内联系你确认方案与报价。</p>
      </div>

      <div v-else class="order-form">
        <div class="order-summary">
          <template v-if="mode === 'photo'">
            <img :src="previewSrc" alt="参考图预览" />
            <div class="order-summary__copy">
              <p>{{ product?.title || '自定义 3D 浮雕' }}</p>
              <span>参考图 {{ references.length }} 张 · {{ finalSize || '待选尺寸' }}</span>
            </div>
          </template>
          <template v-else>
            <span class="order-summary__icon">
              <el-icon :size="20"><FolderOpened /></el-icon>
            </span>
            <div class="order-summary__copy">
              <p>{{ modelPrimaryFile?.file.name || '自有模型' }}</p>
              <span>模型文件 {{ modelCount }} 个 · 共 {{ modelTotalSize }} · {{ finalSize || '待选尺寸' }}</span>
            </div>
          </template>
        </div>

        <el-form
          ref="formRef"
          :model="form"
          :rules="rules"
          label-position="top"
          @submit.prevent="handleSubmit"
        >
          <div class="order-field">
            <span class="order-field__label">尺寸<i class="order-field__required">*</i></span>
            <div class="size-chips" role="radiogroup" aria-label="成品尺寸">
              <button
                v-for="size in SIZE_OPTIONS"
                :key="size"
                class="size-chip"
                :class="{ 'is-active': sizeChoice === size }"
                type="button"
                role="radio"
                :aria-checked="sizeChoice === size"
                @click="selectSize(size)"
              >
                {{ size }}
              </button>
              <button
                class="size-chip size-chip--custom"
                :class="{ 'is-active': isCustomSize }"
                type="button"
                role="radio"
                :aria-checked="isCustomSize"
                @click="selectSize(SIZE_CUSTOM)"
              >
                自定义
              </button>
            </div>

            <div v-if="isCustomSize" class="size-custom">
              <el-input
                :model-value="customSize"
                class="size-custom__input"
                placeholder="如 18"
                maxlength="5"
                inputmode="decimal"
                @update:model-value="onCustomSizeInput"
              >
                <template #suffix>
                  <span class="size-custom__unit">cm</span>
                </template>
              </el-input>
              <span class="size-custom__hint">建议 3–40cm，特殊尺寸请在备注说明</span>
            </div>

            <p v-else class="order-field__hint">尺寸越大，打印耗材与工期越长，最终以工坊报价为准。</p>
          </div>

          <div class="order-form__row">
            <el-form-item label="联系人" prop="name">
              <el-input v-model="form.name" maxlength="20" placeholder="怎么称呼你" />
            </el-form-item>
            <el-form-item label="手机号" prop="phone">
              <el-input v-model="form.phone" maxlength="11" placeholder="11 位手机号" />
            </el-form-item>
          </div>

          <el-form-item label="收货地址" prop="address">
            <el-input
              v-model="form.address"
              type="textarea"
              :rows="2"
              maxlength="120"
              placeholder="省 / 市 / 区 / 详细地址"
            />
          </el-form-item>

          <el-form-item label="备注（选填）" prop="note">
            <el-input
              v-model="form.note"
              type="textarea"
              :rows="2"
              maxlength="200"
              placeholder="颜色、细节或特殊要求，例如保留胡须与项圈"
            />
            <div class="order-note-attach">
              <NoteAttachmentUploader
                v-model="attachments"
                :max="3"
                :max-size="10"
                :uploader="uploadReferenceImage"
              />
            </div>
          </el-form-item>
        </el-form>
      </div>

      <template #footer>
        <div class="custom-dialog__footer">
          <template v-if="orderId">
            <button class="btn btn--primary" type="button" @click="dialogVisible = false">
              完成
            </button>
          </template>
          <template v-else>
            <button class="btn btn--ghost" type="button" @click="dialogVisible = false">
              取消
            </button>
            <button
              class="btn btn--primary"
              type="button"
              :disabled="submitting"
              @click="handleSubmit"
            >
              {{ submitting ? '提交中…' : '提交订单' }}
            </button>
          </template>
        </div>
      </template>
    </el-dialog>

    <Transition name="modeling">
      <div
        v-if="modelingBusy"
        class="modeling"
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        <div class="modeling__panel">
          <span class="modeling__spinner" aria-hidden="true"></span>
          <h2>正在生成 3D 模型</h2>
          <p>正在分析参考图并构建浮雕模型</p>
          <div class="modeling__bar">
            <i :style="{ width: `${modelingProgress}%` }"></i>
          </div>
          <span class="modeling__percent">{{ modelingProgress }}%</span>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.custom-page {
  display: flex;
  min-height: calc(100vh - var(--header-height));
  flex-direction: column;
  padding-top: clamp(16px, 2.2vw, 26px);
  padding-bottom: clamp(22px, 3vw, 36px);
}

.custom-page__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 8px 28px;
  margin-bottom: clamp(14px, 1.8vw, 20px);
  padding-bottom: clamp(12px, 1.6vw, 18px);
  border-bottom: 1px solid var(--hairline);
}

.custom-page__eyebrow {
  display: block;
  margin-bottom: 6px;
  color: var(--sand);
  font-size: 9.5px;
  font-weight: 600;
  letter-spacing: 0.2em;
  text-transform: uppercase;
}

.custom-page__head h1 {
  color: var(--text-primary);
  font-size: clamp(22px, 2.6vw, 34px);
  font-weight: 900;
  letter-spacing: -0.04em;
  line-height: 1.1;
}

.custom-page__head p {
  max-width: 42ch;
  color: var(--text-muted);
  font-size: 11.5px;
  line-height: 1.7;
}

.custom-page__bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 20px;
  margin-bottom: clamp(12px, 1.6vw, 18px);
}

.custom-page__bar-hint {
  color: var(--text-dim);
  font-size: 10.5px;
  line-height: 1.6;
}

.custom-layout {
  display: grid;
  gap: clamp(12px, 1.8vw, 20px);
}

.custom-card {
  display: flex;
  min-width: 0;
  flex-direction: column;
  padding: clamp(14px, 1.8vw, 20px);
  border: 1px solid var(--hairline);
  background: rgba(255, 255, 255, 0.015);
}

.custom-card__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
}

.custom-card__head small {
  color: var(--text-dim);
  font-size: 10px;
  font-weight: 400;
}

.custom-card__title {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.custom-card__title b {
  color: var(--sand);
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.12em;
}

.custom-card__head-actions {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.custom-card__guide {
  flex-shrink: 0;
  color: var(--text-muted);
  font-size: 10px;
  text-decoration: underline;
  text-underline-offset: 3px;
  transition: color 0.2s ease;
}

.custom-card__guide:hover {
  color: var(--sand);
}

.custom-card__note {
  margin-top: 10px;
  color: var(--text-dim);
  font-size: 10px;
  line-height: 1.7;
}

/* ---------- 自有模型模式 ---------- */

.model-notes {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 12px;
  padding-left: 14px;
  color: var(--text-dim);
  font-size: 10px;
  line-height: 1.7;
  list-style: disc;
}

.model-notes li::marker {
  color: var(--sand);
}

.model-file-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 18px;
  text-align: center;
}

.model-file-card__badge {
  display: inline-flex;
  height: 34px;
  align-items: center;
  padding: 0 14px;
  border-radius: 5px;
  background: rgba(230, 192, 150, 0.14);
  color: var(--sand);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.model-file-card__name {
  overflow: hidden;
  max-width: min(420px, 88%);
  color: var(--text-secondary);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.model-file-card__size {
  color: var(--text-dim);
  font-size: 10px;
}

.model-file-card__hint {
  max-width: 34ch;
  margin-top: 4px;
  color: var(--text-muted);
  font-size: 10.5px;
  line-height: 1.7;
}

.model-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  color: var(--text-dim);
  font-size: 10px;
}

.model-summary i {
  font-style: normal;
  opacity: 0.55;
}

.model-summary .is-warn {
  color: #ff8a8a;
}

.custom-preview__state.is-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 20px;
  color: #ff9f7a;
  font-size: 11.5px;
  line-height: 1.7;
  text-align: center;
}

.custom-preview__retry {
  height: 32px;
  padding: 0 14px;
  border: 1px solid var(--hairline-strong);
  border-radius: var(--radius-pill);
  color: var(--text-secondary);
  font-size: 11px;
  transition:
    border-color 0.2s ease,
    color 0.2s ease;
}

.custom-preview__retry:hover {
  border-color: var(--brand-border);
  color: var(--brand-strong);
}

.custom-card__cta {
  width: 100%;
  margin-top: 14px;
}

.custom-card__cta:disabled {
  background: rgba(255, 255, 255, 0.07);
  box-shadow: none;
  color: var(--text-dim);
  cursor: not-allowed;
  transform: none;
}

.custom-preview {
  position: relative;
  display: flex;
  height: clamp(300px, 56vw, 420px);
  align-items: center;
  justify-content: center;
  overflow: hidden;
  padding: clamp(14px, 2vw, 26px);
  border: 1px solid var(--hairline);
  background:
    radial-gradient(90% 80% at 50% 0%, rgba(255, 255, 255, 0.03), transparent 72%),
    rgba(255, 255, 255, 0.012);
}

.custom-preview.has-model {
  display: block;
  padding: 0;
}

.custom-preview__tag {
  position: absolute;
  top: 12px;
  left: 12px;
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  background: rgba(9, 9, 11, 0.68);
  color: rgba(255, 255, 255, 0.62);
  font-size: 9.5px;
  letter-spacing: 0.04em;
  pointer-events: none;
  backdrop-filter: blur(6px);
}

.custom-preview__tag.is-muted {
  background: rgba(9, 9, 11, 0.55);
  color: rgba(255, 255, 255, 0.42);
}

.custom-preview__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  color: var(--text-dim);
  font-size: 12px;
  text-align: center;
}

.custom-preview__empty-icon {
  display: inline-flex;
  width: 48px;
  height: 48px;
  align-items: center;
  justify-content: center;
  border: 1px dashed var(--hairline-strong);
  border-radius: 50%;
  color: var(--text-muted);
}

.custom-preview__product {
  margin-top: 10px;
  color: var(--text-dim);
  font-size: 10.5px;
}

/* ---------- 上传提示弹窗 ---------- */

.guide {
  display: grid;
  gap: 12px;
}

.guide__upload {
  display: flex;
  min-height: 180px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 16px;
  border: 1px dashed var(--hairline-strong);
  text-align: center;
}

.guide__formats {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 10px;
  transform: rotate(-4deg);
}

.guide__formats i {
  position: relative;
  display: inline-flex;
  width: 30px;
  height: 37px;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  background: linear-gradient(150deg, #3b3b42, #26262c);
  color: rgba(255, 255, 255, 0.7);
  font-size: 8px;
  font-style: normal;
  font-weight: 700;
  box-shadow: 0 6px 14px rgba(0, 0, 0, 0.28);
}

.guide__formats i:nth-child(1) {
  transform: rotate(-8deg) translateY(2px);
}

.guide__formats i:nth-child(2) {
  transform: translateY(-3px);
}

.guide__formats i:nth-child(3) {
  transform: rotate(8deg) translateY(2px);
}

.guide__formats b {
  display: inline-flex;
  width: 18px;
  height: 18px;
  align-items: center;
  justify-content: center;
  margin-left: 2px;
  border: 1px solid var(--hairline-strong);
  border-radius: 50%;
  color: var(--text-muted);
  font-size: 11px;
  font-weight: 400;
}

.guide__upload p {
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
}

.guide__upload small {
  color: var(--text-dim);
  font-size: 10px;
  line-height: 1.6;
}

.guide__example {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--hairline);
  background: var(--surface-1);
}

.guide__pair {
  display: flex;
  align-items: center;
  gap: 8px;
}

.guide__pair figure {
  position: relative;
  flex: 1;
  overflow: hidden;
  min-width: 0;
  aspect-ratio: 1 / 1;
  border: 1px solid var(--hairline);
  border-radius: 6px;
  background: #ece7dc;
}

.guide__pair img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.guide__pair figcaption {
  position: absolute;
  top: 5px;
  left: 5px;
  padding: 2px 6px;
  border-radius: var(--radius-pill);
  background: rgba(9, 9, 11, 0.72);
  color: rgba(255, 255, 255, 0.82);
  font-size: 8.5px;
  font-weight: 600;
  letter-spacing: 0.04em;
  backdrop-filter: blur(6px);
}

.guide__arrow {
  flex-shrink: 0;
  color: var(--text-dim);
  font-size: 14px;
}

.guide__example p {
  color: var(--text-muted);
  font-size: 10.5px;
  line-height: 1.65;
}

@media (min-width: 560px) {
  .guide {
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
  }
}

/* ---------- 下单弹窗 ---------- */

:global(.el-dialog.custom-dialog) {
  display: flex;
  max-height: calc(100vh - 44px);
  flex-direction: column;
}

:global(.custom-dialog) {
  --el-dialog-bg-color: #121215;
  --el-dialog-padding-primary: 22px;
  border: 1px solid var(--hairline);
  border-radius: 14px;
}

:global(.custom-dialog .el-dialog__header),
:global(.custom-dialog .el-dialog__footer) {
  flex-shrink: 0;
}

:global(.custom-dialog .el-dialog__body) {
  min-height: 0;
  overflow-y: auto;
}

:global(.custom-dialog .el-dialog__header) {
  margin-right: 0;
}

:global(.custom-dialog .el-dialog__headerbtn) {
  top: 12px;
  right: 12px;
}

:global(.custom-dialog .btn:disabled) {
  box-shadow: none;
  cursor: not-allowed;
  opacity: 0.45;
  transform: none;
}

.custom-dialog__head h2 {
  margin-top: 4px;
  color: var(--text-primary);
  font-size: 19px;
  font-weight: 800;
  letter-spacing: -0.03em;
}

.custom-dialog__eyebrow {
  color: var(--sand);
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.18em;
  text-transform: uppercase;
}

.order-summary {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
  padding: 10px;
  border: 1px solid var(--hairline);
  background: rgba(255, 255, 255, 0.02);
}

.order-summary img {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  border: 1px solid var(--hairline);
  object-fit: cover;
}

.order-summary__icon {
  display: inline-flex;
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--hairline);
  background: rgba(255, 255, 255, 0.03);
  color: var(--sand);
}

.order-summary__copy {
  min-width: 0;
}

.order-summary__copy p {
  overflow: hidden;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.order-summary__copy span {
  color: var(--text-dim);
  font-size: 10.5px;
}

.order-form__row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

/* 尺寸选择 */

.order-field {
  margin-bottom: 14px;
}

.order-field__label {
  display: block;
  padding-bottom: 6px;
  color: var(--text-muted);
  font-size: 11px;
  line-height: 1.4;
}

.order-field__required {
  margin-left: 3px;
  color: #ff8a8a;
  font-style: normal;
}

.size-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.size-chip {
  min-width: 62px;
  height: 34px;
  padding: 0 14px;
  border: 1px solid var(--hairline-strong);
  border-radius: 8px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  transition:
    border-color 0.2s ease,
    color 0.2s ease,
    background 0.2s ease;
}

.size-chip:hover {
  border-color: var(--brand-border);
  color: var(--text-primary);
}

.size-chip.is-active {
  border-color: var(--brand);
  background: var(--brand-soft);
  color: var(--brand-strong);
}

.size-chip--custom {
  min-width: 74px;
}

.size-custom {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  margin-top: 9px;
}

.size-custom__input {
  width: 168px;
}

.size-custom__input :deep(.el-input__wrapper) {
  background: var(--surface-1);
  box-shadow: 0 0 0 1px var(--brand-border) inset;
}

.size-custom__unit {
  color: var(--text-dim);
  font-size: 10.5px;
}

.size-custom__hint {
  color: var(--text-dim);
  font-size: 9.5px;
  line-height: 1.6;
}

.order-field__hint {
  margin-top: 7px;
  color: var(--text-dim);
  font-size: 9.5px;
  line-height: 1.6;
}

.order-note-attach {
  width: 100%;
  margin-top: 10px;
}

.order-form :deep(.el-form-item) {
  margin-bottom: 14px;
}

.order-form :deep(.el-form-item__label) {
  padding-bottom: 4px;
  color: var(--text-muted);
  font-size: 11px;
  line-height: 1.4;
}

.order-form :deep(.el-input__wrapper),
.order-form :deep(.el-textarea__inner) {
  background: var(--surface-1);
  box-shadow: 0 0 0 1px var(--hairline) inset;
}

.order-form :deep(.el-input__wrapper.is-focus),
.order-form :deep(.el-textarea__inner:focus) {
  box-shadow: 0 0 0 1px var(--brand-border) inset;
}

.custom-dialog__footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.custom-dialog__footer .btn {
  height: 40px;
  padding: 0 20px;
  font-size: 12.5px;
}

.order-done {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 6px 0 14px;
  text-align: center;
}

.order-done__icon {
  display: inline-flex;
  width: 44px;
  height: 44px;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--brand-border);
  border-radius: 50%;
  background: var(--brand-soft);
  color: var(--brand-strong);
}

.order-done__id {
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.order-done__note {
  color: var(--text-muted);
  font-size: 11px;
}

/* ---------- 建模等待遮罩 ---------- */

.modeling {
  position: fixed;
  inset: 0;
  z-index: 3000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(5, 5, 8, 0.8);
  backdrop-filter: blur(10px);
}

.modeling__panel {
  display: flex;
  width: min(360px, 88vw);
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 30px 28px;
  border: 1px solid var(--hairline);
  border-radius: 16px;
  background: #101013;
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.55);
  text-align: center;
}

.modeling__spinner {
  width: 36px;
  height: 36px;
  border: 2px solid rgba(255, 255, 255, 0.12);
  border-top-color: var(--brand);
  border-radius: 50%;
  animation: modeling-spin 0.8s linear infinite;
}

@keyframes modeling-spin {
  to {
    transform: rotate(360deg);
  }
}

.modeling__panel h2 {
  color: var(--text-primary);
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.modeling__panel p {
  color: var(--text-muted);
  font-size: 11px;
  line-height: 1.6;
}

.modeling__bar {
  width: 100%;
  height: 3px;
  margin-top: 8px;
  overflow: hidden;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.1);
}

.modeling__bar i {
  display: block;
  height: 100%;
  background: var(--brand);
  transition: width 0.2s ease;
}

.modeling__percent {
  color: var(--text-dim);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.08em;
}

.modeling-enter-active,
.modeling-leave-active {
  transition: opacity 0.25s ease;
}

.modeling-enter-from,
.modeling-leave-to {
  opacity: 0;
}

/* 平板：参考图 + Q 版并排，3D 通栏 */
@media (min-width: 760px) {
  .custom-layout {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .custom-card--preview {
    grid-column: 1 / -1;
  }

  .custom-layout--model {
    grid-template-columns: minmax(0, 1fr);
  }

  .custom-layout--model .custom-card--preview {
    grid-column: auto;
  }
}

/* 自有模型：上传 + 预览两栏，预览优先 */
@media (min-width: 900px) {
  .custom-layout--model {
    align-items: stretch;
    grid-template-columns: minmax(280px, 0.85fr) minmax(0, 1.4fr);
  }

  .custom-layout--model .custom-card {
    max-height: 760px;
  }

  .custom-layout--model .custom-preview {
    height: auto;
    min-height: 320px;
    flex: 1;
  }
}

/* 桌面：参考图 → Q 版 → 3D 一条线走完 */
@media (min-width: 1180px) {
  .custom-layout {
    flex: 1;
    align-items: stretch;
    grid-template-columns:
      minmax(268px, 0.82fr) minmax(248px, 0.72fr)
      minmax(0, 1.42fr);
  }

  .custom-card--preview {
    grid-column: auto;
  }

  .custom-card {
    max-height: 760px;
  }

  .custom-preview {
    height: auto;
    min-height: 300px;
    flex: 1;
  }
}

@media (max-width: 520px) {
  .order-form__row {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
}
</style>
