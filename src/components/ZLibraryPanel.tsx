import React, { useState, useEffect, useCallback } from 'react';
import {
  ZLibAuthMode,
  ZLibBook,
  ZLibErrorCode,
  ZLibImportStage,
  ZLibSession,
} from '../types/zlibrary';
import { M3Icon, M3SegmentedButton } from './M3Primitives';

const STORAGE_KEY_ZLIB_SESSION = 'ksoft_zlib_session_v1';
const DEFAULT_ZLIB_PORTAL = 'https://z-library.sk/';

interface ZLibraryPanelProps {
  onImportBookBuffer: (payload: {
    fileName: string;
    buffer: ArrayBuffer;
    metaOverrides?: {
      title?: string;
      author?: string;
      publisher?: string;
      coverProxyUrl?: string;
    };
    source: 'zlibrary';
  }) => Promise<void>;
  onNavigateToWorkbench: () => void;
  onNotify: (message: string, actionLabel?: string, onAction?: () => void) => void;
}

const FORMAT_FILTER_OPTIONS = [
  { id: 'all', label: '全部格式' },
  { id: 'epub', label: 'EPUB' },
  { id: 'mobi', label: 'MOBI' },
  { id: 'azw3', label: 'AZW3' },
  { id: 'txt', label: 'TXT' },
];

const LANGUAGE_FILTER_OPTIONS = [
  { id: 'all', label: '全部语言' },
  { id: 'chinese', label: '中文' },
  { id: 'english', label: '英语' },
  { id: 'japanese', label: '日语' },
];

/**
 * Extracts clean HTTPS origin from any pasted URL or bare domain (e.g. "https://example.org/book/123" -> "https://example.org")
 */
function extractOriginFromInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed)
      ? trimmed.replace(/^http:\/\//i, 'https://')
      : `https://${trimmed}`;
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'https:' || !parsed.hostname.includes('.')) {
      return trimmed;
    }
    return parsed.origin;
  } catch {
    return trimmed;
  }
}

function getSafePortalHref(rawInput: string): string {
  const extracted = extractOriginFromInput(rawInput);
  if (extracted.startsWith('https://')) {
    try {
      const parsed = new URL(extracted);
      if (parsed.protocol === 'https:' && parsed.hostname.includes('.')) {
        return parsed.origin;
      }
    } catch {
      // fall through to default portal
    }
  }
  return DEFAULT_ZLIB_PORTAL;
}

