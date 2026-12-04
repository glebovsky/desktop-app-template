import { cn } from '@ui/lib/utils'
import { Button } from '@ui/primitives/button'
import {
  FileArchiveIcon,
  FileAudioIcon,
  FileCodeIcon,
  FileIcon,
  FileImageIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  FileVideoIcon,
  Loader2Icon,
  UploadCloudIcon,
  XIcon,
} from 'lucide-react'
import * as React from 'react'

const SIZE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const

function formatAttachmentSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B'
  }
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`
  }

  let value = bytes
  let unitIndex = 0
  while (value >= 1024 && unitIndex < SIZE_UNITS.length - 1) {
    value /= 1024
    unitIndex += 1
  }

  const formatted = value >= 100 ? value.toFixed(0) : value.toFixed(1)
  return `${formatted.replace(/\.0$/, '')} ${SIZE_UNITS[unitIndex]}`
}

const IMAGE_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'svg',
  'avif',
  'bmp',
  'ico',
  'heic',
])
const VIDEO_EXTENSIONS = new Set(['mp4', 'mov', 'webm', 'mkv', 'avi'])
const AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'ogg', 'flac', 'm4a', 'aac'])
const SPREADSHEET_EXTENSIONS = new Set(['csv', 'tsv', 'xls', 'xlsx', 'ods'])
const ARCHIVE_EXTENSIONS = new Set(['zip', 'tar', 'gz', 'tgz', '7z', 'rar'])
const CODE_EXTENSIONS = new Set([
  'ts',
  'tsx',
  'js',
  'jsx',
  'mjs',
  'cjs',
  'json',
  'yml',
  'yaml',
  'toml',
  'html',
  'css',
  'rs',
  'py',
  'go',
  'sql',
  'sh',
  'xml',
])
const DOCUMENT_EXTENSIONS = new Set(['pdf', 'txt', 'md', 'doc', 'docx', 'rtf'])

function getFileExtension(name: string): string {
  const lastDot = name.lastIndexOf('.')
  if (lastDot <= 0 || lastDot === name.length - 1) {
    return ''
  }
  return name.slice(lastDot + 1).toLowerCase()
}

function getAttachmentIcon(name: string, mimeType?: string) {
  const mime = mimeType?.toLowerCase() ?? ''
  const ext = getFileExtension(name)

  if (mime.startsWith('image/') || IMAGE_EXTENSIONS.has(ext)) {
    return FileImageIcon
  }
  if (mime.startsWith('video/') || VIDEO_EXTENSIONS.has(ext)) {
    return FileVideoIcon
  }
  if (mime.startsWith('audio/') || AUDIO_EXTENSIONS.has(ext)) {
    return FileAudioIcon
  }
  if (
    mime === 'text/csv' ||
    mime.includes('spreadsheet') ||
    mime.includes('excel') ||
    SPREADSHEET_EXTENSIONS.has(ext)
  ) {
    return FileSpreadsheetIcon
  }
  if (
    mime.includes('zip') ||
    mime.includes('tar') ||
    mime.includes('gzip') ||
    mime.includes('compressed') ||
    ARCHIVE_EXTENSIONS.has(ext)
  ) {
    return FileArchiveIcon
  }
  if (
    mime === 'application/json' ||
    mime.includes('javascript') ||
    mime === 'text/html' ||
    mime === 'text/css' ||
    CODE_EXTENSIONS.has(ext)
  ) {
    return FileCodeIcon
  }
  if (
    mime === 'application/pdf' ||
    mime.startsWith('text/') ||
    DOCUMENT_EXTENSIONS.has(ext)
  ) {
    return FileTextIcon
  }
  return FileIcon
}

interface AttachmentDropzoneProps
  extends Omit<
    React.ComponentProps<'button'>,
    'onDrop' | 'onDragEnter' | 'onDragOver' | 'onDragLeave'
  > {
  accept?: string
  multiple?: boolean
  disabled?: boolean
  onFilesSelected?: (files: File[]) => void
  label?: React.ReactNode
  description?: React.ReactNode
  actionLabel?: string
}

function AttachmentDropzone({
  className,
  accept,
  multiple = true,
  disabled = false,
  onFilesSelected,
  label = 'Drop files here or click to browse',
  description,
  actionLabel = 'Choose files',
  children,
  onClick,
  id,
  ...props
}: AttachmentDropzoneProps) {
  const generatedId = React.useId()
  const descriptionId = React.useId()
  const inputRef = React.useRef<HTMLInputElement>(null)
  const dragDepthRef = React.useRef(0)
  const [isDragging, setIsDragging] = React.useState(false)

  const emitFiles = (fileList: FileList | null) => {
    if (disabled || !fileList || fileList.length === 0) {
      return
    }
    const allFiles = Array.from(fileList)
    const selected = multiple ? allFiles : allFiles.slice(0, 1)
    if (selected.length > 0) {
      onFilesSelected?.(selected)
    }
  }

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    onClick?.(event)
    if (event.defaultPrevented || disabled) {
      return
    }
    inputRef.current?.click()
  }

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    emitFiles(event.target.files)
    event.target.value = ''
  }

  const handleDragEnter = (event: React.DragEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    if (disabled) return
    dragDepthRef.current += 1
    setIsDragging(true)
  }

  const handleDragOver = (event: React.DragEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    if (disabled) return
    event.dataTransfer.dropEffect = 'copy'
  }

  const handleDragLeave = (event: React.DragEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    if (disabled) return
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
    if (dragDepthRef.current === 0) {
      setIsDragging(false)
    }
  }

  const handleDrop = (event: React.DragEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    dragDepthRef.current = 0
    setIsDragging(false)
    if (disabled) return
    emitFiles(event.dataTransfer.files)
  }

  return (
    <div data-slot="attachment-dropzone-root" className="w-full">
      <input
        ref={inputRef}
        id={`${id ?? generatedId}-input`}
        data-slot="attachment-input"
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
        onChange={handleInputChange}
        className="sr-only"
      />
      <button
        id={id ?? generatedId}
        type="button"
        data-slot="attachment-dropzone"
        data-dragging={isDragging ? 'true' : undefined}
        data-disabled={disabled ? 'true' : undefined}
        disabled={disabled}
        aria-describedby={description ? descriptionId : undefined}
        onClick={handleClick}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          'group/dropzone flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-input bg-muted/20 px-4 py-5 text-center text-sm transition-colors outline-none hover:border-foreground/30 hover:bg-muted/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 data-[dragging=true]:border-primary data-[dragging=true]:bg-primary/5',
          className,
        )}
        {...props}
      >
        {children ?? (
          <>
            <span className="flex size-9 items-center justify-center rounded-lg border bg-background text-muted-foreground transition-colors group-data-[dragging=true]/dropzone:border-primary/40 group-data-[dragging=true]/dropzone:text-primary">
              <UploadCloudIcon className="size-4" aria-hidden="true" />
            </span>
            <span className="grid gap-0.5">
              <span className="font-medium text-foreground">{label}</span>
              {description ? (
                <span
                  id={descriptionId}
                  className="text-xs text-muted-foreground"
                >
                  {description}
                </span>
              ) : null}
            </span>
            <span className="inline-flex h-7 items-center rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors group-hover/dropzone:bg-muted">
              {actionLabel}
            </span>
          </>
        )}
      </button>
    </div>
  )
}

function AttachmentList({ className, ...props }: React.ComponentProps<'ul'>) {
  return (
    <ul
      data-slot="attachment-list"
      className={cn('flex w-full flex-col gap-2', className)}
      {...props}
    />
  )
}

type AttachmentStatus = 'default' | 'uploading' | 'error'

interface AttachmentItemProps extends React.ComponentProps<'li'> {
  name: string
  size?: number
  mimeType?: string
  status?: AttachmentStatus
  statusText?: string
  error?: string
  onRemove?: () => void
  removeLabel?: string
  icon?: React.ReactNode
}

function AttachmentItem({
  className,
  name,
  size,
  mimeType,
  status = 'default',
  statusText,
  error,
  onRemove,
  removeLabel,
  icon,
  ...props
}: AttachmentItemProps) {
  const resolvedStatus: AttachmentStatus = error ? 'error' : status
  const isError = resolvedStatus === 'error'
  const isUploading = resolvedStatus === 'uploading'
  const FileTypeIcon = getAttachmentIcon(name, mimeType)
  const detailText = error ?? statusText

  return (
    <li
      data-slot="attachment-item"
      data-status={resolvedStatus}
      className={cn(
        'flex items-center gap-3 rounded-lg border bg-card px-3 py-2 text-sm text-card-foreground transition-colors data-[status=error]:border-destructive/40 data-[status=error]:bg-destructive/5',
        className,
      )}
      {...props}
    >
      <span
        data-slot="attachment-icon"
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-md border bg-muted/50 text-muted-foreground',
          isError && 'border-destructive/30 bg-destructive/10 text-destructive',
        )}
      >
        {icon ?? <FileTypeIcon className="size-4" aria-hidden="true" />}
      </span>

      <div className="grid min-w-0 flex-1 gap-0.5">
        <span className="truncate font-medium text-foreground" title={name}>
          {name}
        </span>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
          {size !== undefined ? (
            <span className="font-mono tabular-nums">
              {formatAttachmentSize(size)}
            </span>
          ) : null}
          {detailText ? (
            <span
              className={cn(
                'inline-flex items-center gap-1',
                isError && 'text-destructive',
              )}
            >
              {isUploading ? (
                <Loader2Icon
                  className="size-3 animate-spin"
                  aria-hidden="true"
                />
              ) : null}
              <span>{detailText}</span>
            </span>
          ) : null}
        </div>
      </div>

      {onRemove ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={onRemove}
          aria-label={removeLabel ?? `Remove ${name}`}
          className="shrink-0 text-muted-foreground hover:text-foreground"
        >
          <XIcon className="size-3.5" aria-hidden="true" />
        </Button>
      ) : null}
    </li>
  )
}

export {
  AttachmentDropzone,
  AttachmentItem,
  AttachmentList,
  formatAttachmentSize,
  type AttachmentDropzoneProps,
  type AttachmentItemProps,
  type AttachmentStatus,
}
