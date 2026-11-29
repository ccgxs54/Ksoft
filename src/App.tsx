/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  CoverAsset,
  CoverSettings,
  EbookFormatSpec,
  NovelDocument,
  TypographyOptions,
} from './types/ebook';
import {
  CORE_FORMATS,
  COMMON_ADDABLE_FORMATS,
} from './utils/defaultFormats';
import {
  parseNovelFile,
  convertNovelToFormat,
  formatBytes,
} from './utils/ebookEngine';
import {
  buildGeneratedCoverAsset,
  normalizeImageBytesToKindleCover,
  normalizeImageToKindleCover,
  resolveCandidateToKindleCover,
  searchCoverCandidates,
} from './utils/coverEngine';
import {
  M3Icon,
  M3SegmentedButton,
  M3Snackbar,
  M3Switch,
} from './components/M3Primitives';
import { FormatManagerPanel } from './components/FormatManagerModal';
import { ChapterReaderPanel } from './components/ChapterReaderPanel';
import { CoverStudioPanel } from './components/CoverStudioPanel';
import { ZLibraryPanel } from './components/ZLibraryPanel';

const STORAGE_KEY_FORMATS = 'ksoft_enabled_formats_v1';
const STORAGE_KEY_M3_SEED = 'ksoft_m3_seed_v2';
const STORAGE_KEY_M3_MODE = 'ksoft_m3_mode_v2';
const STORAGE_KEY_COVER_SETTINGS = 'ksoft_cover_settings_v1';

// Smoothly read from new Ksoft storage keys with fallback migration from legacy keys
function readMigratedStorage(newKey: string, legacyKey: string): string | null {
  try {
    const current = localStorage.getItem(newKey);
    if (current !== null) return current;
    const legacy = localStorage.getItem(legacyKey);
    if (legacy !== null) {
      localStorage.setItem(newKey, legacy);
      localStorage.removeItem(legacyKey);
      return legacy;
    }
  } catch {
    // ignore storage error
  }
  return null;
}

type M3SeedId = 'blue' | 'purple' | 'teal' | 'rose';
type M3ModeId = 'light' | 'dark';
type WorkspaceView = 'workbench' | 'library' | 'covers' | 'inspector' | 'formats';

const SEED_OPTIONS: Array<{ id: M3SeedId; label: string; swatch: string }> = [
  { id: 'blue', label: '默认蓝', swatch: '#0B57D0' },
  { id: 'purple', label: '紫罗兰', swatch: '#6750A4' },
  { id: 'teal', label: '青瓷绿', swatch: '#006A60' },
  { id: 'rose', label: '绛红', swatch: '#8F4A59' },
];

const DEFAULT_TYPOGRAPHY_OPTIONS: TypographyOptions = {
  chapterRegex:
    '^\\s*(第[零一二三四五六七八九十百千万0-9]+[章回节卷集部篇]|Chapter\\s+\\d+|楔子|序章|引子|尾声|番外)',
  indentTwoSpaces: true,
  removeExtraBlankLines: true,
  normalizePunctuation: true,
  chineseConversion: 'none',
  includeTocPage: true,
  paragraphSpacing: 'normal',
  forceEncoding: 'auto',
};

const DEFAULT_COVER_SETTINGS: CoverSettings = {
  autoApplyBest: true,
  autoSearchOnImport: true,
  kindleGrayscalePreview: false,
};

