export type ZLibAuthMode = 'credentials' | 'cookie';

export type ZLibErrorCode =
  | 'CLOUDFLARE_CHALLENGE'
  | 'AUTH_INVALID'
  | 'QUOTA_EXCEEDED'
  | 'MIRROR_UNREACHABLE'
  | 'INVALID_MIRROR'
  | 'FILE_TOO_LARGE'
  | 'UPSTREAM_ERROR';

export interface ZLibSession {
  mirrorOrigin: string;
  userId: string;
  userKey: string;
  emailMasked?: string;
  userName?: string;
  downloadsToday?: number;
  dailyLimit?: number;
  verifiedAt: number;
}

export interface ZLibBook {
  id: string;
  hash: string;
  title: string;
  author: string;
  publisher?: string;
  year?: string;
  language?: string;
  extension: string;
  filesizeString?: string;
  filesize?: number;
  pages?: string;
  coverUrl?: string;
  coverProxyUrl?: string;
}

export interface ZLibSearchResponse {
  books: ZLibBook[];
  page: number;
  totalPages?: number;
  totalCount?: number;
}

export type ZLibImportStage = 'downloading' | 'parsing' | 'done' | 'error';
