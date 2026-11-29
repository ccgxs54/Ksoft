import { CoverAsset, CoverCandidate } from '../types/ebook';

// Official Kindle / KDP ideal portrait cover specification (1 : 1.6 aspect ratio)
export const KINDLE_COVER_WIDTH = 1000;
export const KINDLE_COVER_HEIGHT = 1600;
export const KINDLE_THUMB_WIDTH = 300;
export const KINDLE_THUMB_HEIGHT = 480;

export interface GeneratedCoverStyle {
  id: string;
  name: string;
  bgTop: string;
  bgBottom: string;
  accent: string;
  titleColor: string;
  subColor: string;
  frameColor: string;
  ornament: 'horizon' | 'arch' | 'ink' | 'grid';
}

export const GENERATED_COVER_STYLES: GeneratedCoverStyle[] = [
  {
    id: 'celadon-classic',
    name: '典雅青瓷版',
    bgTop: '#F3F7F4',
    bgBottom: '#DCE9E2',
    accent: '#006A60',
    titleColor: '#0E2420',
    subColor: '#3B5751',
    frameColor: '#8FB5A9',
    ornament: 'arch',
  },
  {
    id: 'midnight-gold',
    name: '星夜烫金版',
    bgTop: '#161B33',
    bgBottom: '#0B0E1D',
    accent: '#E2BE78',
    titleColor: '#F7F1E3',
    subColor: '#B8C0DC',
    frameColor: '#6D6247',
    ornament: 'horizon',
  },
  {
    id: 'crimson-scroll',
    name: '朱砂古籍版',
    bgTop: '#FAF4EC',
    bgBottom: '#EFE2CE',
    accent: '#8E2929',
    titleColor: '#251714',
    subColor: '#6A4E47',
    frameColor: '#C5A78C',
    ornament: 'ink',
  },
  {
    id: 'modern-indigo',
    name: '极简出版蓝',
    bgTop: '#EEF2FF',
    bgBottom: '#DBE2FA',
    accent: '#3949AB',
    titleColor: '#131936',
    subColor: '#48527A',
    frameColor: '#98A4D8',
    ornament: 'grid',
  },
];

function base64DataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binaryStr = atob(base64);
  const len = binaryStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return bytes;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const chars = Array.from(text.trim());
  const lines: string[] = [];
  let current = '';

  for (const ch of chars) {
    const testLine = current + ch;
    if (ctx.measureText(testLine).width > maxWidth && current.length > 0) {
      lines.push(current);
      current = ch;
    } else {
      current = testLine;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 4);
}

/**
 * Renders a crisp high-contrast Kindle-optimized (1000x1600) publishing cover on Canvas
 */
