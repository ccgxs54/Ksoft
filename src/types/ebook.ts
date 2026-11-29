export type FormatContainerType =
  | 'text'
  | 'epub-zip'
  | 'mobi-pdb'
  | 'azw3-kf8'
  | 'xml-html'
  | 'json-struct'
  | 'custom-template';

export interface EbookFormatSpec {
  id: string;
  ext: string;
  name: string;
  category: 'core' | 'preset' | 'custom';
  mimeType: string;
  description: string;
  deviceSupport: string;
  containerType: FormatContainerType;
  supportsChapters: boolean;
  supportsMetadata: boolean;
  supportsStyling: boolean;
  customTemplate?: {
    headerTemplate: string;
    chapterTemplate: string;
    footerTemplate: string;
  };
}

export interface NovelChapter {
  id: string;
  index: number;
  title: string;
  content: string;
  wordCount: number;
}

export interface CoverAsset {
  /** Base64 data URL of Kindle-spec 1000x1600 baseline JPEG for UI preview */
  dataUrl: string;
  /** Raw JPEG bytes (1000x1600, sRGB baseline) embedded into EPUB/MOBI/AZW3 */
  jpegBytes: Uint8Array;
  /** Raw JPEG thumbnail bytes (300x480) embedded into MOBI/AZW3 EXTH 202 for Kindle library grid */
  thumbBytes: Uint8Array;
  width: number;
  height: number;
  sourceLabel: string;
  originType: 'online' | 'generated' | 'upload' | 'embedded';
}

export interface CoverCandidate {
  id: string;
  title: string;
  author: string;
  source: string;
  previewUrl: string;
  originType: 'online' | 'generated';
  score: number;
  stylePresetId?: string;
  publisher?: string;
}

export interface CoverSettings {
  /** true = 自动直接应用第一个最优选项; false = 提供多款候选封面让用户选择 */
  autoApplyBest: boolean;
  /** true = 导入或新建小说时自动联网搜索/生成封面 */
  autoSearchOnImport: boolean;
  /** Kindle 墨水屏 16 级灰度预览 */
  kindleGrayscalePreview: boolean;
}

export interface TypographyOptions {
  chapterRegex: string;
  indentTwoSpaces: boolean;
  removeExtraBlankLines: boolean;
  normalizePunctuation: boolean;
  chineseConversion: 'none' | 's2t' | 't2s';
  includeTocPage: boolean;
  paragraphSpacing: 'compact' | 'normal' | 'relaxed';
  forceEncoding: 'auto' | 'utf-8' | 'gb18030' | 'utf-16le' | 'big5';
}

export interface NovelDocument {
  id: string;
  fileName: string;
  fileSize: number;
  sourceFormat: string;
  targetFormat: string;
  detectedEncoding: string;
  title: string;
  author: string;
  language: string;
  publisher: string;
  description: string;
  chapters: NovelChapter[];
  totalWords: number;
  cover?: CoverAsset;
  /** Raw cover image bytes extracted from EPUB/MOBI/AZW3 prior to Kindle 1000x1600 normalization */
  embeddedCover?: {
    bytes: Uint8Array;
    mime: string;
  };
  rawBuffer?: ArrayBuffer;
  status: 'ready' | 'converting' | 'completed' | 'error';
  errorMessage?: string;
  convertedBlob?: Blob;
  convertedFileName?: string;
  convertedSize?: number;
  convertedAt?: string;
}
