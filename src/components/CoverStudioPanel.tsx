import React, { useState, useRef, useEffect } from 'react';
import {
  CoverAsset,
  CoverCandidate,
  CoverSettings,
  NovelDocument,
} from '../types/ebook';
import {
  normalizeImageToKindleCover,
  resolveCandidateToKindleCover,
  searchCoverCandidates,
} from '../utils/coverEngine';
import { formatBytes } from '../utils/ebookEngine';
import { M3Icon, M3Switch } from './M3Primitives';

interface CoverStudioPanelProps {
  doc: NovelDocument | null;
  coverSettings: CoverSettings;
  onUpdateCoverSettings: (next: CoverSettings) => void;
  onApplyCover: (docId: string, cover: CoverAsset | undefined, toastMsg: string) => void;
  onExportKindleFormat: (doc: NovelDocument, formatId: 'epub' | 'azw3' | 'mobi') => void;
  onNotify: (msg: string) => void;
}

export const CoverStudioPanel: React.FC<CoverStudioPanelProps> = ({
  doc,
  coverSettings,
  onUpdateCoverSettings,
  onApplyCover,
  onExportKindleFormat,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>(doc?.title || '');
  const [searchAuthor, setSearchAuthor] = useState<string>(
    doc?.author && doc.author !== '佚名' ? doc.author : ''
  );
  const [candidates, setCandidates] = useState<CoverCandidate[]>([]);
  const [onlineCount, setOnlineCount] = useState<number>(0);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [searchNote, setSearchNote] = useState<string>('');

  const localCoverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (doc) {
      setSearchQuery(doc.title);
      setSearchAuthor(doc.author && doc.author !== '佚名' ? doc.author : '');
    }
  }, [doc?.id, doc?.title, doc?.author]);

  // Populate initial studio candidates when switching to a book with empty candidate list
  useEffect(() => {
    if (!doc) return;
    let cancelled = false;
    const loadInitial = async () => {
      const res = await searchCoverCandidates(doc.title, doc.author);
      if (cancelled) return;
      setCandidates(res.candidates);
      setOnlineCount(res.onlineCount);
    };
    loadInitial();
    return () => {
      cancelled = true;
    };
  }, [doc?.id]);

  const handleSearch = async (overrideTitle?: string, overrideAuthor?: string) => {
    if (!doc) return;
    const qTitle = (overrideTitle ?? searchQuery).trim();
    const qAuthor = (overrideAuthor ?? searchAuthor).trim();
    if (!qTitle) {
      onNotify('请输入需要搜索封面的小说名称');
      return;
    }

    setIsSearching(true);
    setSearchNote('');
    try {
      const res = await searchCoverCandidates(qTitle, qAuthor);
      setCandidates(res.candidates);
      setOnlineCount(res.onlineCount);
      if (res.error) setSearchNote(res.error);

      if (coverSettings.autoApplyBest && res.candidates.length > 0) {
        // Auto-apply #1 optimal cover (fallback to next candidate if remote image fails to load)
        let applied = false;
        for (const cand of res.candidates) {
          try {
            setApplyingId(cand.id);
            const coverAsset = await resolveCandidateToKindleCover(cand, doc.title, doc.author);
            setSelectedCandidateId(cand.id);
            onApplyCover(
              doc.id,
              coverAsset,
              `已应用封面（${cand.source}）`
            );
            applied = true;
            break;
          } catch {
            continue;
          }
        }
        if (!applied) {
          onNotify('在线图片加载失败，可选择本地排版封面');
        }
      } else {
        onNotify(
          res.onlineCount > 0
            ? `找到 ${res.onlineCount} 个在线封面`
            : '未找到在线封面，可选择本地排版封面'
        );
      }
    } finally {
      setIsSearching(false);
      setApplyingId(null);
    }
  };

  const handleSelectCandidate = async (cand: CoverCandidate) => {
    if (!doc) return;
    setApplyingId(cand.id);
    try {
      const asset = await resolveCandidateToKindleCover(cand, doc.title, doc.author);
      setSelectedCandidateId(cand.id);
      onApplyCover(doc.id, asset, `已应用封面（${cand.source}）`);
    } catch {
      onNotify('该封面图片无法加载，请选择其他封面');
    } finally {
      setApplyingId(null);
    }
  };

  const handleUploadLocalCover = async (files: FileList | null) => {
    if (!doc || !files || files.length === 0) return;
    const file = files[0];
    if (!file.type.startsWith('image/')) {
      onNotify('请选择 JPG、PNG 或 WebP 格式图片');
      return;
    }
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('读取本地图片失败'));
        reader.readAsDataURL(file);
      });
      const asset = await normalizeImageToKindleCover(
        dataUrl,
        `本地图片 · ${file.name}`,
        'upload'
      );
      setSelectedCandidateId(null);
      onApplyCover(doc.id, asset, '已应用本地封面');
    } catch {
      onNotify('图片处理失败，请重试');
    }
  };

  if (!doc) {
    return (
      <div className="rounded-[24px] bg-[var(--md-sys-color-surface-container-low)] p-12 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]">
          <M3Icon name="photo_library" size={24} />
        </div>
        <h3 className="md-title-medium mt-3 text-[var(--md-sys-color-on-surface)]">
          未选择文件
        </h3>
        <p className="md-body-small mt-1 text-[var(--md-sys-color-on-surface-variant)]">
          请先在转换页导入小说文件。
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <input
        ref={localCoverInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          handleUploadLocalCover(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Section 1: Material Design 3 Settings List Card (The Core User-Requested Switch!) */}
      <section className="rounded-[24px] bg-[var(--md-sys-color-surface-container-low)] p-4">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {/* Primary Switch: Auto Apply Best vs Multi-Select */}
          <div className="flex items-center justify-between gap-4 rounded-[16px] bg-[var(--md-sys-color-surface-container-lowest)] px-4 py-3.5">
            <div className="min-w-0">
              <div className="md-title-small text-[var(--md-sys-color-on-surface)]">
                自动应用最优封面
              </div>
              <p className="md-body-small mt-0.5 text-[var(--md-sys-color-on-surface-variant)]">
                {coverSettings.autoApplyBest ? '自动选用首个结果' : '显示多个候选供选择'}
              </p>
            </div>
            <M3Switch
              checked={coverSettings.autoApplyBest}
              onChange={(checked) =>
                onUpdateCoverSettings({ ...coverSettings, autoApplyBest: checked })
              }
              ariaLabel="切换自动应用最优封面或多选模式"
            />
          </div>

          {/* Secondary Switch: Auto Search on Import */}
          <div className="flex items-center justify-between gap-4 rounded-[16px] bg-[var(--md-sys-color-surface-container-lowest)] px-4 py-3.5">
            <div className="min-w-0">
              <div className="md-title-small text-[var(--md-sys-color-on-surface)]">
                导入时自动搜封面
              </div>
            </div>
            <M3Switch
              checked={coverSettings.autoSearchOnImport}
              onChange={(checked) =>
                onUpdateCoverSettings({ ...coverSettings, autoSearchOnImport: checked })
              }
              ariaLabel="导入小说时自动联网搜索封面"
            />
          </div>

          {/* Third Switch: Kindle E-Ink Grayscale Preview */}
          <div className="flex items-center justify-between gap-4 rounded-[16px] bg-[var(--md-sys-color-surface-container-lowest)] px-4 py-3.5">
            <div className="min-w-0">
              <div className="md-title-small text-[var(--md-sys-color-on-surface)]">
                墨水屏灰度预览
              </div>
            </div>
            <M3Switch
              checked={coverSettings.kindleGrayscalePreview}
              onChange={(checked) =>
                onUpdateCoverSettings({ ...coverSettings, kindleGrayscalePreview: checked })
              }
              ariaLabel="切换 Kindle 墨水屏灰度预览"
            />
          </div>
        </div>
      </section>

      {/* Section 2: M3 Online Cover Search Bar */}
      <section className="rounded-[24px] bg-[var(--md-sys-color-surface-container-low)] p-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSearch();
          }}
          className="flex flex-col gap-3 lg:flex-row lg:items-center"
        >
          {/* M3 Full-Rounded Search Input */}
          <div className="flex flex-1 items-center gap-3 rounded-full bg-[var(--md-sys-color-surface-container-high)] px-5 h-11 focus-within:ring-2 focus-within:ring-[var(--md-sys-color-primary)]">
            <M3Icon name="search" size={20} className="text-[var(--md-sys-color-on-surface-variant)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="输入书名搜索封面"
              className="w-full bg-transparent text-sm text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="清空书名"
                className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:bg-black/5"
              >
                <M3Icon name="close" size={18} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 rounded-full bg-[var(--md-sys-color-surface-container-high)] px-4 h-11 lg:w-44">
            <M3Icon name="person" size={18} className="text-[var(--md-sys-color-on-surface-variant)]" />
            <input
              type="text"
              value={searchAuthor}
              onChange={(e) => setSearchAuthor(e.target.value)}
              placeholder="作者（选填）"
              className="w-full bg-transparent text-sm text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="submit"
              disabled={isSearching}
              className="md-state-layer inline-flex h-11 items-center gap-2 rounded-full bg-[var(--md-sys-color-primary)] px-5 text-sm font-medium text-[var(--md-sys-color-on-primary)] md-elevation-1 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <M3Icon name={isSearching ? 'progress_activity' : 'travel_explore'} size={18} />
              <span>{isSearching ? '搜索中...' : '搜索封面'}</span>
            </button>

            <button
              type="button"
              onClick={() => localCoverInputRef.current?.click()}
              className="md-state-layer inline-flex h-11 items-center gap-2 rounded-full bg-[var(--md-sys-color-secondary-container)] px-5 text-sm font-medium text-[var(--md-sys-color-on-secondary-container)] whitespace-nowrap shrink-0"
            >
              <M3Icon name="add_photo_alternate" size={18} />
              <span>本地图片</span>
            </button>
          </div>
        </form>
      </section>

      {/* Section 3: 2-Column Kindle Preview + Multi-Option Cover Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left 4 Columns: Active Kindle Cover Preview */}
        <div className="rounded-[24px] bg-[var(--md-sys-color-surface-container-low)] p-5 lg:col-span-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="md-title-medium text-[var(--md-sys-color-on-surface)]">
                封面预览
              </h3>
              <p className="md-body-small truncate text-[var(--md-sys-color-on-surface-variant)]">
                《{doc.title}》
              </p>
            </div>
            {doc.cover && (
              <button
                type="button"
                onClick={() => onApplyCover(doc.id, undefined, '已移除封面')}
                className="md-state-layer inline-flex h-9 items-center gap-1 rounded-full px-3 text-xs font-medium text-[var(--md-sys-color-error)] whitespace-nowrap shrink-0"
              >
                <M3Icon name="delete" size={16} />
                <span>移除</span>
              </button>
            )}
          </div>

          {/* Minimalist Kindle Frame */}
          <div className="mx-auto max-w-[240px] rounded-[20px] bg-[#1E1F22] p-3 md-elevation-2">
            <div className="aspect-[5/8] w-full overflow-hidden rounded-[8px] bg-[#EAE7DF] flex items-center justify-center relative">
              {doc.cover ? (
                <img
                  src={doc.cover.dataUrl}
                  alt={`${doc.title} 封面`}
                  className={`h-full w-full object-cover transition-all duration-300 ${
                    coverSettings.kindleGrayscalePreview
                      ? 'grayscale contrast-110 brightness-95'
                      : ''
                  }`}
                />
              ) : (
                <div className="p-6 text-center text-slate-600">
                  <M3Icon name="menu_book" size={32} className="mx-auto opacity-45" />
                  <p className="mt-2 text-xs font-medium">未设置封面</p>
                </div>
              )}
            </div>
            <div className="mt-2 text-center text-[10px] tracking-[0.2em] text-neutral-400">
              kindle
            </div>
          </div>

          {/* Compact cover dimensions & source readout */}
          {doc.cover && (
            <div className="md-body-small text-center text-[var(--md-sys-color-on-surface-variant)] tabular-nums space-y-0.5">
              <p>
                {doc.cover.width} × {doc.cover.height} JPG · {formatBytes(doc.cover.jpegBytes.byteLength)}
              </p>
              <p className="truncate">{doc.cover.sourceLabel}</p>
            </div>
          )}

          {/* Direct Kindle Export Actions */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onExportKindleFormat(doc, 'epub')}
              className="md-state-layer inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[var(--md-sys-color-primary)] px-4 text-xs font-medium text-[var(--md-sys-color-on-primary)] whitespace-nowrap shrink-0"
            >
              <M3Icon name="download" size={16} />
              <span>导出 EPUB</span>
            </button>
            <button
              type="button"
              onClick={() => onExportKindleFormat(doc, 'azw3')}
              className="md-state-layer inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[var(--md-sys-color-secondary-container)] px-4 text-xs font-medium text-[var(--md-sys-color-on-secondary-container)] whitespace-nowrap shrink-0"
            >
              <M3Icon name="download" size={16} />
              <span>导出 AZW3</span>
            </button>
          </div>
        </div>

        {/* Right 8 Columns: Multi-Option Cover Candidate Gallery */}
        <div className="rounded-[24px] bg-[var(--md-sys-color-surface-container-low)] p-5 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--md-sys-color-outline-variant)] pb-3.5">
            <div className="flex items-baseline gap-2.5">
              <h3 className="md-title-medium text-[var(--md-sys-color-on-surface)]">
                候选封面
              </h3>
              <span className="md-body-small text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
                在线 {onlineCount} · 本地排版 4
              </span>
            </div>
            {searchNote && (
              <span className="md-body-small text-[var(--md-sys-color-on-surface-variant)]">
                {searchNote}
              </span>
            )}
          </div>

          {isSearching ? (
            <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="animate-pulse rounded-[16px] bg-[var(--md-sys-color-surface-container-high)] p-3 space-y-3"
                >
                  <div className="aspect-[5/8] w-full rounded-[12px] bg-[var(--md-sys-color-surface-container-highest)]" />
                  <div className="h-3.5 w-3/4 rounded bg-[var(--md-sys-color-surface-container-highest)]" />
                  <div className="h-3 w-1/2 rounded bg-[var(--md-sys-color-surface-container-highest)]" />
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
              {candidates.map((cand) => {
                const isSelected = selectedCandidateId === cand.id;
                const isApplying = applyingId === cand.id;
                return (
                  <button
                    key={cand.id}
                    type="button"
                    disabled={Boolean(applyingId)}
                    onClick={() => handleSelectCandidate(cand)}
                    className={`md-state-layer group flex flex-col overflow-hidden rounded-[16px] border p-2.5 text-left transition-all ${
                      isSelected
                        ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/50 ring-2 ring-[var(--md-sys-color-primary)]'
                        : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] hover:border-[var(--md-sys-color-primary)]'
                    }`}
                  >
                    <div className="relative aspect-[5/8] w-full overflow-hidden rounded-[12px] bg-[var(--md-sys-color-surface-container)]">
                      <img
                        src={cand.previewUrl}
                        alt={cand.title}
                        loading="lazy"
                        className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${
                          coverSettings.kindleGrayscalePreview ? 'grayscale contrast-110' : ''
                        }`}
                      />
                      {isSelected && (
                        <div className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] md-elevation-2">
                          <M3Icon name="check" size={16} />
                        </div>
                      )}
                      {isApplying && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/45 text-xs font-medium text-white">
                          处理中...
                        </div>
                      )}
                    </div>

                    <div className="mt-2 px-0.5 space-y-0.5">
                      <div className="truncate text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
                        {cand.title}
                      </div>
                      <div className="truncate text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                        {cand.source}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