export function renderEditorialCoverDataUrl(
  title: string,
  author: string,
  style: GeneratedCoverStyle,
  width = KINDLE_COVER_WIDTH,
  height = KINDLE_COVER_HEIGHT
): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const scale = width / KINDLE_COVER_WIDTH;
  ctx.save();
  ctx.scale(scale, scale);

  // 1. Background tonal gradient
  const grad = ctx.createLinearGradient(0, 0, 0, KINDLE_COVER_HEIGHT);
  grad.addColorStop(0, style.bgTop);
  grad.addColorStop(1, style.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, KINDLE_COVER_WIDTH, KINDLE_COVER_HEIGHT);

  // 2. Subtle book-spine shading on left edge
  const spineGrad = ctx.createLinearGradient(0, 0, 72, 0);
  spineGrad.addColorStop(0, 'rgba(0,0,0,0.16)');
  spineGrad.addColorStop(0.35, 'rgba(255,255,255,0.08)');
  spineGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = spineGrad;
  ctx.fillRect(0, 0, 72, KINDLE_COVER_HEIGHT);

  // 3. Geometric editorial ornament
  ctx.strokeStyle = style.frameColor;
  ctx.lineWidth = 3;
  ctx.strokeRect(72, 72, KINDLE_COVER_WIDTH - 144, KINDLE_COVER_HEIGHT - 144);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(90, 90, KINDLE_COVER_WIDTH - 180, KINDLE_COVER_HEIGHT - 180);

  if (style.ornament === 'arch') {
    ctx.beginPath();
    ctx.arc(KINDLE_COVER_WIDTH / 2, 1080, 260, Math.PI, 0, false);
    ctx.lineTo(KINDLE_COVER_WIDTH / 2 + 260, 1440);
    ctx.lineTo(KINDLE_COVER_WIDTH / 2 - 260, 1440);
    ctx.closePath();
    ctx.fillStyle = `${style.accent}18`;
    ctx.fill();
    ctx.strokeStyle = style.accent;
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (style.ornament === 'horizon') {
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(KINDLE_COVER_WIDTH / 2, 1140, 120 + i * 68, 0, Math.PI * 2);
      ctx.strokeStyle = i === 0 ? style.accent : `${style.frameColor}90`;
      ctx.lineWidth = i === 0 ? 3 : 1.5;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(KINDLE_COVER_WIDTH / 2, 1140, 56, 0, Math.PI * 2);
    ctx.fillStyle = style.accent;
    ctx.fill();
  } else if (style.ornament === 'ink') {
    // Traditional Chinese book title cartouche
    ctx.fillStyle = `${style.accent}12`;
    ctx.fillRect(140, 1020, KINDLE_COVER_WIDTH - 280, 360);
    ctx.strokeStyle = style.accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(140, 1020, KINDLE_COVER_WIDTH - 280, 360);
    // Seal stamp
    ctx.fillStyle = style.accent;
    ctx.fillRect(KINDLE_COVER_WIDTH - 230, 1270, 58, 58);
    ctx.fillStyle = '#FAF4EC';
    ctx.font = 'bold 26px "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    ctx.fillText('藏书', KINDLE_COVER_WIDTH - 201, 1309);
  } else {
    // Minimal architectural Swiss grid motif
    ctx.fillStyle = style.accent;
    ctx.fillRect(130, 980, KINDLE_COVER_WIDTH - 260, 8);
    ctx.fillStyle = `${style.accent}1E`;
    ctx.fillRect(130, 1012, 340, 340);
    ctx.fillStyle = `${style.accent}35`;
    ctx.fillRect(490, 1012, 380, 160);
    ctx.fillStyle = `${style.accent}12`;
    ctx.fillRect(490, 1192, 380, 160);
  }

  // 4. Top Accent Line & Edition Label
  ctx.fillStyle = style.accent;
  ctx.fillRect(140, 175, 110, 8);
  ctx.font = '600 26px "Plus Jakarta Sans", "PingFang SC", sans-serif';
  ctx.fillStyle = style.subColor;
  ctx.textAlign = 'left';
  ctx.fillText('KSOFT EDITION', 140, 232);

  // 5. Book Title
  const cleanTitle = (title || '未命名小说').trim();
  const titleFontSize = cleanTitle.length <= 5 ? 114 : cleanTitle.length <= 10 ? 88 : 68;
  ctx.font = `700 ${titleFontSize}px "Noto Serif SC", "Songti SC", serif`;
  ctx.fillStyle = style.titleColor;
  ctx.textAlign = 'left';

  const wrappedLines = wrapCanvasText(ctx, cleanTitle, KINDLE_COVER_WIDTH - 280);
  let y = 410;
  for (const line of wrappedLines) {
    ctx.fillText(line, 140, y);
    y += titleFontSize * 1.32;
  }

  // 6. Author Line
  const cleanAuthor = (author || '佚名').trim();
  ctx.font = '500 38px "Noto Serif SC", "PingFang SC", sans-serif';
  ctx.fillStyle = style.subColor;
  ctx.fillText(`${cleanAuthor}  著`, 140, Math.max(y + 42, 740));

  // 7. Bottom Footer Rule
  ctx.font = '500 24px "Plus Jakarta Sans", "PingFang SC", sans-serif';
  ctx.fillStyle = style.subColor;
  ctx.textAlign = 'center';
  ctx.fillText('Ksoft', KINDLE_COVER_WIDTH / 2, KINDLE_COVER_HEIGHT - 122);

  ctx.restore();
  return canvas.toDataURL('image/jpeg', 0.91);
}

/**
 * Normalizes any image (Blob / URL / dataUrl) into a strict Kindle-compliant CoverAsset:
 * - Full Cover: 1000 x 1600 baseline sRGB JPEG
 * - Thumbnail: 300 x 480 baseline sRGB JPEG (for MOBI/AZW3 EXTH 202)
 */
export async function normalizeImageToKindleCover(
  imageSrc: string,
  sourceLabel: string,
  originType: CoverAsset['originType']
): Promise<CoverAsset> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('封面图片解码失败'));
    el.src = imageSrc;
  });

  const renderScaled = (targetW: number, targetH: number, quality: number): string => {
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 初始化失败');

    // Fill warm-white base (eliminates alpha channel for Kindle JPEG compatibility)
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);

    // Center-crop ("cover") to exact 1:1.6 Kindle aspect ratio without distortion
    const srcRatio = img.naturalWidth / img.naturalHeight;
    const targetRatio = targetW / targetH;
    let drawW = targetW;
    let drawH = targetH;
    let offsetX = 0;
    let offsetY = 0;

    if (srcRatio > targetRatio) {
      drawH = targetH;
      drawW = targetH * srcRatio;
      offsetX = -(drawW - targetW) / 2;
    } else {
      drawW = targetW;
      drawH = targetW / srcRatio;
      offsetY = -(drawH - targetH) / 2;
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
    return canvas.toDataURL('image/jpeg', quality);
  };

  const fullDataUrl = renderScaled(KINDLE_COVER_WIDTH, KINDLE_COVER_HEIGHT, 0.9);
  const thumbDataUrl = renderScaled(KINDLE_THUMB_WIDTH, KINDLE_THUMB_HEIGHT, 0.84);

  return {
    dataUrl: fullDataUrl,
    jpegBytes: base64DataUrlToUint8Array(fullDataUrl),
    thumbBytes: base64DataUrlToUint8Array(thumbDataUrl),
    width: KINDLE_COVER_WIDTH,
    height: KINDLE_COVER_HEIGHT,
    sourceLabel,
    originType,
  };
}

