import { Document } from '../types';
import { readJson, writeJson, STORAGE_KEYS } from './storageUtils';
import { dropboxManager, DropboxFile } from './dropboxUtils';

export interface StorageFile {
  name: string;
  path: string;
  title: string;
  content: string;
  isFolder: boolean;
  modifiedAt: number;
}

export type StorageMode = 'local' | 'dropbox';

const DROPBOX_APP_FOLDER = '/write0';
const MARKDOWN_EXTENSIONS = ['.md', '.markdown', '.txt'];

export class StorageAdapter {
  private mode: StorageMode = 'local';

  constructor(initialMode: StorageMode = 'local') {
    this.mode = initialMode;
  }

  setMode(mode: StorageMode) {
    this.mode = mode;
  }

  getMode(): StorageMode {
    return this.mode;
  }

  private isMarkdownFile(path: string): boolean {
    return MARKDOWN_EXTENSIONS.some((ext) => path.toLowerCase().endsWith(ext));
  }

  private getFileTitle(path: string): string {
    const name = path.split('/').pop() || 'Untitled';
    return name.replace(/\.(md|markdown|txt)$/i, '');
  }

  async listFiles(path?: string): Promise<StorageFile[]> {
    if (this.mode === 'local') {
      return this.listLocalFiles();
    } else {
      return this.listDropboxFiles(path);
    }
  }

  private listLocalFiles(): StorageFile[] {
    const docs = readJson<Document[]>(STORAGE_KEYS.documents, []);
    return docs.map((doc) => ({
      name: doc.title,
      path: doc.id,
      title: doc.title,
      content: doc.content,
      isFolder: false,
      modifiedAt: doc.updatedAt,
    }));
  }

  private async listDropboxFiles(path: string = DROPBOX_APP_FOLDER): Promise<StorageFile[]> {
    const files = await dropboxManager.listFiles(path);
    return files.map((file) => ({
      name: file.name,
      path: file.path,
      title: this.getFileTitle(file.name),
      content: '',
      isFolder: file.isFolder,
      modifiedAt: file.modifiedAt,
    }));
  }

  async openFile(path: string): Promise<StorageFile | null> {
    if (this.mode === 'local') {
      const docs = readJson<Document[]>(STORAGE_KEYS.documents, []);
      const doc = docs.find((d) => d.id === path);
      if (!doc) return null;

      return {
        name: doc.title,
        path: doc.id,
        title: doc.title,
        content: doc.content,
        isFolder: false,
        modifiedAt: doc.updatedAt,
      };
    } else {
      const content = await dropboxManager.readFile(path);
      return {
        name: path.split('/').pop() || 'Untitled',
        path,
        title: this.getFileTitle(path),
        content,
        isFolder: false,
        modifiedAt: Date.now(),
      };
    }
  }

  async saveFile(title: string, content: string, path?: string): Promise<string> {
    if (this.mode === 'local') {
      // This is handled by App.tsx directly
      throw new Error('Use App.tsx directly for local storage');
    } else {
      const fileName = title.replace(/[^a-z0-9]/gi, '_').toLowerCase() || 'untitled';
      const filePath = `${DROPBOX_APP_FOLDER}/${path || fileName}_${Date.now()}.md`;
      await dropboxManager.writeFile(filePath, content);
      return filePath;
    }
  }

  async updateFile(path: string, content: string): Promise<void> {
    if (this.mode === 'local') {
      throw new Error('Use App.tsx directly for local storage');
    } else {
      await dropboxManager.writeFile(path, content, true);
    }
  }

  async deleteFile(path: string): Promise<void> {
    if (this.mode === 'local') {
      throw new Error('Use App.tsx directly for local storage');
    } else {
      await dropboxManager.deleteFile(path);
    }
  }

  isAuthenticated(): boolean {
    return this.mode === 'dropbox' ? dropboxManager.isAuthenticated() : true;
  }
}

export const storageAdapter = new StorageAdapter();