function loadStoredSession(): ZLibSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ZLIB_SESSION);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ZLibSession>;
    if (
      typeof parsed.mirrorOrigin === 'string' &&
      typeof parsed.userId === 'string' &&
      typeof parsed.userKey === 'string' &&
      parsed.mirrorOrigin.startsWith('https://') &&
      parsed.userId.length > 0 &&
      parsed.userKey.length > 0
    ) {
      return {
        mirrorOrigin: parsed.mirrorOrigin,
        userId: parsed.userId,
        userKey: parsed.userKey,
        emailMasked: parsed.emailMasked,
        userName: parsed.userName,
        downloadsToday: parsed.downloadsToday,
        dailyLimit: parsed.dailyLimit,
        verifiedAt: parsed.verifiedAt || Date.now(),
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveStoredSession(session: ZLibSession | null) {
  try {
    if (!session) {
      localStorage.removeItem(STORAGE_KEY_ZLIB_SESSION);
    } else {
      // Only persist mirror origin and session tokens; never store plaintext passwords
      localStorage.setItem(STORAGE_KEY_ZLIB_SESSION, JSON.stringify(session));
    }
  } catch {
    // ignore storage errors
  }
}

function formatHostLabel(origin: string): string {
  try {
    return new URL(origin).hostname;
  } catch {
    return origin;
  }
}

export const ZLibraryPanel: React.FC<ZLibraryPanelProps> = ({
  onImportBookBuffer,
  onNavigateToWorkbench,
  onNotify,
}) => {
  const [session, setSession] = useState<ZLibSession | null>(() => loadStoredSession());

  // Auth form states
  const [authMode, setAuthMode] = useState<ZLibAuthMode>('credentials');
  const [mirrorInput, setMirrorInput] = useState<string>(() => session?.mirrorOrigin || '');
  const [showCustomMirror, setShowCustomMirror] = useState<boolean>(false);
  const [emailInput, setEmailInput] = useState<string>('');
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [cookieUserId, setCookieUserId] = useState<string>('');
  const [cookieUserKey, setCookieUserKey] = useState<string>('');
  const [isAuthenticating, setIsAuthenticating] = useState<boolean>(false);
  const [authError, setAuthError] = useState<{ message: string; code?: ZLibErrorCode } | null>(
    null
  );

  // Connected mirror editor drawer
  const [isEditingMirror, setIsEditingMirror] = useState<boolean>(false);
  const [editMirrorValue, setEditMirrorValue] = useState<string>('');
  const [isRefreshingProfile, setIsRefreshingProfile] = useState<boolean>(false);

  // Search states
  const [query, setQuery] = useState<string>('');
  const [activeQuery, setActiveQuery] = useState<string>('');
  const [formatFilter, setFormatFilter] = useState<string>('all');
  const [languageFilter, setLanguageFilter] = useState<string>('all');
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number | undefined>(undefined);
  const [books, setBooks] = useState<ZLibBook[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [hasSearched, setHasSearched] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<{ message: string; code?: ZLibErrorCode } | null>(
    null
  );

  // Per-book import lock & cover fallback tracking
  const [importStages, setImportStages] = useState<Record<string, ZLibImportStage>>({});
  const [failedCovers, setFailedCovers] = useState<Record<string, boolean>>({});

  useEffect(() => {
    saveStoredSession(session);
  }, [session]);

  const refreshProfile = useCallback(
    async (
      targetSession: ZLibSession,
      options?: { silent?: boolean; strictMirror?: boolean; allowFallback?: boolean }
    ) => {
      const silent = options?.silent ?? false;
      const strictMirror = options?.strictMirror ?? false;
      const allowFallback = options?.allowFallback ?? false;

      setIsRefreshingProfile(true);
      try {
        const res = await fetch('/api/zlib/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mirrorOrigin: targetSession.mirrorOrigin,
            userId: targetSession.userId,
            userKey: targetSession.userKey,
            strictMirror,
            allowFallback,
          }),
        });
        let data: Partial<ZLibSession> & {
          error?: string;
          code?: ZLibErrorCode;
          switchedFrom?: string;
        } = {};
        try {
          data = (await res.json()) as typeof data;
        } catch {
          // non-JSON response from proxy
        }

        if (!res.ok) {
          const errMsg = data.error || `HTTP ${res.status} · 验证书库连接失败`;
          if (!silent) {
            setSearchError({
              message: errMsg,
              code: data.code,
            });
            onNotify(errMsg);
          }
          return false;
        }

        const resolvedOrigin = data.mirrorOrigin || targetSession.mirrorOrigin;
        const updated: ZLibSession = {
          ...targetSession,
          mirrorOrigin: resolvedOrigin,
          emailMasked: data.emailMasked || targetSession.emailMasked,
          userName: data.userName || targetSession.userName,
          downloadsToday:
            typeof data.downloadsToday === 'number'
              ? data.downloadsToday
              : targetSession.downloadsToday,
          dailyLimit:
            typeof data.dailyLimit === 'number' ? data.dailyLimit : targetSession.dailyLimit,
          verifiedAt: Date.now(),
        };
        setSession(updated);
        setSearchError(null);
        if (!silent) {
          if (strictMirror) {
            onNotify(`已连通并切换至 ${formatHostLabel(resolvedOrigin)}`);
          } else if (data.switchedFrom) {
            onNotify(`原网址不可用，已自动切换至 ${formatHostLabel(resolvedOrigin)}`);
          } else {
            onNotify('已刷新下载额度');
          }
        }
        return true;
      } catch (err) {
        const detail = err instanceof Error && err.message ? err.message : '网络请求异常';
        const errMsg = `请求失败（${detail}）`;
        if (!silent) {
          setSearchError({ message: errMsg, code: 'MIRROR_UNREACHABLE' });
          onNotify(errMsg);
        }
        return false;
      } finally {
        setIsRefreshingProfile(false);
      }
    },
    [onNotify]
  );

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    // Only pass mirrorOrigin if the user explicitly expanded and entered a custom URL;
    // otherwise let server.ts auto-probe built-in entrypoints and discover a working domain.
    const customOrigin =
      showCustomMirror && mirrorInput.trim() ? extractOriginFromInput(mirrorInput) : undefined;
    if (customOrigin && customOrigin !== mirrorInput) {
      setMirrorInput(customOrigin);
    }

    setIsAuthenticating(true);
    try {
      const endpoint = authMode === 'credentials' ? '/api/zlib/login' : '/api/zlib/verify';
      const payload =
        authMode === 'credentials'
          ? {
              ...(customOrigin ? { mirrorOrigin: customOrigin } : {}),
              email: emailInput.trim(),
              password: passwordInput,
            }
          : {
              ...(customOrigin ? { mirrorOrigin: customOrigin, strictMirror: true } : {}),
              userId: cookieUserId.trim(),
              userKey: cookieUserKey.trim(),
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      let data: Partial<ZLibSession> & {
        error?: string;
        code?: ZLibErrorCode;
      } = {};
      try {
        data = (await res.json()) as typeof data;
      } catch {
        // non-JSON response
      }

      if (!res.ok || !data.userId || !data.userKey || !data.mirrorOrigin) {
        if (data.code === 'MIRROR_UNREACHABLE' || data.code === 'INVALID_MIRROR') {
          setShowCustomMirror(true);
        }
        const errMsg = data.error || `HTTP ${res.status} · 登录失败，请检查账号信息后重试`;
        setAuthError({
          message: errMsg,
          code: data.code,
        });
        return;
      }

      const nextSession: ZLibSession = {
        mirrorOrigin: data.mirrorOrigin,
        userId: data.userId,
        userKey: data.userKey,
        emailMasked: data.emailMasked,
        userName: data.userName,
        downloadsToday: data.downloadsToday,
        dailyLimit: data.dailyLimit,
        verifiedAt: Date.now(),
      };

      setPasswordInput('');
      setSession(nextSession);
      setMirrorInput(nextSession.mirrorOrigin);
      setSearchError(null);
      onNotify(`已登录 ${formatHostLabel(nextSession.mirrorOrigin)}`);
    } catch (err) {
      setShowCustomMirror(true);
      const detail = err instanceof Error && err.message ? err.message : '网络请求异常';
      setAuthError({
        message: `登录请求失败（${detail}）`,
        code: 'MIRROR_UNREACHABLE',
      });
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleLogout = () => {
    setSession(null);
    setBooks([]);
    setHasSearched(false);
    setSearchError(null);
    setAuthError(null);
    setPasswordInput('');
    setCookieUserId('');
    setCookieUserKey('');
    setImportStages({});
    onNotify('已退出账号');
  };

  const handleUpdateMirror = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    const normalized = extractOriginFromInput(editMirrorValue);
    if (!normalized) return;

    // Run a strict connectivity & EAPI check against the new mirror before saving
    const ok = await refreshProfile(
      { ...session, mirrorOrigin: normalized },
      { silent: false, strictMirror: true }
    );
    if (ok) {
      setIsEditingMirror(false);
    }
  };

  const executeSearch = async (
    targetQuery: string,
    targetPage: number,
    targetFmt: string,
    targetLang: string
  ) => {
    if (!session) return;
    const cleaned = targetQuery.trim();
    if (!cleaned) return;

    setIsSearching(true);
    setSearchError(null);
    setHasSearched(true);
    setActiveQuery(cleaned);
    setPage(targetPage);

    try {
      const res = await fetch('/api/zlib/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mirrorOrigin: session.mirrorOrigin,
          userId: session.userId,
          userKey: session.userKey,
          query: cleaned,
          page: targetPage,
          extensions: targetFmt !== 'all' ? [targetFmt] : [],
          languages: targetLang !== 'all' ? [targetLang] : [],
        }),
      });

      let data: {
        books?: ZLibBook[];
        totalPages?: number;
        resolvedMirrorOrigin?: string;
        switchReason?: string;
        error?: string;
        code?: ZLibErrorCode;
      } = {};
      try {
        data = (await res.json()) as typeof data;
      } catch {
        // non-JSON response from proxy
      }

      if (!res.ok) {
        const errMsg = data.error || `HTTP ${res.status} · 搜索接口异常`;
        setBooks([]);
        setSearchError({
          message: errMsg,
          code: data.code,
        });
        onNotify(errMsg);
        return;
      }

      // If backend automatically failed over from a blocked mirror to a healthy one, persist it
      if (data.resolvedMirrorOrigin && data.resolvedMirrorOrigin !== session.mirrorOrigin) {
        setSession((prev) =>
          prev ? { ...prev, mirrorOrigin: data.resolvedMirrorOrigin! } : prev
        );
        onNotify(
          `当前网址不可用，已自动切换至 ${formatHostLabel(data.resolvedMirrorOrigin)}`
        );
      }

      setBooks(data.books || []);
      setTotalPages(data.totalPages);
      setFailedCovers({});
    } catch (err) {
      const detail = err instanceof Error && err.message ? err.message : '网络请求异常';
      const errMsg = `搜索请求异常（${detail}）`;
      setBooks([]);
      setSearchError({
        message: errMsg,
        code: 'MIRROR_UNREACHABLE',
      });
      onNotify(errMsg);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeSearch(query, 1, formatFilter, languageFilter);
  };

  const handleDownloadAndImport = async (book: ZLibBook) => {
    if (!session) return;
    const key = `${book.id}:${book.hash}`;
    const currentStage = importStages[key];
    if (currentStage === 'downloading' || currentStage === 'parsing' || currentStage === 'done') {
      return;
    }

    setImportStages((prev) => ({ ...prev, [key]: 'downloading' }));
    setSearchError(null);

    try {
      const res = await fetch('/api/zlib/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mirrorOrigin: session.mirrorOrigin,
          userId: session.userId,
          userKey: session.userKey,
          bookId: book.id,
          bookHash: book.hash,
          fallbackTitle: book.title,
          fallbackExt: book.extension,
        }),
      });

      if (!res.ok) {
        let errPayload: { error?: string; code?: ZLibErrorCode } = {};
        try {
          errPayload = (await res.json()) as { error?: string; code?: ZLibErrorCode };
        } catch {
          // ignore parse error
        }
        const errMsg = errPayload.error || `HTTP ${res.status} · 下载失败`;
        setImportStages((prev) => ({ ...prev, [key]: 'error' }));
        setSearchError({
          message: errMsg,
          code: errPayload.code,
        });
        onNotify(errMsg);
        return;
      }

      const resolvedOriginHeader = res.headers.get('X-Resolved-Mirror-Origin');
      let effectiveSession = session;
      if (resolvedOriginHeader && resolvedOriginHeader !== session.mirrorOrigin) {
        effectiveSession = { ...session, mirrorOrigin: resolvedOriginHeader };
        setSession(effectiveSession);
      }

      const encodedName = res.headers.get('X-Book-Filename');
      const fileName = encodedName
        ? decodeURIComponent(encodedName)
        : `${book.title}.${book.extension}`;
      const buffer = await res.arrayBuffer();

      setImportStages((prev) => ({ ...prev, [key]: 'parsing' }));

      await onImportBookBuffer({
        fileName,
        buffer,
        metaOverrides: {
          title: book.title,
          author: book.author,
          publisher: book.publisher,
          coverProxyUrl: book.coverProxyUrl,
        },
        source: 'zlibrary',
      });

      setImportStages((prev) => ({ ...prev, [key]: 'done' }));
      refreshProfile(effectiveSession, { silent: true, allowFallback: true });
    } catch (err) {
      setImportStages((prev) => ({ ...prev, [key]: 'error' }));
      const msg = err instanceof Error ? err.message : '下载或解析失败，建议尝试其他格式版本';
      setSearchError({ message: msg, code: 'UPSTREAM_ERROR' });
      onNotify(msg);
    }
  };

  // =========================================================================
  // STATE 1: Clean Zero-Config Login (Built-in Auto-Probing + Optional Custom URL)
  // =========================================================================
  if (!session) {
    const portalHref = getSafePortalHref(showCustomMirror ? mirrorInput : '');

    return (
      <div className="mx-auto max-w-lg">
        <section className="rounded-[24px] bg-[var(--md-sys-color-surface-container-low)] p-5 sm:p-6 space-y-5">
          {/* Card Header with Mode Switcher & Subtle Portal Link */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--md-sys-color-outline-variant)] pb-4">
            <div className="flex items-center gap-3">
              <h2 className="md-title-medium text-[var(--md-sys-color-on-surface)]">
                登录 Z-Library
              </h2>
              <a
                href={portalHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--md-sys-color-primary)] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                <span>前往 Z-Library</span>
                <M3Icon name="open_in_new" size={14} />
              </a>
            </div>

            <M3SegmentedButton<ZLibAuthMode>
              ariaLabel="登录方式"
              value={authMode}
              onChange={(mode) => {
                setAuthMode(mode);
                setAuthError(null);
              }}
              options={[
                { id: 'credentials', label: '邮箱登录', icon: 'mail' },
                { id: 'cookie', label: 'Cookie 凭据', icon: 'key' },
              ]}
            />
          </div>

          {/* Error Feedback Banner */}
          {authError && (
            <div className="rounded-[16px] bg-[var(--md-sys-color-error-container)] p-4 text-[var(--md-sys-color-on-error-container)] space-y-2.5">
              <div className="flex items-start gap-2.5">
                <M3Icon name="error_outline" size={20} className="shrink-0 mt-0.5" />
                <p className="md-body-medium">{authError.message}</p>
              </div>
              {authError.code === 'CLOUDFLARE_CHALLENGE' && authMode === 'credentials' && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('cookie');
                      setAuthError(null);
                    }}
                    className="md-state-layer inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-on-error-container)] px-4 text-xs font-medium text-[var(--md-sys-color-error-container)] whitespace-nowrap shrink-0"
                  >
                    <M3Icon name="key" size={16} />
                    <span>切换 Cookie 登录</span>
                  </button>
                  {!showCustomMirror && (
                    <button
                      type="button"
                      onClick={() => setShowCustomMirror(true)}
                      className="md-state-layer inline-flex h-9 items-center rounded-full border border-current/30 px-4 text-xs font-medium whitespace-nowrap shrink-0"
                    >
                      手动指定书库网址
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Main Login Form */}
          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {authMode === 'credentials' ? (
              <>
                <div>
                  <label className="md-label-medium block text-[var(--md-sys-color-on-surface-variant)]">
                    邮箱
                  </label>
                  <input
                    type="email"
                    required
                    autoComplete="username"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="请输入邮箱"
                    className="mt-1.5 w-full rounded-[12px] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 py-2.5 text-sm text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)]/60 focus:border-[var(--md-sys-color-primary)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="md-label-medium block text-[var(--md-sys-color-on-surface-variant)]">
                    密码
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="请输入密码"
                      className="w-full rounded-[12px] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 py-2.5 pr-11 text-sm text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)]/60 focus:border-[var(--md-sys-color-primary)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? '隐藏密码' : '显示密码'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)]"
                    >
                      <M3Icon name={showPassword ? 'visibility_off' : 'visibility'} size={18} />
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="md-label-medium block text-[var(--md-sys-color-on-surface-variant)]">
                    remix_userid
                  </label>
                  <input
                    type="text"
                    required
                    value={cookieUserId}
                    onChange={(e) => setCookieUserId(e.target.value)}
                    placeholder="请输入 remix_userid"
                    className="mt-1.5 w-full rounded-[12px] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 py-2.5 font-mono-tabular text-sm text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)]/60 focus:border-[var(--md-sys-color-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="md-label-medium block text-[var(--md-sys-color-on-surface-variant)]">
                    remix_userkey
                  </label>
                  <input
                    type="password"
                    required
                    value={cookieUserKey}
                    onChange={(e) => setCookieUserKey(e.target.value)}
                    placeholder="请输入 remix_userkey"
                    className="mt-1.5 w-full rounded-[12px] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 py-2.5 font-mono-tabular text-sm text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)]/60 focus:border-[var(--md-sys-color-primary)] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* Collapsible Custom Mirror URL Override (Hidden by Default) */}
            {showCustomMirror && (
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label className="md-label-medium block text-[var(--md-sys-color-on-surface-variant)]">
                    Z-Library 网址
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCustomMirror(false);
                      setMirrorInput('');
                    }}
                    className="text-xs text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-primary)]"
                  >
                    恢复自动连接
                  </button>
                </div>
                <input
                  type="text"
                  value={mirrorInput}
                  onChange={(e) => setMirrorInput(e.target.value)}
                  onBlur={() => {
                    const normalized = extractOriginFromInput(mirrorInput);
                    if (normalized && normalized !== mirrorInput) {
                      setMirrorInput(normalized);
                    }
                  }}
                  placeholder="请输入或粘贴 Z-Library 网址"
                  className="mt-1.5 w-full rounded-[12px] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 py-2.5 text-sm text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)]/60 focus:border-[var(--md-sys-color-primary)] focus:outline-none"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {!showCustomMirror ? (
                <button
                  type="button"
                  onClick={() => setShowCustomMirror(true)}
                  className="text-xs text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-primary)] hover:underline underline-offset-4"
                >
                  连接失败？手动指定书库网址
                </button>
              ) : (
                <span />
              )}

              <button
                type="submit"
                disabled={isAuthenticating}
                className="md-state-layer inline-flex h-10 w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-[var(--md-sys-color-primary)] px-7 text-sm font-medium text-[var(--md-sys-color-on-primary)] md-elevation-1 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <M3Icon name={isAuthenticating ? 'progress_activity' : 'login'} size={18} />
                <span>
                  {isAuthenticating
                    ? '登录中...'
                    : authMode === 'credentials'
                    ? '登录'
                    : '验证并登录'}
                </span>
              </button>
            </div>
          </form>
        </section>
      </div>
    );
  }

  // =========================================================================
  // STATE 2: Connected Search & Direct-to-Workbench View
  // =========================================================================
  const hasQuota =
    typeof session.downloadsToday === 'number' && typeof session.dailyLimit === 'number';
  const remainingQuota = hasQuota
    ? Math.max(0, (session.dailyLimit || 0) - (session.downloadsToday || 0))
    : null;

  return (
    <div className="space-y-5">
      {/* Top Search & Session Status Surface */}
      <section className="rounded-[24px] bg-[var(--md-sys-color-surface-container-low)] p-5 space-y-4">
        <form onSubmit={handleSearchSubmit} className="flex flex-wrap items-center gap-2.5">
          <div className="flex h-11 min-w-[200px] flex-1 items-center gap-2.5 rounded-full border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] px-4 focus-within:border-[var(--md-sys-color-primary)]">
            <M3Icon
              name="search"
              size={20}
              className="text-[var(--md-sys-color-on-surface-variant)] shrink-0"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索书名、作者或 ISBN..."
              className="w-full bg-transparent text-sm text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none"
            />
          </div>

          <select
            aria-label="筛选电子书格式"
            value={formatFilter}
            onChange={(e) => {
              const nextFmt = e.target.value;
              setFormatFilter(nextFmt);
              if (activeQuery) executeSearch(activeQuery, 1, nextFmt, languageFilter);
            }}
            className="h-11 rounded-full border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] px-4 text-xs font-medium text-[var(--md-sys-color-on-surface)] focus:border-[var(--md-sys-color-primary)] focus:outline-none"
          >
            {FORMAT_FILTER_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            aria-label="筛选语言"
            value={languageFilter}
            onChange={(e) => {
              const nextLang = e.target.value;
              setLanguageFilter(nextLang);
              if (activeQuery) executeSearch(activeQuery, 1, formatFilter, nextLang);
            }}
            className="h-11 rounded-full border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] px-4 text-xs font-medium text-[var(--md-sys-color-on-surface)] focus:border-[var(--md-sys-color-primary)] focus:outline-none"
          >
            {LANGUAGE_FILTER_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="submit"
            disabled={isSearching || !query.trim()}
            className="md-state-layer inline-flex h-11 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-primary)] px-6 text-sm font-medium text-[var(--md-sys-color-on-primary)] md-elevation-1 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <M3Icon name="search" size={18} />
            <span>{isSearching ? '搜索中...' : '搜索'}</span>
          </button>
        </form>

        {/* Account, Mirror & Quota Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--md-sys-color-outline-variant)] pt-3.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium text-[var(--md-sys-color-on-surface)]">
              {session.emailMasked || `ID ${session.userId}`}
            </span>
            <span aria-hidden="true">·</span>
            <a
              href={session.mirrorOrigin}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono-tabular hover:text-[var(--md-sys-color-primary)] hover:underline underline-offset-4"
            >
              {formatHostLabel(session.mirrorOrigin)}
            </a>
            {hasQuota && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  今日剩余 {remainingQuota} / {session.dailyLimit}
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isRefreshingProfile}
              onClick={() => refreshProfile(session, { silent: false, allowFallback: true })}
              className="md-state-layer inline-flex h-8 items-center gap-1 rounded-full border border-[var(--md-sys-color-outline)] px-3 text-xs font-medium text-[var(--md-sys-color-on-surface)] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <M3Icon name="refresh" size={15} />
              <span>刷新额度</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditMirrorValue(session.mirrorOrigin);
                setIsEditingMirror((v) => !v);
              }}
              className="md-state-layer inline-flex h-8 items-center gap-1 rounded-full border border-[var(--md-sys-color-outline)] px-3 text-xs font-medium text-[var(--md-sys-color-on-surface)] whitespace-nowrap shrink-0"
            >
              <M3Icon name="dns" size={15} />
              <span>更换网址</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="md-state-layer inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-medium text-[var(--md-sys-color-error)] whitespace-nowrap shrink-0"
            >
              <M3Icon name="logout" size={15} />
              <span>退出</span>
            </button>
          </div>
        </div>

        {/* Inline Mirror Switcher */}
        {isEditingMirror && (
          <form
            onSubmit={handleUpdateMirror}
            className="flex flex-wrap items-center gap-2.5 border-t border-[var(--md-sys-color-outline-variant)] pt-3.5"
          >
            <input
              type="text"
              required
              value={editMirrorValue}
              onChange={(e) => setEditMirrorValue(e.target.value)}
              placeholder="请输入新的 Z-Library 网址"
              className="h-9 min-w-[220px] flex-1 rounded-[12px] border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 text-xs text-[var(--md-sys-color-on-surface)] focus:border-[var(--md-sys-color-primary)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={isRefreshingProfile}
              className="md-state-layer inline-flex h-9 items-center rounded-full bg-[var(--md-sys-color-primary)] px-4 text-xs font-medium text-[var(--md-sys-color-on-primary)] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isRefreshingProfile ? '检测中...' : '检测并保存'}
            </button>
            <button
              type="button"
              onClick={() => setIsEditingMirror(false)}
              className="md-state-layer inline-flex h-9 items-center rounded-full px-3 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] whitespace-nowrap shrink-0"
            >
              取消
            </button>
          </form>
        )}
      </section>

      {/* Actionable Search / Download Error Alert */}
      {searchError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] bg-[var(--md-sys-color-error-container)] px-5 py-4 text-[var(--md-sys-color-on-error-container)]">
          <div className="flex items-center gap-2.5">
            <M3Icon name="warning_amber" size={20} className="shrink-0" />
            <span className="md-body-medium">{searchError.message}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {(searchError.code === 'CLOUDFLARE_CHALLENGE' ||
              searchError.code === 'AUTH_INVALID') && (
              <button
                type="button"
                onClick={() => {
                  const prevMirror = session.mirrorOrigin;
                  setSession(null);
                  setMirrorInput(prevMirror);
                  setAuthMode('cookie');
                  setShowCustomMirror(true);
                }}
                className="md-state-layer inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-on-error-container)] px-4 text-xs font-medium text-[var(--md-sys-color-error-container)] whitespace-nowrap shrink-0"
              >
                <span>更新凭据</span>
              </button>
            )}
            {(searchError.code === 'MIRROR_UNREACHABLE' ||
              searchError.code === 'CLOUDFLARE_CHALLENGE' ||
              searchError.code === 'UPSTREAM_ERROR') && (
              <button
                type="button"
                onClick={() => {
                  setEditMirrorValue(session.mirrorOrigin);
                  setIsEditingMirror(true);
                }}
                className="md-state-layer inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-on-error-container)] px-4 text-xs font-medium text-[var(--md-sys-color-error-container)] whitespace-nowrap shrink-0"
              >
                <span>更换网址</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Results Container */}
      <section className="overflow-hidden rounded-[24px] bg-[var(--md-sys-color-surface-container-low)]">
        {isSearching ? (
          <div className="p-3 space-y-2.5" aria-busy="true" aria-label="正在加载搜索结果">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="flex items-center gap-4 rounded-[20px] bg-[var(--md-sys-color-surface-container-lowest)] p-4 animate-pulse"
              >
                <div className="h-[72px] w-12 shrink-0 rounded-[8px] bg-[var(--md-sys-color-surface-container-high)]" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-2/5 rounded bg-[var(--md-sys-color-surface-container-high)]" />
                  <div className="h-3 w-1/4 rounded bg-[var(--md-sys-color-surface-container-high)]" />
                  <div className="h-3 w-1/2 rounded bg-[var(--md-sys-color-surface-container-high)]" />
                </div>
                <div className="h-9 w-24 shrink-0 rounded-full bg-[var(--md-sys-color-surface-container-high)]" />
              </div>
            ))}
          </div>
        ) : !hasSearched ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <M3Icon
              name="travel_explore"
              size={36}
              className="text-[var(--md-sys-color-outline)]"
            />
            <p className="md-title-medium mt-3 text-[var(--md-sys-color-on-surface)]">
              搜索在线书库
            </p>
            <p className="md-body-small mt-1 text-[var(--md-sys-color-on-surface-variant)]">
              输入书名或作者查找电子书并导入转换队列
            </p>
          </div>
        ) : books.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <M3Icon
              name="search_off"
              size={36}
              className="text-[var(--md-sys-color-outline)]"
            />
            <p className="md-title-medium mt-3 text-[var(--md-sys-color-on-surface)]">
              未找到匹配书目
            </p>
            <p className="md-body-small mt-1 text-[var(--md-sys-color-on-surface-variant)]">
              请更换关键词或调整格式、语言筛选
            </p>
          </div>
        ) : (
          <>
            <div className="p-3 space-y-2.5">
              {books.map((book) => {
                const key = `${book.id}:${book.hash}`;
                const stage = importStages[key];
                const isNonTextFormat = ['pdf', 'djvu', 'cbr', 'cbz'].includes(book.extension);
                const showCoverImg = Boolean(book.coverProxyUrl && !failedCovers[key]);

                const metaParts: string[] = [book.extension.toUpperCase()];
                if (book.filesizeString) metaParts.push(book.filesizeString);
                if (book.language) metaParts.push(book.language);
                if (book.year && book.year !== '0') metaParts.push(book.year);
                if (book.publisher) metaParts.push(book.publisher);

                return (
                  <div
                    key={key}
                    className="flex flex-col gap-4 rounded-[20px] bg-[var(--md-sys-color-surface-container-lowest)] p-4 sm:flex-row sm:items-center"
                  >
                    {/* Cover Thumbnail with Graceful Spine Fallback */}
                    <div className="h-[72px] w-12 shrink-0 overflow-hidden rounded-[8px] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)]">
                      {showCoverImg ? (
                        <img
                          src={book.coverProxyUrl}
                          alt={`${book.title} 封面`}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          onError={() =>
                            setFailedCovers((prev) => ({ ...prev, [key]: true }))
                          }
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center p-1 text-center text-[var(--md-sys-color-on-surface-variant)]">
                          <M3Icon name="menu_book" size={18} />
                          <span className="mt-0.5 font-mono-tabular text-[9px] font-semibold uppercase">
                            {book.extension}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Clean Unboxed Book Metadata */}
                    <div className="min-w-0 flex-1 space-y-1">
                      <h3 className="md-title-small truncate text-[var(--md-sys-color-on-surface)]">
                        {book.title}
                      </h3>
                      <p className="md-body-small truncate text-[var(--md-sys-color-on-surface-variant)]">
                        {book.author || '佚名'}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)] font-mono-tabular">
                        {metaParts.map((part, idx) => (
                          <React.Fragment key={`${part}-${idx}`}>
                            {idx > 0 && <span aria-hidden="true">·</span>}
                            <span
                              className={
                                idx === 0
                                  ? 'font-semibold text-[var(--md-sys-color-primary)]'
                                  : ''
                              }
                            >
                              {part}
                            </span>
                          </React.Fragment>
                        ))}
                      </div>
                      {isNonTextFormat && (
                        <p className="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                          建议优先选择 EPUB / TXT 版本以获得更好的排版效果
                        </p>
                      )}
                    </div>

                    {/* Single Primary Action with Quota-Safe Lock */}
                    <div className="flex items-center gap-2 shrink-0">
                      {stage === 'done' ? (
                        <button
                          type="button"
                          onClick={onNavigateToWorkbench}
                          className="md-state-layer inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-tertiary-container)] px-4 text-xs font-semibold text-[var(--md-sys-color-on-tertiary-container)] whitespace-nowrap shrink-0"
                        >
                          <M3Icon name="check_circle" size={16} />
                          <span>已在队列 · 去转换</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={stage === 'downloading' || stage === 'parsing'}
                          onClick={() => handleDownloadAndImport(book)}
                          className="md-state-layer inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-primary)] px-4 text-xs font-medium text-[var(--md-sys-color-on-primary)] md-elevation-1 disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <M3Icon
                            name={
                              stage === 'downloading' || stage === 'parsing'
                                ? 'progress_activity'
                                : 'download'
                            }
                            size={16}
                          />
                          <span>
                            {stage === 'downloading'
                              ? '下载中...'
                              : stage === 'parsing'
                              ? '解析中...'
                              : stage === 'error'
                              ? '重试导入'
                              : '导入工作台'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination Footer */}
            <div className="flex items-center justify-between border-t border-[var(--md-sys-color-outline-variant)] px-5 py-3.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <span className="font-mono-tabular">
                第 {page} 页{totalPages ? ` / 共 ${totalPages} 页` : ''}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || isSearching}
                  onClick={() => executeSearch(activeQuery, page - 1, formatFilter, languageFilter)}
                  className="md-state-layer inline-flex h-8 items-center gap-1 rounded-full border border-[var(--md-sys-color-outline)] px-3.5 font-medium text-[var(--md-sys-color-on-surface)] disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <M3Icon name="chevron_left" size={16} />
                  <span>上一页</span>
                </button>
                <button
                  type="button"
                  disabled={
                    isSearching ||
                    (typeof totalPages === 'number' ? page >= totalPages : books.length < 20)
                  }
                  onClick={() => executeSearch(activeQuery, page + 1, formatFilter, languageFilter)}
                  className="md-state-layer inline-flex h-8 items-center gap-1 rounded-full border border-[var(--md-sys-color-outline)] px-3.5 font-medium text-[var(--md-sys-color-on-surface)] disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <span>下一页</span>
                  <M3Icon name="chevron_right" size={16} />
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
};