/**
 * Decodes raw image bytes (e.g. embedded EPUB/MOBI cover), verifies minimum resolution,
 * and normalizes into a Kindle-compliant 1000x1600 JPEG + 300x480 thumbnail CoverAsset.
 * Returns null if decoding fails or image is below the requested minimum resolution.
 */
export async function normalizeImageBytesToKindleCover(
  bytes: Uint8Array,
  mime: string,
  sourceLabel: string,
  originType: CoverAsset['originType'],
  minWidth = 300,
  minHeight = 450
): Promise<CoverAsset | null> {
  if (!bytes || bytes.byteLength < 100) return null;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mime || 'image/jpeg' });
  const objectUrl = URL.createObjectURL(blob);

  try {
    const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => reject(new Error('内嵌封面解码失败'));
      img.src = objectUrl;
    });

    if (dims.w < minWidth || dims.h < minHeight) {
      return null;
    }

    return await normalizeImageToKindleCover(objectUrl, sourceLabel, originType);
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Generates a CoverAsset directly from one of the built-in editorial cover templates
 */
export function buildGeneratedCoverAsset(
  title: string,
  author: string,
  styleIndex = 0
): CoverAsset {
  const style = GENERATED_COVER_STYLES[styleIndex % GENERATED_COVER_STYLES.length];
  const fullDataUrl = renderEditorialCoverDataUrl(
    title,
    author,
    style,
    KINDLE_COVER_WIDTH,
    KINDLE_COVER_HEIGHT
  );
  const thumbDataUrl = renderEditorialCoverDataUrl(
    title,
    author,
    style,
    KINDLE_THUMB_WIDTH,
    KINDLE_THUMB_HEIGHT
  );

  return {
    dataUrl: fullDataUrl,
    jpegBytes: base64DataUrlToUint8Array(fullDataUrl),
    thumbBytes: base64DataUrlToUint8Array(thumbDataUrl),
    width: KINDLE_COVER_WIDTH,
    height: KINDLE_COVER_HEIGHT,
    sourceLabel: `本地排版 · ${style.name}`,
    originType: 'generated',
  };
}

/**
 * Searches online book cover databases via backend /api/covers/search AND blends high-res studio cover options
 */
export async function searchCoverCandidates(
  title: string,
  author: string
): Promise<{ candidates: CoverCandidate[]; onlineCount: number; error?: string }> {
  const cleanTitle = title.trim();
  const cleanAuthor = author.trim();

  // Always build 4 bespoke editorial publishing cover candidates for the novel title
  const generatedCandidates: CoverCandidate[] = GENERATED_COVER_STYLES.map((style, idx) => ({
    id: `gen-${style.id}`,
    title: cleanTitle || '未命名小说',
    author: cleanAuthor || '佚名',
    source: `本地排版 · ${style.name}`,
    previewUrl: renderEditorialCoverDataUrl(cleanTitle, cleanAuthor, style, 360, 576),
    originType: 'generated',
    score: 15 - idx,
    stylePresetId: style.id,
  }));

  if (!cleanTitle) {
    return { candidates: generatedCandidates, onlineCount: 0 };
  }

  try {
    const params = new URLSearchParams({ title: cleanTitle });
    if (cleanAuthor && cleanAuthor !== '佚名') {
      params.set('author', cleanAuthor);
    }

    const res = await fetch(`/api/covers/search?${params.toString()}`);
    if (!res.ok) {
      return {
        candidates: generatedCandidates,
        onlineCount: 0,
        error: '在线书库暂不可用，已加载本地排版封面',
      };
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        id: string;
        title: string;
        author: string;
        source: string;
        proxyUrl: string;
        score: number;
        publisher?: string;
      }>;
    };

    const onlineCandidates: CoverCandidate[] = (data.candidates || []).map((item) => ({
      id: item.id,
      title: item.title,
      author: item.author,
      source: item.source,
      previewUrl: item.proxyUrl,
      originType: 'online',
      score: item.score,
      publisher: item.publisher,
    }));

    return {
      candidates: [...onlineCandidates, ...generatedCandidates],
      onlineCount: onlineCandidates.length,
    };
  } catch {
    return {
      candidates: generatedCandidates,
      onlineCount: 0,
      error: '联网搜索失败，已加载本地排版封面',
    };
  }
}

/**
 * Resolves a chosen CoverCandidate into a full Kindle-spec CoverAsset
 */
export async function resolveCandidateToKindleCover(
  candidate: CoverCandidate,
  bookTitle: string,
  bookAuthor: string
): Promise<CoverAsset> {
  if (candidate.originType === 'generated') {
    const idx = GENERATED_COVER_STYLES.findIndex((s) => s.id === candidate.stylePresetId);
    return buildGeneratedCoverAsset(bookTitle, bookAuthor, idx >= 0 ? idx : 0);
  }

  return await normalizeImageToKindleCover(
    candidate.previewUrl,
    `${candidate.source} · ${candidate.title}`,
    'online'
  );
}
