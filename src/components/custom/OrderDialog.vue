<script setup lang="ts">
/**
 * 定制下单弹窗。
 *
 * 职责：收货资料、尺寸选择、备注附件、提交校验与成功态展示。
 * 它不直接调接口，只把填写结果以 OrderDraft 形式 emit 出去，由页面完成下单。
 */
import { computed, reactive, ref } from 'vue'
import { Check, FolderOpened } from '@element-plus/icons-vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import NoteAttachmentUploader from '@/components/custom/NoteAttachmentUploader.vue'
import { uploadReferenceImage } from '@/api/custom'
import type { OrderDraft, OrderModelFileSummary } from '@/types/order'
import type { ReferenceFile } from '@/types/upload'
import {
  CUSTOM_SIZE_MAX,
  CUSTOM_SIZE_MIN,
  DEFAULT_SIZE,
  NOTE_ATTACHMENT_MAX,
  NOTE_ATTACHMENT_MAX_SIZE_MB,
  SIZE_CUSTOM,
  SIZE_OPTIONS,
} from '@/config/customOrder'

const props = withDefaults(
  defineProps<{
    modelValue: boolean
    mode: 'photo' | 'model'
    /** 关联商品标题（从详情页进入定制时） */
    productTitle?: string
    /** 照片模式：首张参考图预览 */
    previewSrc?: string
    /** 照片模式：参考图数量 */
    referenceCount?: number
    /** 模型模式：文件摘要 */
    modelFile?: OrderModelFileSummary | null
    submitting?: boolean
    /** 下单成功后的订单信息；非空时展示成功态 */
    success?: { orderId: string; orderNo: string } | null
  }>(),
  {
    modelValue: false,
    mode: 'photo',
    productTitle: '',
    previewSrc: '',
    referenceCount: 0,
    modelFile: null,
    submitting: false,
    success: null,
  },
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'submit', draft: OrderDraft): void
  (e: 'closed'): void
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

const formRef = ref<FormInstance>()
const form = reactive({ name: '', phone: '', address: '', note: '' })

/* ---------------- 尺寸 ---------------- */

const sizeChoice = ref<string>(DEFAULT_SIZE)
const customSize = ref('')

const isCustomSize = computed(() => sizeChoice.value === SIZE_CUSTOM)

/** 最终提交的尺寸文案；自定义未填或非法时为空，用于拦截提交 */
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

/* ---------------- 提交 / 重置 ---------------- */

async function handleSubmit() {
  if (!formRef.value) return

  if (!finalSize.value) {
    ElMessage.warning(isCustomSize.value ? '请填写成品尺寸，如 18cm' : '请选择尺寸')
    return
  }

  const customValue = Number(customSize.value)
  if (isCustomSize.value && (customValue < CUSTOM_SIZE_MIN || customValue > CUSTOM_SIZE_MAX)) {
    ElMessage.warning(
      `自定义尺寸建议在 ${CUSTOM_SIZE_MIN}–${CUSTOM_SIZE_MAX}cm 之间，特殊情况请在备注说明`,
    )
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

  emit('submit', {
    size: finalSize.value,
    note: form.note.trim() || undefined,
    attachmentIds: readyAttachments.value.map((item) => item.referenceId!),
    customer: {
      name: form.name.trim(),
      phone: form.phone.trim(),
      address: form.address.trim(),
    },
  })
}

function resetForm() {
  form.name = ''
  form.phone = ''
  form.address = ''
  form.note = ''
  sizeChoice.value = DEFAULT_SIZE
  customSize.value = ''
  attachments.value = []
}

function handleClosed() {
  // 只在成功下单后清空表单，取消关闭则保留已填内容
  if (props.success) resetForm()
  emit('closed')
}
</script>

<template>
  <el-dialog
    v-model="visible"
    width="min(480px, 92vw)"
    align-center
    class="custom-dialog"
    :close-on-click-modal="false"
    @closed="handleClosed"
  >
    <template #header>
      <div class="custom-dialog__head">
        <span class="custom-dialog__eyebrow">
          {{ success ? 'Progress — 订单' : 'Bespoke — 下单' }}
        </span>
        <h2>{{ success ? '我们已收到你的需求' : '填写收货资料' }}</h2>
      </div>
    </template>

    <div v-if="success" class="order-done">
      <span class="order-done__icon">
        <el-icon :size="20"><Check /></el-icon>
      </span>
      <p class="order-done__id">订单号 {{ success.orderNo || success.orderId }}</p>
      <p class="order-done__note">1 个工作日内联系你确认方案与报价。</p>
    </div>

    <div v-else class="order-form">
      <div class="order-summary">
        <template v-if="mode === 'photo'">
          <img :src="previewSrc" alt="参考图预览" />
          <div class="order-summary__copy">
            <p>{{ productTitle || '自定义 3D 浮雕' }}</p>
            <span>参考图 {{ referenceCount }} 张 · {{ finalSize || '待选尺寸' }}</span>
          </div>
        </template>
        <template v-else>
          <span class="order-summary__icon">
            <el-icon :size="20"><FolderOpened /></el-icon>
          </span>
          <div class="order-summary__copy">
            <p>{{ modelFile?.name || '自有模型' }}</p>
            <span>
              模型文件 {{ modelFile?.count ?? 0 }} 个 · 共 {{ modelFile?.totalSize ?? '0 B' }} ·
              {{ finalSize || '待选尺寸' }}
            </span>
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
            <span class="size-custom__hint">
              建议 {{ CUSTOM_SIZE_MIN }}–{{ CUSTOM_SIZE_MAX }}cm，特殊尺寸请在备注说明
            </span>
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
              :max="NOTE_ATTACHMENT_MAX"
              :max-size="NOTE_ATTACHMENT_MAX_SIZE_MB"
              :uploader="uploadReferenceImage"
            />
          </div>
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <div class="custom-dialog__footer">
        <template v-if="success">
          <button class="btn btn--primary" type="button" @click="visible = false">完成</button>
        </template>
        <template v-else>
          <button class="btn btn--ghost" type="button" @click="visible = false">取消</button>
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
</template>

<style scoped>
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

@media (max-width: 520px) {
  .order-form__row {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
}
</style>
