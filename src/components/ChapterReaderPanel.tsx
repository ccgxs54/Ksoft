import React, { useState } from 'react';
import { NovelChapter, NovelDocument, TypographyOptions } from '../types/ebook';
import { countWords } from '../utils/ebookEngine';
import { M3Icon, M3SegmentedButton, M3Switch } from './M3Primitives';

interface ChapterReaderPanelProps {
  doc: NovelDocument | null;
  options: TypographyOptions;
  onUpdateDoc: (updated: NovelDocument) => void;
  onUpdateOptions: (updated: TypographyOptions) => void;
  onResplitDoc: (doc: NovelDocument, newOptions: TypographyOptions) => void;
}

export const ChapterReaderPanel: React.FC<ChapterReaderPanelProps> = ({
  doc,
  options,
  onUpdateDoc,
  onUpdateOptions,
  onResplitDoc,
}) => {
  const [selectedChapIndex, setSelectedChapIndex] = useState<number>(0);
  const [isEditingChapter, setIsEditingChapter] = useState<boolean>(false);
  const [readerTheme, setReaderTheme] = useState<'paper' | 'sepia' | 'night'>('paper');

  if (!doc) {
    return (
      <div className="rounded-[24px] bg-[var(--md-sys-color-surface-container-low)] p-12 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]">
          <M3Icon name="auto_stories" size={24} />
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

  const safeIndex = Math.min(selectedChapIndex, Math.max(0, doc.chapters.length - 1));
  const currentChapter: NovelChapter | undefined = doc.chapters[safeIndex];

  const handleMetaChange = (
    field: 'title' | 'author' | 'publisher' | 'description',
    value: string
  ) => {
    onUpdateDoc({
      ...doc,
      [field]: value,
      status: 'ready',
    });
  };

  const handleChapterChange = (field: 'title' | 'content', value: string) => {
    if (!currentChapter) return;
    const updatedChapters = doc.chapters.map((c, idx) => {
      if (idx !== safeIndex) return c;
      const nextContent = field === 'content' ? value : c.content;
      return {
        ...c,
        [field]: value,
        wordCount: countWords(nextContent),
      };
    });
    const totalWords = updatedChapters.reduce((acc, c) => acc + c.wordCount, 0);
    onUpdateDoc({
      ...doc,
      chapters: updatedChapters,
      totalWords,
      status: 'ready',
    });
  };

  const handleAddChapter = () => {
    const newIndex = doc.chapters.length + 1;
    const newChap: NovelChapter = {
      id: `chap-${Date.now()}`,
      index: newIndex,
      title: `第${newIndex}章 新建章节`,
      content: '　　在此输入新增章节正文内容……',
      wordCount: 14,
    };
    const updatedChapters = [...doc.chapters, newChap];
    onUpdateDoc({
      ...doc,
      chapters: updatedChapters,
      totalWords: updatedChapters.reduce((s, c) => s + c.wordCount, 0),
      status: 'ready',
    });
    setSelectedChapIndex(updatedChapters.length - 1);
    setIsEditingChapter(true);
  };

  const handleDeleteChapter = (idxToRemove: number) => {
    if (doc.chapters.length <= 1) return;
    const updatedChapters = doc.chapters
      .filter((_, idx) => idx !== idxToRemove)
      .map((c, i) => ({ ...c, index: i + 1 }));
    onUpdateDoc({
      ...doc,
      chapters: updatedChapters,
      totalWords: updatedChapters.reduce((s, c) => s + c.wordCount, 0),
      status: 'ready',
    });
    if (safeIndex >= updatedChapters.length) {
      setSelectedChapIndex(Math.max(0, updatedChapters.length - 1));
    }
  };

  const regexPresets = [
    {
      label: '标准中文章节 (第X章/回/节/卷)',
      value:
        '^\\s*(第[零一二三四五六七八九十百千万0-9]+[章回节卷集部篇]|楔子|序章|引子|尾声|番外)',
    },
    {
      label: '中英混合与数字序号 (Chapter / 01.)',
      value:
        '^\\s*(第[零一二三四五六七八九十百千万0-9]+[章回节卷]|Chapter\\s+\\d+|[0-9]{1,4}[\\.、\\s])',
    },
    {
      label: '仅按【第X卷/第X章】严格分章',
      value: '^\\s*第[零一二三四五六七八九十百千万0-9]+[章卷]',
    },
  ];

  const themeClasses = {
    paper: 'bg-[#FAF8F5] text-[#1C1B1F] border-[var(--md-sys-color-outline-variant)]',
    sepia: 'bg-[#F4ECD8] text-[#3B2F2F] border-[#DECFA8]',
    night: 'bg-[#141218] text-[#E6E0E9] border-[#49454F]',
  }[readerTheme];

  return (
    <div className="space-y-6">
      {/* Top Row: M3 Surface Container Cards for Metadata & Smart Regex Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-[24px] bg-[var(--md-sys-color-surface-container-low)] p-5 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-[var(--md-sys-color-outline-variant)] pb-3">
            <h3 className="md-title-medium text-[var(--md-sys-color-on-surface)]">
              元数据
            </h3>
            <span className="md-body-small text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
              编码：{doc.detectedEncoding}
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="md-label-medium block text-[var(--md-sys-color-on-surface-variant)]">
                书名
              </label>
              <input
                type="text"
                value={doc.title}
                onChange={(e) => handleMetaChange('title', e.target.value)}
                className="mt-1.5 w-full rounded-[12px] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] px-3 py-2 text-sm text-[var(--md-sys-color-on-surface)] focus:border-[var(--md-sys-color-primary)] focus:outline-none"
              />
            </div>
            <div>
              <label className="md-label-medium block text-[var(--md-sys-color-on-surface-variant)]">
                作者
              </label>
              <input
                type="text"
                value={doc.author}
                onChange={(e) => handleMetaChange('author', e.target.value)}
                className="mt-1.5 w-full rounded-[12px] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] px-3 py-2 text-sm text-[var(--md-sys-color-on-surface)] focus:border-[var(--md-sys-color-primary)] focus:outline-none"
              />
            </div>
            <div>
              <label className="md-label-medium block text-[var(--md-sys-color-on-surface-variant)]">
                出版方
              </label>
              <input
                type="text"
                value={doc.publisher}
                onChange={(e) => handleMetaChange('publisher', e.target.value)}
                className="mt-1.5 w-full rounded-[12px] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] px-3 py-2 text-sm text-[var(--md-sys-color-on-surface)] focus:border-[var(--md-sys-color-primary)] focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-3">
            <label className="md-label-medium block text-[var(--md-sys-color-on-surface-variant)]">
              简介
            </label>
            <textarea
              rows={2}
              value={doc.description}
              onChange={(e) => handleMetaChange('description', e.target.value)}
              placeholder="选填"
              className="mt-1.5 w-full rounded-[12px] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] px-3 py-2 text-xs text-[var(--md-sys-color-on-surface)] focus:border-[var(--md-sys-color-primary)] focus:outline-none"
            />
          </div>
        </div>

        <div className="rounded-[24px] bg-[var(--md-sys-color-surface-container-low)] p-5 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-[var(--md-sys-color-outline-variant)] pb-3">
            <h3 className="md-title-medium text-[var(--md-sys-color-on-surface)]">
              分章规则
            </h3>
            <button
              type="button"
              onClick={() => onResplitDoc(doc, options)}
              className="md-state-layer inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-secondary-container)] px-4 text-xs font-semibold text-[var(--md-sys-color-on-secondary-container)] whitespace-nowrap shrink-0"
            >
              <M3Icon name="refresh" size={16} />
              <span>重新分章</span>
            </button>
          </div>

          <div className="mt-4 space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="md-label-medium block text-[var(--md-sys-color-on-surface-variant)]">
                  预设规则
                </label>
                <select
                  value={
                    regexPresets.some((p) => p.value === options.chapterRegex)
                      ? options.chapterRegex
                      : 'custom'
                  }
                  onChange={(e) => {
                    if (e.target.value !== 'custom') {
                      const next = { ...options, chapterRegex: e.target.value };
                      onUpdateOptions(next);
                      onResplitDoc(doc, next);
                    }
                  }}
                  className="mt-1.5 w-full rounded-[12px] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] px-3 py-2 text-xs text-[var(--md-sys-color-on-surface)] focus:border-[var(--md-sys-color-primary)] focus:outline-none"
                >
                  {regexPresets.map((p) => (
                    <option key={p.label} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                  <option value="custom">自定义正则</option>
                </select>
              </div>
              <div>
                <label className="md-label-medium block text-[var(--md-sys-color-on-surface-variant)]">
                  正则表达式
                </label>
                <input
                  type="text"
                  value={options.chapterRegex}
                  onChange={(e) => onUpdateOptions({ ...options, chapterRegex: e.target.value })}
                  className="mt-1.5 w-full rounded-[12px] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] px-3 py-2 font-mono-tabular text-xs text-[var(--md-sys-color-on-surface)] focus:border-[var(--md-sys-color-primary)] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-3 rounded-[14px] bg-[var(--md-sys-color-surface-container-lowest)] px-4 py-2.5">
                <span className="text-xs font-medium text-[var(--md-sys-color-on-surface)]">
                  段首缩进
                </span>
                <M3Switch
                  checked={options.indentTwoSpaces}
                  onChange={(checked) => {
                    const next = { ...options, indentTwoSpaces: checked };
                    onUpdateOptions(next);
                    onResplitDoc(doc, next);
                  }}
                  ariaLabel="段首缩进"
                />
              </div>

              <div className="flex items-center justify-between gap-3 rounded-[14px] bg-[var(--md-sys-color-surface-container-lowest)] px-4 py-2.5">
                <span className="text-xs font-medium text-[var(--md-sys-color-on-surface)]">
                  生成目录页
                </span>
                <M3Switch
                  checked={options.includeTocPage}
                  onChange={(checked) =>
                    onUpdateOptions({ ...options, includeTocPage: checked })
                  }
                  ariaLabel="生成目录页"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Split: M3 Navigation Drawer TOC + E-Ink Reader Surface */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="flex h-[560px] flex-col overflow-hidden rounded-[24px] bg-[var(--md-sys-color-surface-container-low)] lg:col-span-4">
          <div className="flex items-center justify-between border-b border-[var(--md-sys-color-outline-variant)] px-5 py-3.5">
            <div>
              <h4 className="md-title-small text-[var(--md-sys-color-on-surface)]">
                目录
              </h4>
              <p className="md-body-small text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
                {doc.chapters.length} 章 · {doc.totalWords.toLocaleString()} 字
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddChapter}
              className="md-state-layer inline-flex h-9 items-center gap-1 rounded-full bg-[var(--md-sys-color-primary-container)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-primary-container)] whitespace-nowrap shrink-0"
            >
              <M3Icon name="add" size={16} />
              <span>新增</span>
            </button>
          </div>

          <div className="flex-1 space-y-1 overflow-y-auto p-3">
            {doc.chapters.map((chap, idx) => {
              const isSelected = idx === safeIndex;
              return (
                <div
                  key={chap.id}
                  onClick={() => setSelectedChapIndex(idx)}
                  className={`md-state-layer group flex cursor-pointer items-center justify-between gap-2 rounded-full px-4 py-2.5 transition-colors ${
                    isSelected
                      ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] font-semibold'
                      : 'text-[var(--md-sys-color-on-surface)]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono-tabular text-xs opacity-70">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="truncate text-xs">{chap.title}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono-tabular text-[11px] opacity-65">
                      {chap.wordCount}字
                    </span>
                    {doc.chapters.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteChapter(idx);
                        }}
                        className="rounded-full p-1 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-red-500/15 hover:text-red-600"
                        title="删除该章"
                      >
                        <M3Icon name="delete" size={15} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right E-Ink Reader Surface */}
        <div
          className={`flex h-[560px] flex-col overflow-hidden rounded-[24px] border transition-colors lg:col-span-8 ${themeClasses}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-current/10 px-6 py-3.5">
            <div className="flex items-center gap-2 text-xs opacity-75 tabular-nums">
              <span>《{doc.title}》</span>
              <span>·</span>
              <span>
                第 {safeIndex + 1} / {doc.chapters.length} 章
              </span>
              <span>·</span>
              <span>本章 {currentChapter?.wordCount.toLocaleString() || 0} 字</span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <M3SegmentedButton
                ariaLabel="切换阅读器背景纸张主题"
                value={readerTheme}
                onChange={setReaderTheme}
                options={[
                  { id: 'paper', label: '浅色' },
                  { id: 'sepia', label: '护眼' },
                  { id: 'night', label: '深色' },
                ]}
              />

              <button
                type="button"
                onClick={() => setIsEditingChapter(!isEditingChapter)}
                className="md-state-layer inline-flex h-10 items-center gap-1.5 rounded-full border border-current/25 px-4 text-xs font-medium whitespace-nowrap shrink-0"
              >
                <M3Icon name={isEditingChapter ? 'check' : 'edit'} size={16} />
                <span>{isEditingChapter ? '完成' : '编辑'}</span>
              </button>
            </div>
          </div>

          {currentChapter && (
            <div className="flex-1 overflow-y-auto px-8 py-6">
              {isEditingChapter ? (
                <div className="flex h-full flex-col gap-3">
                  <div>
                    <label className="block text-xs opacity-70">章节标题</label>
                    <input
                      type="text"
                      value={currentChapter.title}
                      onChange={(e) => handleChapterChange('title', e.target.value)}
                      className="mt-1 w-full rounded-[12px] border border-current/20 bg-transparent px-3.5 py-2 font-serif-novel text-lg font-bold focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-1 flex-col">
                    <label className="block text-xs opacity-70">章节正文</label>
                    <textarea
                      value={currentChapter.content}
                      onChange={(e) => handleChapterChange('content', e.target.value)}
                      className="mt-1 w-full flex-1 resize-none rounded-[12px] border border-current/20 bg-transparent p-3.5 font-serif-novel text-base leading-relaxed focus:outline-none"
                    />
                  </div>
                </div>
              ) : (
                <article className="mx-auto max-w-[68ch] font-serif-novel">
                  <h2 className="border-b border-current/10 pb-3 text-xl font-bold tracking-tight">
                    {currentChapter.title}
                  </h2>
                  <div className="mt-5 space-y-3 text-base leading-8">
                    {currentChapter.content.split(/\r?\n/).map((para, pIdx) =>
                      para.trim() ? (
                        <p key={pIdx} className="text-justify">
                          {para}
                        </p>
                      ) : (
                        <div key={pIdx} className="h-2" />
                      )
                    )}
                  </div>
                </article>
              )}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-current/10 px-6 py-3">
            <button
              type="button"
              disabled={safeIndex <= 0}
              onClick={() => setSelectedChapIndex((i) => Math.max(0, i - 1))}
              className="md-state-layer inline-flex h-9 items-center gap-1 rounded-full px-4 text-xs font-medium disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <M3Icon name="chevron_left" size={18} />
              <span>上一章</span>
            </button>
            <span className="text-xs opacity-65 tabular-nums">
              目标导出格式：.{doc.targetFormat.toUpperCase()}
            </span>
            <button
              type="button"
              disabled={safeIndex >= doc.chapters.length - 1}
              onClick={() =>
                setSelectedChapIndex((i) => Math.min(doc.chapters.length - 1, i + 1))
              }
              className="md-state-layer inline-flex h-9 items-center gap-1 rounded-full px-4 text-xs font-medium disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <span>下一章</span>
              <M3Icon name="chevron_right" size={18} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
