import { Dropbox } from 'dropbox';

const CLIENT_ID = import.meta.env.VITE_DROPBOX_CLIENT_ID;
const REDIRECT_URI = `${window.location.origin}/auth`;
const STORAGE_KEY_ACCESS_TOKEN = 'write0_dropbox_token';
const STORAGE_KEY_REFRESH_TOKEN = 'write0_dropbox_refresh';

export interface DropboxFile {
  name: string;
  path: string;
  isFolder: boolean;
  modifiedAt: number;
}

interface DropboxEntry {
  '.tag': 'file' | 'folder';
  name: string;
  path_display?: string;
  path?: string;
  server_modified?: string;
}

interface DropboxFileResponse {
  fileBlob?: Blob;
}

export interface DropboxAuthResult {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number;
}

export class DropboxManager {
  private dbx: Dropbox | null = null;
  private accessToken: string | null = null;

  constructor() {
    this.accessToken = localStorage.getItem(STORAGE_KEY_ACCESS_TOKEN);
    if (this.accessToken) {
      try {
        this.dbx = new Dropbox({ accessToken: this.accessToken });
      } catch (error) {
        console.warn('Failed to initialize Dropbox:', error);
      }
    }
  }

  isAuthenticated(): boolean {
    return this.accessToken !== null;
  }

  async getAuthorizationUrl(): Promise<string> {
    const codeChallenge = await this.generateCodeChallenge();
    sessionStorage.setItem('write0_pkce_verifier', codeChallenge.verifier);

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: CLIENT_ID,
      redirect_uri: REDIRECT_URI,
      code_challenge: codeChallenge.challenge,
      code_challenge_method: 'S256',
      token_access_type: 'offline',
    });

    return `https://www.dropbox.com/oauth2/authorize?${params.toString()}`;
  }

  private async generateCodeChallenge(): Promise<{ verifier: string; challenge: string }> {
    const array = new Uint8Array(32);
    crypto.getRandomValues(array);
    const verifier = this.base64UrlEncode(array);

    const encoder = new TextEncoder();
    const data = encoder.encode(verifier);
    const hash = await crypto.subtle.digest('SHA-256', data);

    return {
      verifier,
      challenge: this.base64UrlEncode(new Uint8Array(hash)),
    };
  }

  private base64UrlEncode(buffer: Uint8Array): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    let result = '';
    let i = 0;

    while (i < buffer.length) {
      const b1 = buffer[i++];
      const b2 = i < buffer.length ? buffer[i++] : 0;
      const b3 = i < buffer.length ? buffer[i++] : 0;

      const bitmap = (b1 << 16) | (b2 << 8) | b3;
      result += chars.charAt((bitmap >> 18) & 63);
      result += chars.charAt((bitmap >> 12) & 63);
      if (i - 1 < buffer.length) {
        result += chars.charAt((bitmap >> 6) & 63);
      }
      if (i < buffer.length) {
        result += chars.charAt(bitmap & 63);
      }
    }

    return result;
  }

  async exchangeCodeForToken(code: string): Promise<DropboxAuthResult> {
    const verifier = sessionStorage.getItem('write0_pkce_verifier');
    if (!verifier) throw new Error('PKCE verifier not found');

    const params = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: CLIENT_ID,
      code_verifier: verifier,
      redirect_uri: REDIRECT_URI,
    });

    const response = await fetch('https://api.dropboxapi.com/oauth2/token', {
      method: 'POST',
      body: params,
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error_description || 'Failed to exchange code for token');
    }

    const data = await response.json();
    const result: DropboxAuthResult = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || null,
      expiresAt: Date.now() + data.expires_in * 1000,
    };

    localStorage.setItem(STORAGE_KEY_ACCESS_TOKEN, result.accessToken);
    if (result.refreshToken) {
      localStorage.setItem(STORAGE_KEY_REFRESH_TOKEN, result.refreshToken);
    }

    this.accessToken = result.accessToken;
    try {
      this.dbx = new Dropbox({ accessToken: this.accessToken });
    } catch (error) {
      console.warn('Failed to initialize Dropbox:', error);
    }

    sessionStorage.removeItem('write0_pkce_verifier');

    return result;
  }

  async logout(): Promise<void> {
    if (this.dbx) {
      try {
        await this.dbx.authTokenRevoke();
      } catch (error) {
        console.warn('Failed to revoke token:', error);
      }
    }

    localStorage.removeItem(STORAGE_KEY_ACCESS_TOKEN);
    localStorage.removeItem(STORAGE_KEY_REFRESH_TOKEN);
    this.accessToken = null;
    this.dbx = null;
  }

  async listFiles(path: string = ''): Promise<DropboxFile[]> {
    if (!this.dbx) throw new Error('Not authenticated with Dropbox');

    try {
      const response = await this.dbx.filesListFolder({ path: path || '' });
      return response.result.entries
        .filter((entry) => entry['.tag'] === 'file' || entry['.tag'] === 'folder')
        .map((entry: DropboxEntry) => ({
          name: entry.name || '',
          path: entry.path_display || entry.path || '',
          isFolder: entry['.tag'] === 'folder',
          modifiedAt: entry.server_modified ? new Date(entry.server_modified).getTime() : Date.now(),
        }));
    } catch (error) {
      console.error('Failed to list files:', error);
      throw error;
    }
  }

  async readFile(path: string): Promise<string> {
    if (!this.dbx) throw new Error('Not authenticated with Dropbox');

    try {
      const response = await this.dbx.filesDownload({ path });
      const file = response.result as DropboxFileResponse;
      if (file.fileBlob) {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsText(file.fileBlob);
        });
      }
      return '';
    } catch (error) {
      console.error('Failed to read file:', error);
      throw error;
    }
  }

  async writeFile(path: string, content: string, overwrite: boolean = true): Promise<void> {
    if (!this.dbx) throw new Error('Not authenticated with Dropbox');

    // Ensure path starts with /
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;

    try {
      await this.dbx.filesUpload({
        path: normalizedPath,
        contents: content,
        mode: overwrite ? { '.tag': 'overwrite' as const } : { '.tag': 'add' as const },
      });
    } catch (error) {
      console.error('Failed to write file:', error);
      throw error;
    }
  }

  async deleteFile(path: string): Promise<void> {
    if (!this.dbx) throw new Error('Not authenticated with Dropbox');

    try {
      await this.dbx.filesDeleteV2({ path });
    } catch (error) {
      console.error('Failed to delete file:', error);
      throw error;
    }
  }
}

export const dropboxManager = new DropboxManager();
