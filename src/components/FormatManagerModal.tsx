import React, { useState } from 'react';
import { EbookFormatSpec, FormatContainerType } from '../types/ebook';
import { COMMON_ADDABLE_FORMATS } from '../utils/defaultFormats';
import { M3Icon } from './M3Primitives';

interface FormatManagerPanelProps {
  activeFormats: EbookFormatSpec[];
  onTogglePresetFormat: (spec: EbookFormatSpec) => void;
  onAddCustomFormat: (spec: EbookFormatSpec) => void;
  onRemoveCustomFormat: (id: string) => void;
  onNotify: (msg: string) => void;
}

export const FormatManagerPanel: React.FC<FormatManagerPanelProps> = ({
  activeFormats,
  onTogglePresetFormat,
  onAddCustomFormat,
  onRemoveCustomFormat,
  onNotify,
}) => {
  const [extInput, setExtInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [deviceInput, setDeviceInput] = useState('通用阅读器 / 桌面端');
  const [descInput, setDescInput] = useState('');
  const [containerType, setContainerType] = useState<FormatContainerType>('custom-template');
  const [headerTpl, setHeaderTpl] = useState(
    '《{{TITLE}}》\n作者：{{AUTHOR}}\n总字数：{{TOTAL_WORDS}}\n\n'
  );
  const [chapterTpl, setChapterTpl] = useState('## {{CHAPTER_TITLE}}\n\n{{CHAPTER_CONTENT}}\n\n');
  const [footerTpl, setFooterTpl] = useState('--- 全书完 ---');
  const [formError, setFormError] = useState('');

  const activeIds = new Set(activeFormats.map((f) => f.id));

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanId = extInput
      .trim()
      .toLowerCase()
      .replace(/^\.+/, '')
      .replace(/[^a-z0-9_-]/g, '');
    if (!cleanId) {
      setFormError('请输入有效的格式后缀名（例如：umd、lrf、docx、xml）');
      return;
    }
    if (!nameInput.trim()) {
      setFormError('请输入格式显示名称（例如：索尼 LRF 电子书）');
      return;
    }
    if (activeIds.has(cleanId)) {
      setFormError(`格式 .${cleanId} 已存在于当前启用列表中`);
      return;
    }

    const newSpec: EbookFormatSpec = {
      id: cleanId,
      ext: `.${cleanId}`,
      name: nameInput.trim(),
      category: 'custom',
      mimeType:
        containerType === 'epub-zip'
          ? 'application/epub+zip'
          : containerType === 'mobi-pdb' || containerType === 'azw3-kf8'
          ? 'application/octet-stream'
          : containerType === 'json-struct'
          ? 'application/json;charset=utf-8'
          : 'text/plain;charset=utf-8',
      description: descInput.trim() || `自定义 .${cleanId} 电子书转换配置规则。`,
      deviceSupport: deviceInput.trim() || '自定义阅读设备',
      containerType,
      supportsChapters: true,
      supportsMetadata: true,
      supportsStyling: containerType === 'epub-zip' || containerType === 'xml-html',
      customTemplate:
        containerType === 'custom-template'
          ? {
              headerTemplate: headerTpl,
              chapterTemplate: chapterTpl,
              footerTemplate: footerTpl,
            }
          : undefined,
    };

    onAddCustomFormat(newSpec);
    onNotify(`已添加格式 ${newSpec.ext.toUpperCase()}`);
    setExtInput('');
    setNameInput('');
    setDescInput('');
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
      {/* Left 7 Columns: Core & Preset Format Lists */}
      <div className="space-y-6 lg:col-span-7">
        {/* Core Required Formats Overview */}
        <section className="rounded-[24px] bg-[var(--md-sys-color-surface-container-low)] p-5">
          <h2 className="md-title-medium text-[var(--md-sys-color-on-surface)]">
            内置格式
          </h2>

          <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {activeFormats
              .filter((f) => f.category === 'core')
              .map((fmt) => (
                <div
                  key={fmt.id}
                  className="rounded-[16px] bg-[var(--md-sys-color-surface-container-lowest)] p-4"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-sm font-bold text-[var(--md-sys-color-primary)]">
                      {fmt.ext.toUpperCase()}
                    </span>
                    <span className="md-title-small text-[var(--md-sys-color-on-surface)]">
                      {fmt.name}
                    </span>
                  </div>
                  <p className="md-body-small mt-1 truncate text-[var(--md-sys-color-on-surface-variant)]">
                    {fmt.deviceSupport}
                  </p>
                </div>
              ))}
          </div>
        </section>

        {/* Addable Common Formats M3 List */}
        <section className="rounded-[24px] bg-[var(--md-sys-color-surface-container-low)] p-5">
          <h2 className="md-title-medium text-[var(--md-sys-color-on-surface)]">
            扩展格式
          </h2>

          <div className="mt-3.5 divide-y divide-[var(--md-sys-color-outline-variant)] overflow-hidden rounded-[20px] bg-[var(--md-sys-color-surface-container-lowest)]">
            {COMMON_ADDABLE_FORMATS.map((fmt) => {
              const isEnabled = activeIds.has(fmt.id);
              return (
                <div
                  key={fmt.id}
                  className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-[var(--md-sys-color-surface-container-low)]/60"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular text-sm font-bold text-[var(--md-sys-color-primary)]">
                        {fmt.ext.toUpperCase()}
                      </span>
                      <span className="text-[var(--md-sys-color-outline)]">·</span>
                      <span className="md-title-small text-[var(--md-sys-color-on-surface)]">
                        {fmt.name}
                      </span>
                    </div>
                    <p className="md-body-small mt-0.5 truncate text-[var(--md-sys-color-on-surface-variant)]">
                      {fmt.deviceSupport}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onTogglePresetFormat(fmt);
                      onNotify(
                        isEnabled
                          ? `已停用 ${fmt.ext.toUpperCase()}`
                          : `已启用 ${fmt.ext.toUpperCase()}`
                      );
                    }}
                    className={`md-state-layer inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-medium whitespace-nowrap shrink-0 ${
                      isEnabled
                        ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                        : 'border border-[var(--md-sys-color-outline)] text-[var(--md-sys-color-primary)]'
                    }`}
                  >
                    <M3Icon name={isEnabled ? 'check' : 'add'} size={16} />
                    <span>{isEnabled ? '已启用' : '启用'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* User Registered Custom Formats */}
        {activeFormats.some((f) => f.category === 'custom') && (
          <section className="rounded-[24px] bg-[var(--md-sys-color-surface-container-low)] p-5">
            <h2 className="md-title-medium text-[var(--md-sys-color-on-surface)]">
              自定义格式
            </h2>
            <div className="mt-3.5 divide-y divide-[var(--md-sys-color-outline-variant)] overflow-hidden rounded-[20px] bg-[var(--md-sys-color-surface-container-lowest)]">
              {activeFormats
                .filter((f) => f.category === 'custom')
                .map((customFmt) => (
                  <div
                    key={customFmt.id}
                    className="flex items-center justify-between gap-4 px-5 py-3.5"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-sm">
                        <span className="font-mono-tabular font-bold text-[var(--md-sys-color-primary)]">
                          {customFmt.ext.toUpperCase()}
                        </span>
                        <span className="text-[var(--md-sys-color-outline)]">·</span>
                        <span className="md-title-small text-[var(--md-sys-color-on-surface)]">
                          {customFmt.name}
                        </span>
                      </div>
                      <p className="md-body-small mt-0.5 text-[var(--md-sys-color-on-surface-variant)]">
                        {customFmt.containerType} · {customFmt.deviceSupport}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onRemoveCustomFormat(customFmt.id);
                        onNotify(`已移除 ${customFmt.ext.toUpperCase()}`);
                      }}
                      className="md-state-layer inline-flex h-9 items-center gap-1 rounded-full px-3.5 text-xs font-medium text-[var(--md-sys-color-error)] whitespace-nowrap shrink-0"
                    >
                      <M3Icon name="delete" size={16} />
                      <span>移除</span>
                    </button>
                  </div>
                ))}
            </div>
          </section>
        )}
      </div>

      {/* Right 5 Columns: M3 Custom Format Constructor Surface */}
      <section className="rounded-[24px] bg-[var(--md-sys-color-surface-container)] p-5 lg:col-span-5 space-y-4">
        <h2 className="md-title-medium text-[var(--md-sys-color-on-surface)]">
          新建自定义格式
        </h2>

        <form onSubmit={handleCreateCustom} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-1">
              <label className="md-label-medium block text-[var(--md-sys-color-on-surface-variant)]">
                后缀名
              </label>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 font-mono-tabular text-xs text-[var(--md-sys-color-outline)]">
                  .
                </span>
                <input
                  type="text"
                  value={extInput}
                  onChange={(e) => setExtInput(e.target.value)}
                  placeholder="lrf"
                  className="w-full rounded-[12px] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] py-2.5 pr-3 pl-6 font-mono-tabular text-xs text-[var(--md-sys-color-on-surface)] focus:border-[var(--md-sys-color-primary)] focus:outline-none"
                />
              </div>
            </div>
            <div className="col-span-2">
              <label className="md-label-medium block text-[var(--md-sys-color-on-surface-variant)]">
                格式名称
              </label>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="输入显示名称"
                className="mt-1.5 w-full rounded-[12px] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 py-2.5 text-xs text-[var(--md-sys-color-on-surface)] focus:border-[var(--md-sys-color-primary)] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="md-label-medium block text-[var(--md-sys-color-on-surface-variant)]">
              封装方式
            </label>
            <select
              value={containerType}
              onChange={(e) => setContainerType(e.target.value as FormatContainerType)}
              className="mt-1.5 w-full rounded-[12px] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 py-2.5 text-xs text-[var(--md-sys-color-on-surface)] focus:border-[var(--md-sys-color-primary)] focus:outline-none"
            >
              <option value="custom-template">自定义文本模板</option>
              <option value="text">纯文本 (UTF-8)</option>
              <option value="epub-zip">EPUB/ZIP 容器</option>
              <option value="mobi-pdb">MOBI/PalmDOC 容器</option>
              <option value="azw3-kf8">AZW3/KF8 容器</option>
              <option value="json-struct">JSON 结构化数据</option>
            </select>
          </div>

          <div>
            <label className="md-label-medium block text-[var(--md-sys-color-on-surface-variant)]">
              适用设备（选填）
            </label>
            <input
              type="text"
              value={deviceInput}
              onChange={(e) => setDeviceInput(e.target.value)}
              placeholder="通用阅读器"
              className="mt-1.5 w-full rounded-[12px] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 py-2.5 text-xs text-[var(--md-sys-color-on-surface)] focus:border-[var(--md-sys-color-primary)] focus:outline-none"
            />
          </div>

          {containerType === 'custom-template' && (
            <div className="space-y-3 border-t border-[var(--md-sys-color-outline-variant)] pt-3.5">
              <div>
                <label className="block text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                  文件头模板（{'{{TITLE}}'} {'{{AUTHOR}}'} {'{{TOTAL_WORDS}}'}）
                </label>
                <textarea
                  rows={2}
                  value={headerTpl}
                  onChange={(e) => setHeaderTpl(e.target.value)}
                  className="mt-1 w-full rounded-[12px] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] p-2.5 font-mono-tabular text-xs text-[var(--md-sys-color-on-surface)] focus:border-[var(--md-sys-color-primary)] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                  章节模板（{'{{INDEX}}'} {'{{CHAPTER_TITLE}}'} {'{{CHAPTER_CONTENT}}'}）
                </label>
                <textarea
                  rows={2}
                  value={chapterTpl}
                  onChange={(e) => setChapterTpl(e.target.value)}
                  className="mt-1 w-full rounded-[12px] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] p-2.5 font-mono-tabular text-xs text-[var(--md-sys-color-on-surface)] focus:border-[var(--md-sys-color-primary)] focus:outline-none"
                />
              </div>
            </div>
          )}

          {formError && (
            <p className="text-xs font-medium text-[var(--md-sys-color-error)]" role="alert">
              {formError}
            </p>
          )}

          <button
            type="submit"
            className="md-state-layer flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--md-sys-color-primary)] px-6 text-sm font-medium text-[var(--md-sys-color-on-primary)] md-elevation-1 whitespace-nowrap shrink-0"
          >
            <M3Icon name="add_circle" size={18} />
            <span>添加格式</span>
          </button>
        </form>
      </section>
    </div>
  );
};