export default function App() {
  // Material You Dynamic Color Seed + Light/Dark Scheme
  const [m3Seed, setM3Seed] = useState<M3SeedId>(() => {
    const saved = readMigratedStorage(STORAGE_KEY_M3_SEED, 'mojuan_m3_seed_v2') as M3SeedId | null;
    return saved && ['blue', 'purple', 'teal', 'rose'].includes(saved) ? saved : 'blue';
  });

  const [m3Mode, setM3Mode] = useState<M3ModeId>(() => {
    const saved = readMigratedStorage(STORAGE_KEY_M3_MODE, 'mojuan_m3_mode_v2') as M3ModeId | null;
    return saved === 'dark' ? 'dark' : 'light';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-m3-seed', m3Seed);
    document.documentElement.setAttribute('data-m3-mode', m3Mode);
    try {
      localStorage.setItem(STORAGE_KEY_M3_SEED, m3Seed);
      localStorage.setItem(STORAGE_KEY_M3_MODE, m3Mode);
    } catch {
      // ignore storage error
    }
  }, [m3Seed, m3Mode]);

  // Cover Settings (Auto-Apply Best vs Multi-Select Picker)
  const [coverSettings, setCoverSettings] = useState<CoverSettings>(() => {
    try {
      const saved = readMigratedStorage(STORAGE_KEY_COVER_SETTINGS, 'mojuan_cover_settings_v1');
      if (saved) return { ...DEFAULT_COVER_SETTINGS, ...JSON.parse(saved) };
    } catch {
      // ignore storage error
    }
    return DEFAULT_COVER_SETTINGS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_COVER_SETTINGS, JSON.stringify(coverSettings));
    } catch {
      // ignore storage error
    }
  }, [coverSettings]);

  // Active formats: 4 required core formats (.txt, .epub, .mobi, .azw3) + user-enabled common/custom formats
  const [activeFormats, setActiveFormats] = useState<EbookFormatSpec[]>(() => {
    try {
      const saved = readMigratedStorage(STORAGE_KEY_FORMATS, 'mojuan_enabled_formats_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as EbookFormatSpec[];
        const coreIds = new Set(CORE_FORMATS.map((c) => c.id));
        const customAndPreset = parsed.filter((p) => !coreIds.has(p.id));
        return [...CORE_FORMATS, ...customAndPreset];
      }
    } catch {
      // ignore storage error
    }
    return [
      ...CORE_FORMATS,
      COMMON_ADDABLE_FORMATS[0], // .md
      COMMON_ADDABLE_FORMATS[1], // .html
    ];
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_FORMATS, JSON.stringify(activeFormats));
    } catch {
      // ignore storage error
    }
  }, [activeFormats]);

  const [documents, setDocuments] = useState<NovelDocument[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [globalTargetFormat, setGlobalTargetFormat] = useState<string>('epub');
  const [typographyOptions, setTypographyOptions] = useState<TypographyOptions>(
    DEFAULT_TYPOGRAPHY_OPTIONS
  );
  const [activeView, setActiveView] = useState<WorkspaceView>('workbench');
  const [isPasteModalOpen, setIsPasteModalOpen] = useState<boolean>(false);
  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [matchingCoverDocId, setMatchingCoverDocId] = useState<string | null>(null);

  // M3 Snackbar notification state
  const [snackbar, setSnackbar] = useState<{
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);
  const snackbarTimerRef = useRef<number | null>(null);

  const showSnackbar = useCallback(
    (message: string, actionLabel?: string, onAction?: () => void) => {
      if (snackbarTimerRef.current) window.clearTimeout(snackbarTimerRef.current);
      setSnackbar({ message, actionLabel, onAction });
      snackbarTimerRef.current = window.setTimeout(() => {
        setSnackbar(null);
      }, 4500);
    },
    []
  );

  // Quick paste modal states
  const [pasteTitle, setPasteTitle] = useState<string>('');
  const [pasteAuthor, setPasteAuthor] = useState<string>('');
  const [pasteSourceExt, setPasteSourceExt] = useState<string>('txt');
  const [pasteContent, setPasteContent] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Auto-attach cover helper (respects coverSettings.autoApplyBest)
  const autoMatchCoverForDoc = useCallback(
    async (doc: NovelDocument, forceAutoApply = false) => {
      if (!forceAutoApply && !coverSettings.autoApplyBest) {
        setSelectedDocId(doc.id);
        setActiveView('covers');
        showSnackbar(`请为《${doc.title}》选择封面`);
        return;
      }

      setMatchingCoverDocId(doc.id);
      try {
        const res = await searchCoverCandidates(doc.title, doc.author);
        let appliedCover: CoverAsset | null = null;
        for (const cand of res.candidates) {
          try {
            appliedCover = await resolveCandidateToKindleCover(cand, doc.title, doc.author);
            break;
          } catch {
            continue;
          }
        }
        if (!appliedCover) {
          appliedCover = buildGeneratedCoverAsset(doc.title, doc.author, 0);
        }

        setDocuments((prev) =>
          prev.map((d) =>
            d.id === doc.id ? { ...d, cover: appliedCover!, status: 'ready' } : d
          )
        );
        showSnackbar(
          `已为《${doc.title}》匹配封面`,
          '更换',
          () => {
            setSelectedDocId(doc.id);
            setActiveView('covers');
          }
        );
      } finally {
        setMatchingCoverDocId(null);
      }
    },
    [coverSettings.autoApplyBest, showSnackbar]
  );

  const selectedDoc = documents.find((d) => d.id === selectedDocId) || documents[0] || null;

  // Unified in-memory book import pipeline shared by local file picker and Z-Library downloads.
  // Applies 4-tier Kindle cover adaptation: Embedded -> Z-Library Proxy -> Ksoft Online Search -> Built-in Editorial
  const importBookBuffer = useCallback(
    async (payload: {
      fileName: string;
      buffer: ArrayBuffer;
      metaOverrides?: {
        title?: string;
        author?: string;
        publisher?: string;
        coverProxyUrl?: string;
      };
      source: 'local' | 'zlibrary';
    }) => {
      const parsedRaw = await parseNovelFile(
        payload.fileName,
        payload.buffer,
        globalTargetFormat,
        typographyOptions
      );

      const dotIdx = payload.fileName.lastIndexOf('.');
      const fileBaseName = dotIdx > 0 ? payload.fileName.substring(0, dotIdx) : payload.fileName;
      const overrides = payload.metaOverrides;
      const mergedTitle =
        overrides?.title && (!parsedRaw.title || parsedRaw.title === fileBaseName)
          ? overrides.title
          : parsedRaw.title;
      const mergedAuthor =
        overrides?.author && (!parsedRaw.author || parsedRaw.author === '佚名')
          ? overrides.author
          : parsedRaw.author;
      const mergedPublisher =
        overrides?.publisher && (!parsedRaw.publisher || parsedRaw.publisher === 'Ksoft')
          ? overrides.publisher
          : parsedRaw.publisher;

      const embeddedBytes = parsedRaw.embeddedCover;
      const cleanDoc: NovelDocument = {
        ...parsedRaw,
        title: mergedTitle,
        author: mergedAuthor,
        publisher: mergedPublisher,
        embeddedCover: undefined,
      };

      // Priority 1: High-res embedded cover inside EPUB / MOBI / AZW3 (>= 300x450)
      let resolvedCover: CoverAsset | null = null;
      if (embeddedBytes) {
        resolvedCover = await normalizeImageBytesToKindleCover(
          embeddedBytes.bytes,
          embeddedBytes.mime,
          '电子书内嵌封面',
          'embedded',
          300,
          450
        );
      }

      // Priority 2: Z-Library catalog cover via controlled backend proxy
      if (!resolvedCover && overrides?.coverProxyUrl) {
        try {
          resolvedCover = await normalizeImageToKindleCover(
            overrides.coverProxyUrl,
            'Z-Library 书库封面',
            'online'
          );
        } catch {
          resolvedCover = null;
        }
      }

      const finalDoc: NovelDocument = resolvedCover
        ? { ...cleanDoc, cover: resolvedCover }
        : cleanDoc;

      setDocuments((prev) => [finalDoc, ...prev]);
      setSelectedDocId(finalDoc.id);

      if (resolvedCover) {
        if (payload.source === 'zlibrary') {
          showSnackbar(
            `已导入《${finalDoc.title}》并自动适配封面`,
            '前往转换',
            () => setActiveView('workbench')
          );
        }
        return;
      }

      // Priority 3 & 4: Fall back to Ksoft online cover studio or editorial cover
      if (coverSettings.autoSearchOnImport) {
        if (coverSettings.autoApplyBest) {
          autoMatchCoverForDoc(finalDoc, true);
        } else if (payload.source === 'zlibrary') {
          showSnackbar(
            `已导入《${finalDoc.title}》`,
            '挑选封面',
            () => {
              setSelectedDocId(finalDoc.id);
              setActiveView('covers');
            }
          );
        } else {
          setActiveView('covers');
          showSnackbar(`已导入《${finalDoc.title}》，请选择封面`);
        }
      } else if (payload.source === 'zlibrary') {
        showSnackbar(
          `已导入《${finalDoc.title}》到工作台`,
          '前往转换',
          () => setActiveView('workbench')
        );
      }
    },
    [
      autoMatchCoverForDoc,
      coverSettings.autoApplyBest,
      coverSettings.autoSearchOnImport,
      globalTargetFormat,
      showSnackbar,
      typographyOptions,
    ]
  );

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    let importedCount = 0;
    let lastError: string | null = null;
    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      try {
        const buffer = await file.arrayBuffer();
        await importBookBuffer({
          fileName: file.name,
          buffer,
          source: 'local',
        });
        importedCount++;
      } catch (err) {
        lastError = err instanceof Error ? err.message : `无法解析 ${file.name}`;
      }
    }
    if (lastError) {
      showSnackbar(lastError);
    } else if (importedCount > 0 && !coverSettings.autoSearchOnImport) {
      showSnackbar(`已导入 ${importedCount} 个文件`);
    }
  };

  const handleCreateFromPaste = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteContent.trim()) return;
    const cleanTitle = pasteTitle.trim() || '未命名文档';
    const fullText = `书名：${cleanTitle}\n作者：${pasteAuthor.trim() || '佚名'}\n\n${pasteContent}`;
    const buffer = new TextEncoder().encode(fullText).buffer;
    const parsed = await parseNovelFile(
      `${cleanTitle}.${pasteSourceExt}`,
      buffer,
      globalTargetFormat,
      typographyOptions
    );
    setDocuments((prev) => [parsed, ...prev]);
    setSelectedDocId(parsed.id);
    setPasteTitle('');
    setPasteAuthor('');
    setPasteContent('');
    setIsPasteModalOpen(false);

    if (coverSettings.autoSearchOnImport) {
      autoMatchCoverForDoc(parsed, false);
    } else {
      showSnackbar(`已添加《${parsed.title}》（${parsed.chapters.length} 章）`);
    }
  };

  const handleDownloadConverted = (doc: NovelDocument) => {
    if (!doc.convertedBlob || !doc.convertedFileName) return;
    const url = URL.createObjectURL(doc.convertedBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.convertedFileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  const handleConvertSingle = async (
    doc: NovelDocument,
    overrideFormatId?: string,
    autoDownload = false
  ) => {
    const targetFmtId = overrideFormatId || doc.targetFormat;
    const targetSpec =
      activeFormats.find((f) => f.id === targetFmtId) ||
      CORE_FORMATS.find((f) => f.id === targetFmtId) ||
      CORE_FORMATS[1];

    setDocuments((prev) =>
      prev.map((d) =>
        d.id === doc.id
          ? { ...d, targetFormat: targetSpec.id, status: 'converting', errorMessage: undefined }
          : d
      )
    );

    try {
      const res = await convertNovelToFormat(doc, targetSpec, typographyOptions);
      const nowStr = new Date().toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      const updatedDoc: NovelDocument = {
        ...doc,
        targetFormat: targetSpec.id,
        status: 'completed',
        convertedBlob: res.blob,
        convertedFileName: res.fileName,
        convertedSize: res.size,
        convertedAt: nowStr,
      };
      setDocuments((prev) => prev.map((d) => (d.id === doc.id ? updatedDoc : d)));
      if (autoDownload) {
        handleDownloadConverted(updatedDoc);
        showSnackbar(`已导出 ${res.fileName}（${formatBytes(res.size)}）`);
      }
    } catch (err) {
      setDocuments((prev) =>
        prev.map((d) =>
          d.id === doc.id
            ? {
                ...d,
                status: 'error',
                errorMessage: err instanceof Error ? err.message : '转换失败',
              }
            : d
        )
      );
      showSnackbar('转换失败，请检查源文件后重试');
    }
  };

  const handleConvertAll = async () => {
    for (const doc of documents) {
      await handleConvertSingle(doc, undefined, false);
    }
    showSnackbar(`已完成全部 ${documents.length} 项转换`);
  };

  const handleApplyGlobalTargetFormat = (fmtId: string) => {
    setGlobalTargetFormat(fmtId);
    setDocuments((prev) =>
      prev.map((d) => ({
        ...d,
        targetFormat: fmtId,
        status: 'ready',
      }))
    );
  };

  const handleResplitDoc = async (doc: NovelDocument, newOpts: TypographyOptions) => {
    if (!doc.rawBuffer) return;
    const reparsed = await parseNovelFile(
      doc.fileName,
      doc.rawBuffer,
      doc.targetFormat,
      newOpts
    );
    setDocuments((prev) =>
      prev.map((d) =>
        d.id === doc.id
          ? {
              ...reparsed,
              id: doc.id,
              title: doc.title,
              author: doc.author,
              publisher: doc.publisher,
              description: doc.description,
              cover: doc.cover,
              targetFormat: doc.targetFormat,
            }
          : d
      )
    );
    showSnackbar(`已按新规则重新切分《${doc.title}》，共识别 ${reparsed.chapters.length} 章`);
  };

  const handleApplyCover = (docId: string, cover: CoverAsset | undefined, toastMsg: string) => {
    setDocuments((prev) =>
      prev.map((d) => (d.id === docId ? { ...d, cover, status: 'ready' } : d))
    );
    showSnackbar(toastMsg);
  };

  const handleTogglePresetFormat = (spec: EbookFormatSpec) => {
    setActiveFormats((prev) => {
      const exists = prev.some((f) => f.id === spec.id);
      if (exists) {
        if (spec.category === 'core') return prev;
        return prev.filter((f) => f.id !== spec.id);
      }
      return [...prev, spec];
    });
  };

  const handleAddCustomFormat = (spec: EbookFormatSpec) => {
    setActiveFormats((prev) => [...prev, spec]);
  };

  const handleRemoveCustomFormat = (id: string) => {
    setActiveFormats((prev) => prev.filter((f) => f.id !== id || f.category === 'core'));
  };

  const filteredDocuments = documents.filter(
    (d) =>
      d.title.toLowerCase().includes(searchFilter.toLowerCase()) ||
      d.author.toLowerCase().includes(searchFilter.toLowerCase()) ||
      d.sourceFormat.toLowerCase().includes(searchFilter.toLowerCase()) ||
      d.targetFormat.toLowerCase().includes(searchFilter.toLowerCase())
  );

  const acceptExtensions = activeFormats.map((f) => f.ext).join(',');

  const navDestinations: Array<{
    id: WorkspaceView;
    label: string;
    icon: string;
    count?: number;
  }> = [
    { id: 'workbench', label: '转换', icon: 'swap_horiz', count: documents.length },
    { id: 'library', label: '书库', icon: 'travel_explore' },
    { id: 'covers', label: '封面', icon: 'photo_library' },
    { id: 'inspector', label: '章节', icon: 'auto_stories' },
    { id: 'formats', label: '格式', icon: 'extension', count: activeFormats.length },
  ];

  const viewTitles: Record<WorkspaceView, string> = {
    workbench: '格式转换',
    library: '在线书库',
    covers: '封面设置',
    inspector: '章节与元数据',
    formats: '格式管理',
  };

  return (
    <div className="min-h-screen bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-on-surface)] flex flex-col">
      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={`${acceptExtensions},.txt,.epub,.mobi,.azw3,.md,.html,.fb2,.rtf,.pdb,.umd,.json`}
        onChange={(e) => {
          handleFilesSelected(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* =====================================================================
          Top App Bar (Strict 3-Zone Contract separated by gap-8)
          ===================================================================== */}
      <header className="sticky top-0 z-30 h-16 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)]/95 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-8 px-6">
          {/* Zone 1: Single text element Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveView('workbench');
            }}
            className="text-lg font-bold tracking-tight text-[var(--md-sys-color-on-surface)] whitespace-nowrap shrink-0"
          >
            Ksoft
          </a>

          {/* Zone 2: 5 concise single-line text navigation links */}
          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[var(--md-sys-color-on-surface-variant)]">
            {navDestinations.map((dest) => (
              <button
                key={dest.id}
                type="button"
                onClick={() => setActiveView(dest.id)}
                className={`transition-colors hover:text-[var(--md-sys-color-primary)] hover:underline underline-offset-8 whitespace-nowrap shrink-0 ${
                  activeView === dest.id
                    ? 'text-[var(--md-sys-color-primary)] font-semibold underline'
                    : ''
                }`}
              >
                {dest.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single Primary M3 Filled Button */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="md-state-layer inline-flex h-10 items-center gap-2 rounded-full bg-[var(--md-sys-color-primary)] px-5 text-sm font-medium text-[var(--md-sys-color-on-primary)] md-elevation-1 whitespace-nowrap shrink-0"
            >
              <M3Icon name="upload_file" size={18} />
              <span>导入文件</span>
            </button>
          </div>
        </div>
      </header>

      {/* =====================================================================
          Canonical Material Design 3 Adaptive Shell:
          Left M3 Navigation Rail (88px) + Main Content Viewport
          ===================================================================== */}
      <div className="mx-auto flex w-full max-w-[1440px] flex-1">
        {/* Desktop M3 Navigation Rail */}
        <aside
          aria-label="主导航栏"
          className="hidden md:flex w-[88px] shrink-0 flex-col items-center justify-between border-r border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)] py-5 sticky top-16 h-[calc(100vh-64px)]"
        >
          <div className="flex flex-col items-center gap-5 w-full">
            {/* Canonical M3 FAB (56x56dp, 16dp large corner radius, primary-container) */}
            <button
              type="button"
              onClick={() => setIsPasteModalOpen(true)}
              title="粘贴新建小说文稿"
              className="md-state-layer flex h-14 w-14 items-center justify-center rounded-[16px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] md-elevation-3"
            >
              <M3Icon name="edit_square" size={24} />
            </button>

            {/* M3 Rail Destinations with 56x32dp Active Indicator Pill */}
            <div className="flex flex-col items-center gap-3 w-full">
              {navDestinations.map((dest) => {
                const isActive = activeView === dest.id;
                return (
                  <button
                    key={dest.id}
                    type="button"
                    onClick={() => setActiveView(dest.id)}
                    className="group flex flex-col items-center gap-1 w-full focus-visible:outline-none"
                  >
                    <div
                      className={`md-state-layer flex h-8 w-14 items-center justify-center rounded-full transition-colors ${
                        isActive
                          ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                          : 'text-[var(--md-sys-color-on-surface-variant)] group-hover:bg-[var(--md-sys-color-surface-container-high)]'
                      }`}
                    >
                      <M3Icon name={dest.icon} filled={isActive} size={22} />
                    </div>
                    <span
                      className={`md-label-medium whitespace-nowrap ${
                        isActive
                          ? 'text-[var(--md-sys-color-on-surface)] font-semibold'
                          : 'text-[var(--md-sys-color-on-surface-variant)]'
                      }`}
                    >
                      {dest.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Rail Footer: Material You Dynamic Seed Picker & Dark Mode Toggle */}
          <div className="relative flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => setIsThemeMenuOpen((prev) => !prev)}
              title="主题色"
              aria-label="切换主题色"
              className="md-state-layer flex h-11 w-11 items-center justify-center rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)]"
            >
              <M3Icon name="palette" filled={isThemeMenuOpen} size={22} />
            </button>

            <button
              type="button"
              onClick={() => setM3Mode((m) => (m === 'light' ? 'dark' : 'light'))}
              title={m3Mode === 'light' ? '深色模式' : '浅色模式'}
              aria-label="切换浅色或深色模式"
              className="md-state-layer flex h-11 w-11 items-center justify-center rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)]"
            >
              <M3Icon name={m3Mode === 'light' ? 'dark_mode' : 'light_mode'} size={22} />
            </button>

            {/* Material You Seed Popover Menu */}
            {isThemeMenuOpen && (
              <div className="absolute bottom-14 left-20 z-40 w-44 rounded-[16px] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] p-2.5 md-elevation-3">
                <div className="px-2 pb-1.5 md-label-medium text-[var(--md-sys-color-on-surface-variant)]">
                  主题色
                </div>
                <div className="space-y-1">
                  {SEED_OPTIONS.map((seed) => {
                    const active = m3Seed === seed.id;
                    return (
                      <button
                        key={seed.id}
                        type="button"
                        onClick={() => {
                          setM3Seed(seed.id);
                          setIsThemeMenuOpen(false);
                        }}
                        className={`md-state-layer flex w-full items-center justify-between rounded-[12px] px-3 py-2 text-xs font-medium ${
                          active
                            ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                            : 'text-[var(--md-sys-color-on-surface)]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <span
                            className="h-4 w-4 rounded-full border border-black/15"
                            style={{ backgroundColor: seed.swatch }}
                          />
                          <span>{seed.label}</span>
                        </span>
                        {active && <M3Icon name="check" size={16} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Main Workspace Canvas */}
        <main className="flex-1 min-w-0 px-5 py-6 pb-28 md:px-8 md:pb-10 space-y-5">
          {/* Page Header & Contextual Controls */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1 className="md-headline-small text-[var(--md-sys-color-on-surface)]">
              {viewTitles[activeView]}
            </h1>

            {/* Active Book Switcher when in Cover Studio or Chapter Inspector */}
            {(activeView === 'covers' || activeView === 'inspector') && documents.length > 0 && (
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <select
                  aria-label="切换当前编辑小说"
                  value={selectedDoc?.id || ''}
                  onChange={(e) => setSelectedDocId(e.target.value)}
                  className="h-10 rounded-full border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] px-4 text-xs font-medium text-[var(--md-sys-color-on-surface)] focus:border-[var(--md-sys-color-primary)] focus:outline-none"
                >
                  {documents.map((d) => (
                    <option key={d.id} value={d.id}>
                      《{d.title}》 (.{d.sourceFormat} → .{d.targetFormat})
                    </option>
                  ))}
                </select>

                {selectedDoc && (
                  <button
                    type="button"
                    onClick={() => handleConvertSingle(selectedDoc, undefined, true)}
                    className="md-state-layer inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-primary)] px-5 text-xs font-medium text-[var(--md-sys-color-on-primary)] md-elevation-1 whitespace-nowrap shrink-0"
                  >
                    <M3Icon name="download" size={18} />
                    <span>导出 .{selectedDoc.targetFormat.toUpperCase()}</span>
                  </button>
                )}
              </div>
            )}

            {/* Quick action buttons on Workbench */}
            {activeView === 'workbench' && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsPasteModalOpen(true)}
                  className="md-state-layer inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-secondary-container)] px-4 text-xs font-medium text-[var(--md-sys-color-on-secondary-container)] whitespace-nowrap shrink-0"
                >
                  <M3Icon name="edit_note" size={18} />
                  <span>粘贴文本</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('formats')}
                  className="md-state-layer inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--md-sys-color-outline)] px-4 text-xs font-medium text-[var(--md-sys-color-on-surface)] whitespace-nowrap shrink-0"
                >
                  <M3Icon name="tune" size={16} />
                  <span>管理格式 ({activeFormats.length})</span>
                </button>
              </div>
            )}
          </div>

          {/* =================================================================
              VIEW 1: WORKBENCH (Format Matrix + Dropzone + Conversion Queue)
              ================================================================= */}
          {activeView === 'workbench' && (
            <div className="space-y-5">
              {/* Target Format Matrix Surface */}
              <section className="rounded-[24px] bg-[var(--md-sys-color-surface-container-low)] p-5">
                <div className="flex items-center justify-between gap-4 pb-3 border-b border-[var(--md-sys-color-outline-variant)]">
                  <h2 className="md-title-medium text-[var(--md-sys-color-on-surface)]">
                    目标格式
                  </h2>
                  <span className="md-body-small text-[var(--md-sys-color-on-surface-variant)]">
                    当前：.{globalTargetFormat.toUpperCase()}
                  </span>
                </div>

                <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                  {activeFormats.map((fmt) => {
                    const isSelected = globalTargetFormat === fmt.id;
                    return (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() => handleApplyGlobalTargetFormat(fmt.id)}
                        className={`md-state-layer flex flex-col items-start justify-between rounded-[14px] border px-3.5 py-3 text-left ${
                          isSelected
                            ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                            : 'border-transparent bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface)]'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="font-mono-tabular text-sm font-bold">
                            {fmt.ext.toUpperCase()}
                          </span>
                          {isSelected && <M3Icon name="check_circle" filled size={18} />}
                        </div>
                        <div className="mt-1.5 w-full truncate text-xs opacity-80">
                          {fmt.name}
                        </div>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setActiveView('formats')}
                    className="md-state-layer flex flex-col items-center justify-center gap-1 rounded-[14px] border border-dashed border-[var(--md-sys-color-outline)] bg-transparent px-3.5 py-3 text-[var(--md-sys-color-primary)]"
                  >
                    <M3Icon name="add" size={20} />
                    <span className="text-xs font-medium whitespace-nowrap">
                      更多格式
                    </span>
                  </button>
                </div>
              </section>

              {/* Main 2-Column Split: Left Upload & M3 Controls | Right Conversion Queue */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
                {/* Left 4 Columns */}
                <div className="space-y-5 lg:col-span-4">
                  {/* M3 Drag & Drop Surface */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      handleFilesSelected(e.dataTransfer.files);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    className={`cursor-pointer rounded-[24px] border-2 border-dashed p-6 text-center transition-all ${
                      isDragging
                        ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/40'
                        : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] hover:border-[var(--md-sys-color-primary)]'
                    }`}
                  >
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[16px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
                      <M3Icon name="cloud_upload" size={24} />
                    </div>
                    <h3 className="md-title-medium mt-3 text-[var(--md-sys-color-on-surface)]">
                      拖拽或点击导入文件
                    </h3>
                    <p className="md-body-small mt-1 text-[var(--md-sys-color-on-surface-variant)]">
                      支持 .txt / .epub / .mobi / .azw3 等格式，支持批量导入
                    </p>
                  </div>

                  {/* Quick Cover Mode & Typography M3 Settings Card */}
                  <div className="rounded-[24px] bg-[var(--md-sys-color-surface-container-low)] p-5 space-y-4">
                    <div className="border-b border-[var(--md-sys-color-outline-variant)] pb-3">
                      <h3 className="md-title-medium text-[var(--md-sys-color-on-surface)]">
                        转换选项
                      </h3>
                    </div>

                    {/* Cover Auto-Apply vs Multi-Select M3 Switch directly accessible on Workbench */}
                    <div className="rounded-[16px] bg-[var(--md-sys-color-surface-container-lowest)] p-3.5 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
                            自动应用最优封面
                          </div>
                          <div className="mt-0.5 text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                            {coverSettings.autoApplyBest ? '选用首选封面' : '手动挑选候选'}
                          </div>
                        </div>
                        <M3Switch
                          checked={coverSettings.autoApplyBest}
                          onChange={(checked) =>
                            setCoverSettings((prev) => ({ ...prev, autoApplyBest: checked }))
                          }
                          ariaLabel="封面直接选用最优项开关"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-3 border-t border-[var(--md-sys-color-outline-variant)] pt-3">
                        <span className="text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
                          导入时自动搜封面
                        </span>
                        <M3Switch
                          checked={coverSettings.autoSearchOnImport}
                          onChange={(checked) =>
                            setCoverSettings((prev) => ({
                              ...prev,
                              autoSearchOnImport: checked,
                            }))
                          }
                          ariaLabel="导入时自动联网搜封面"
                        />
                      </div>
                    </div>

                    {/* M3 Segmented Buttons for Script & Density */}
                    <div className="space-y-3">
                      <div>
                        <div className="md-label-medium mb-1.5 text-[var(--md-sys-color-on-surface-variant)]">
                          简繁转换
                        </div>
                        <M3SegmentedButton
                          fullWidth
                          ariaLabel="简繁转换"
                          value={typographyOptions.chineseConversion}
                          onChange={(v) =>
                            setTypographyOptions((prev) => ({ ...prev, chineseConversion: v }))
                          }
                          options={[
                            { id: 'none', label: '保持原文' },
                            { id: 's2t', label: '简转繁' },
                            { id: 't2s', label: '繁转简' },
                          ]}
                        />
                      </div>

                      <div>
                        <div className="md-label-medium mb-1.5 text-[var(--md-sys-color-on-surface-variant)]">
                          段落间距
                        </div>
                        <M3SegmentedButton
                          fullWidth
                          ariaLabel="段落间距"
                          value={typographyOptions.paragraphSpacing}
                          onChange={(v) =>
                            setTypographyOptions((prev) => ({ ...prev, paragraphSpacing: v }))
                          }
                          options={[
                            { id: 'compact', label: '紧凑' },
                            { id: 'normal', label: '标准' },
                            { id: 'relaxed', label: '宽松' },
                          ]}
                        />
                      </div>
                    </div>

                    {/* Typography M3 Switches */}
                    <div className="space-y-3 border-t border-[var(--md-sys-color-outline-variant)] pt-3.5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs text-[var(--md-sys-color-on-surface)]">
                          段首缩进
                        </span>
                        <M3Switch
                          checked={typographyOptions.indentTwoSpaces}
                          onChange={(checked) =>
                            setTypographyOptions((prev) => ({
                              ...prev,
                              indentTwoSpaces: checked,
                            }))
                          }
                          ariaLabel="段首缩进"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs text-[var(--md-sys-color-on-surface)]">
                          生成目录页
                        </span>
                        <M3Switch
                          checked={typographyOptions.includeTocPage}
                          onChange={(checked) =>
                            setTypographyOptions((prev) => ({
                              ...prev,
                              includeTocPage: checked,
                            }))
                          }
                          ariaLabel="生成目录页"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right 8 Columns: Conversion Queue Surface */}
                <div className="lg:col-span-8 flex flex-col overflow-hidden rounded-[24px] bg-[var(--md-sys-color-surface-container-low)]">
                  {/* Queue Header with M3 Docked Search Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--md-sys-color-outline-variant)] px-5 py-4">
                    <div className="flex items-baseline gap-2.5">
                      <h3 className="md-title-medium text-[var(--md-sys-color-on-surface)]">
                        转换队列
                      </h3>
                      {documents.length > 0 && (
                        <span className="md-body-small text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
                          {documents.length} 项 ·{' '}
                          {documents.reduce((acc, d) => acc + d.totalWords, 0).toLocaleString()} 字
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <div className="flex h-9 items-center gap-2 rounded-full bg-[var(--md-sys-color-surface-container-high)] px-3.5">
                        <M3Icon
                          name="search"
                          size={18}
                          className="text-[var(--md-sys-color-on-surface-variant)]"
                        />
                        <input
                          type="search"
                          value={searchFilter}
                          onChange={(e) => setSearchFilter(e.target.value)}
                          placeholder="筛选文件..."
                          className="w-32 bg-transparent text-xs text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none sm:w-40"
                        />
                      </div>

                      {documents.length > 0 && (
                        <button
                          type="button"
                          onClick={handleConvertAll}
                          className="md-state-layer inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-primary)] px-4 text-xs font-medium text-[var(--md-sys-color-on-primary)] md-elevation-1 whitespace-nowrap shrink-0"
                        >
                          <M3Icon name="bolt" size={16} />
                          <span>全部转换</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Queue Items */}
                  {filteredDocuments.length === 0 ? (
                    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                      <M3Icon
                        name="library_books"
                        size={36}
                        className="text-[var(--md-sys-color-outline)]"
                      />
                      <p className="md-title-medium mt-3 text-[var(--md-sys-color-on-surface)]">
                        {documents.length === 0 ? '暂无待转换文件' : '无匹配文件'}
                      </p>
                      <p className="md-body-small mt-1 text-[var(--md-sys-color-on-surface-variant)]">
                        {documents.length === 0
                          ? '导入本地小说文件或粘贴文本以开始转换'
                          : '请调整筛选关键词'}
                      </p>
                      {documents.length === 0 && (
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="md-state-layer mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-[var(--md-sys-color-primary)] px-5 text-xs font-medium text-[var(--md-sys-color-on-primary)] whitespace-nowrap shrink-0"
                        >
                          <M3Icon name="upload_file" size={16} />
                          <span>选择文件</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--md-sys-color-outline-variant)] p-3 space-y-3">
                      {filteredDocuments.map((doc) => {
                        const isMatchingCover = matchingCoverDocId === doc.id;
                        return (
                          <div
                            key={doc.id}
                            className="rounded-[20px] bg-[var(--md-sys-color-surface-container-lowest)] p-5 transition-colors"
                          >
                            <div className="flex flex-col gap-5 sm:flex-row">
                              {/* Kindle 5:8 Cover Thumbnail Slot */}
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedDocId(doc.id);
                                  setActiveView('covers');
                                }}
                                title="点击管理或更换 Kindle 封面"
                                className="group relative h-32 w-20 shrink-0 overflow-hidden rounded-[12px] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] flex flex-col items-center justify-center text-center"
                              >
                                {doc.cover ? (
                                  <>
                                    <img
                                      src={doc.cover.dataUrl}
                                      alt={`${doc.title} 封面`}
                                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                                    />
                                    <div className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100 text-[11px] font-medium text-white">
                                      换封面
                                    </div>
                                  </>
                                ) : (
                                  <div className="p-2 text-[var(--md-sys-color-on-surface-variant)]">
                                    <M3Icon name="add_photo_alternate" size={22} />
                                    <span className="mt-1 block text-[10px]">配封面</span>
                                  </div>
                                )}
                              </button>

                              {/* Book Metadata + Action Bar */}
                              <div className="min-w-0 flex-1 flex flex-col justify-between gap-3">
                                <div>
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <h4 className="md-title-medium truncate text-[var(--md-sys-color-on-surface)]">
                                          《{doc.title}》
                                        </h4>
                                        <span className="text-xs text-[var(--md-sys-color-outline)]">
                                          ·
                                        </span>
                                        <span className="md-body-small text-[var(--md-sys-color-on-surface-variant)]">
                                          作者：{doc.author}
                                        </span>
                                      </div>

                                        {/* Clean Unboxed Metadata (Zero-Pill Discipline) */}
                                        <div className="mt-1 flex flex-wrap items-center gap-2 md-body-small text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
                                          <span>{formatBytes(doc.fileSize)}</span>
                                          <span aria-hidden="true">·</span>
                                          <span>{doc.detectedEncoding}</span>
                                          <span aria-hidden="true">·</span>
                                          <span>{doc.chapters.length} 章</span>
                                          <span aria-hidden="true">·</span>
                                          <span>{doc.totalWords.toLocaleString()} 字</span>
                                          <span aria-hidden="true">·</span>
                                          <span className="text-[var(--md-sys-color-primary)] font-medium">
                                            {doc.cover ? '已配封面' : '无封面'}
                                          </span>
                                        </div>
                                      </div>

                                      <button
                                        type="button"
                                        onClick={() =>
                                          setDocuments((prev) =>
                                            prev.filter((d) => d.id !== doc.id)
                                          )
                                        }
                                        aria-label="移除"
                                        className="md-state-layer flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-error)]"
                                      >
                                        <M3Icon name="delete_outline" size={20} />
                                      </button>
                                    </div>
                                  </div>

                                  {/* Conversion Route & M3 Buttons */}
                                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                    {/* Format Conversion Selector */}
                                    <div className="flex items-center gap-2 rounded-full bg-[var(--md-sys-color-surface-container)] px-4 h-9 text-xs">
                                      <span className="font-mono-tabular font-semibold text-[var(--md-sys-color-on-surface-variant)] uppercase">
                                        .{doc.sourceFormat}
                                      </span>
                                      <M3Icon
                                        name="arrow_forward"
                                        size={16}
                                        className="text-[var(--md-sys-color-outline)]"
                                      />
                                      <select
                                        aria-label="选择目标转换格式"
                                        value={doc.targetFormat}
                                        onChange={(e) => {
                                          const nextFmt = e.target.value;
                                          setDocuments((prev) =>
                                            prev.map((d) =>
                                              d.id === doc.id
                                                ? { ...d, targetFormat: nextFmt, status: 'ready' }
                                                : d
                                            )
                                          );
                                        }}
                                        className="bg-transparent font-mono-tabular font-bold text-[var(--md-sys-color-primary)] focus:outline-none uppercase cursor-pointer"
                                      >
                                        {activeFormats.map((fmt) => (
                                          <option
                                            key={fmt.id}
                                            value={fmt.id}
                                            className="bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-on-surface)]"
                                          >
                                            {fmt.ext.toUpperCase()} ({fmt.name.split(' ')[0]})
                                          </option>
                                        ))}
                                      </select>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2">
                                      {/* Match Cover Button (Respects Auto vs Picker Switch) */}
                                      <button
                                        type="button"
                                        disabled={isMatchingCover}
                                        onClick={() => autoMatchCoverForDoc(doc, false)}
                                        className="md-state-layer inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-secondary-container)] px-3.5 text-xs font-medium text-[var(--md-sys-color-on-secondary-container)] disabled:opacity-50 whitespace-nowrap shrink-0"
                                      >
                                        <M3Icon name="photo_library" size={16} />
                                        <span>
                                          {isMatchingCover
                                            ? '匹配中...'
                                            : coverSettings.autoApplyBest
                                            ? '匹配封面'
                                            : '选封面'}
                                        </span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedDocId(doc.id);
                                          setActiveView('inspector');
                                        }}
                                        className="md-state-layer inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--md-sys-color-outline)] px-3.5 text-xs font-medium text-[var(--md-sys-color-on-surface)] whitespace-nowrap shrink-0"
                                      >
                                        <M3Icon name="menu_book" size={16} />
                                        <span>分章</span>
                                      </button>

                                      {doc.status === 'completed' && doc.convertedBlob ? (
                                        <button
                                          type="button"
                                          onClick={() => handleDownloadConverted(doc)}
                                          className="md-state-layer inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-tertiary-container)] px-4 text-xs font-semibold text-[var(--md-sys-color-on-tertiary-container)] whitespace-nowrap shrink-0"
                                        >
                                          <M3Icon name="download_done" size={16} />
                                          <span>
                                            下载 .{doc.targetFormat.toUpperCase()} (
                                            {formatBytes(doc.convertedSize || 0)})
                                          </span>
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          disabled={doc.status === 'converting'}
                                          onClick={() => handleConvertSingle(doc, undefined, true)}
                                          className="md-state-layer inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-primary)] px-4 text-xs font-medium text-[var(--md-sys-color-on-primary)] md-elevation-1 disabled:opacity-50 whitespace-nowrap shrink-0"
                                        >
                                          <M3Icon name="download" size={16} />
                                          <span>
                                            {doc.status === 'converting'
                                              ? '转换中...'
                                              : `导出 .${doc.targetFormat.toUpperCase()}`}
                                          </span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* =================================================================
              VIEW 2: ONLINE LIBRARY (Z-Library Self-Hosted Hybrid Client)
              ================================================================= */}
          {activeView === 'library' && (
            <ZLibraryPanel
              onImportBookBuffer={importBookBuffer}
              onNavigateToWorkbench={() => setActiveView('workbench')}
              onNotify={showSnackbar}
            />
          )}

          {/* =================================================================
              VIEW 3: COVER STUDIO (Online Search + Auto/Picker Switch + Kindle)
              ================================================================= */}
          {activeView === 'covers' && (
            <CoverStudioPanel
              doc={selectedDoc}
              coverSettings={coverSettings}
              onUpdateCoverSettings={setCoverSettings}
              onApplyCover={handleApplyCover}
              onExportKindleFormat={(doc, fmtId) => handleConvertSingle(doc, fmtId, true)}
              onNotify={(msg) => showSnackbar(msg)}
            />
          )}

          {/* =================================================================
              VIEW 3: CHAPTER & TYPOGRAPHY INSPECTOR
              ================================================================= */}
          {activeView === 'inspector' && (
            <ChapterReaderPanel
              doc={selectedDoc}
              options={typographyOptions}
              onUpdateDoc={(updated) =>
                setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)))
              }
              onUpdateOptions={setTypographyOptions}
              onResplitDoc={handleResplitDoc}
            />
          )}

          {/* =================================================================
              VIEW 4: FORMAT LIBRARY & CUSTOM FORMAT BUILDER
              ================================================================= */}
          {activeView === 'formats' && (
            <FormatManagerPanel
              activeFormats={activeFormats}
              onTogglePresetFormat={handleTogglePresetFormat}
              onAddCustomFormat={handleAddCustomFormat}
              onRemoveCustomFormat={handleRemoveCustomFormat}
              onNotify={(msg) => showSnackbar(msg)}
            />
          )}
        </main>
      </div>

      {/* Mobile M3 Navigation Bar (64px height cap strictly under 15% mobile viewport, 5 destinations) */}
      <nav
        aria-label="移动底部导航"
        className="fixed bottom-0 inset-x-0 z-30 flex h-16 items-center justify-around border-t border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] md:hidden"
      >
        {navDestinations.map((dest) => {
          const isActive = activeView === dest.id;
          return (
            <button
              key={dest.id}
              type="button"
              onClick={() => setActiveView(dest.id)}
              className="flex flex-col items-center justify-center gap-0.5 px-2 py-1"
            >
              <span
                className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                  isActive
                    ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                    : 'text-[var(--md-sys-color-on-surface-variant)]'
                }`}
              >
                <M3Icon name={dest.icon} filled={isActive} size={20} />
              </span>
              <span className="text-[11px] font-medium whitespace-nowrap">{dest.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Material Design 3 Extra-Large Dialog (28px corner radius) for Paste Manuscript */}
      {isPasteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl overflow-hidden rounded-[28px] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] md-elevation-3">
            <div className="flex items-center justify-between border-b border-[var(--md-sys-color-outline-variant)] px-6 py-4">
              <h2 className="md-title-large text-[var(--md-sys-color-on-surface)]">
                粘贴新建文本
              </h2>
              <button
                type="button"
                onClick={() => setIsPasteModalOpen(false)}
                aria-label="关闭"
                className="md-state-layer flex h-10 w-10 items-center justify-center rounded-full text-[var(--md-sys-color-on-surface-variant)]"
              >
                <M3Icon name="close" size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateFromPaste} className="p-6 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="md-label-medium block text-[var(--md-sys-color-on-surface-variant)]">
                    书名
                  </label>
                  <input
                    type="text"
                    required
                    value={pasteTitle}
                    onChange={(e) => setPasteTitle(e.target.value)}
                    placeholder="输入书名"
                    className="mt-1.5 w-full rounded-[12px] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 py-2.5 text-sm text-[var(--md-sys-color-on-surface)] focus:border-[var(--md-sys-color-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="md-label-medium block text-[var(--md-sys-color-on-surface-variant)]">
                    作者
                  </label>
                  <input
                    type="text"
                    value={pasteAuthor}
                    onChange={(e) => setPasteAuthor(e.target.value)}
                    placeholder="选填"
                    className="mt-1.5 w-full rounded-[12px] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 py-2.5 text-sm text-[var(--md-sys-color-on-surface)] focus:border-[var(--md-sys-color-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="md-label-medium block text-[var(--md-sys-color-on-surface-variant)]">
                    源格式
                  </label>
                  <select
                    value={pasteSourceExt}
                    onChange={(e) => setPasteSourceExt(e.target.value)}
                    className="mt-1.5 w-full rounded-[12px] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 py-2.5 text-sm text-[var(--md-sys-color-on-surface)]"
                  >
                    {activeFormats.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.ext.toUpperCase()} - {f.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="md-label-medium block text-[var(--md-sys-color-on-surface-variant)]">
                  正文内容
                </label>
                <textarea
                  rows={9}
                  required
                  value={pasteContent}
                  onChange={(e) => setPasteContent(e.target.value)}
                  placeholder="在此粘贴正文内容..."
                  className="mt-1.5 w-full rounded-[16px] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] p-4 font-serif-novel text-sm leading-relaxed text-[var(--md-sys-color-on-surface)] focus:border-[var(--md-sys-color-primary)] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setIsPasteModalOpen(false)}
                  className="md-state-layer inline-flex h-10 items-center rounded-full px-5 text-sm font-medium text-[var(--md-sys-color-primary)] whitespace-nowrap shrink-0"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="md-state-layer inline-flex h-10 items-center rounded-full bg-[var(--md-sys-color-primary)] px-6 text-sm font-medium text-[var(--md-sys-color-on-primary)] md-elevation-1 whitespace-nowrap shrink-0"
                >
                  加入队列
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Material Design 3 Floating Snackbar */}
      <M3Snackbar
        message={snackbar?.message || null}
        actionLabel={snackbar?.actionLabel}
        onAction={snackbar?.onAction}
        onDismiss={() => setSnackbar(null)}
      />
    </div>
  );
}
