import React, { useEffect, useState } from 'react';
import { Loader, ChevronRight, File, Folder, AlertCircle } from 'lucide-react';
import { dropboxManager, DropboxFile } from '../utils/dropboxUtils';

interface DropboxFileBrowserProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectFile: (file: DropboxFile) => void;
}

export const DropboxFileBrowser: React.FC<DropboxFileBrowserProps> = ({
  isOpen,
  onClose,
  onSelectFile,
}) => {
  const [files, setFiles] = useState<DropboxFile[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentPath, setCurrentPath] = useState('');
  const [pathStack, setPathStack] = useState<string[]>(['']);

  useEffect(() => {
    if (isOpen) {
      loadFiles();
    }
  }, [isOpen, currentPath]);

  const loadFiles = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const fileList = await dropboxManager.listFiles(currentPath);
      const filtered = fileList.filter((f) => {
        if (f.isFolder) return true;
        return f.name.match(/\.(md|markdown|txt)$/i);
      });
      setFiles(filtered.sort((a, b) => {
        if (a.isFolder === b.isFolder) return a.name.localeCompare(b.name);
        return a.isFolder ? -1 : 1;
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load files');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectFolder = (file: DropboxFile) => {
    setCurrentPath(file.path);
    setPathStack([...pathStack, file.path]);
  };

  const handleBack = () => {
    if (pathStack.length > 1) {
      const newStack = pathStack.slice(0, -1);
      setPathStack(newStack);
      setCurrentPath(newStack[newStack.length - 1]);
    }
  };

  const handleSelectFile = (file: DropboxFile) => {
    onSelectFile(file);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl p-6 w-full max-w-md max-h-96 flex flex-col">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">Open from Dropbox</h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 text-2xl leading-none"
          >
            ×
          </button>
        </div>

        {/* Breadcrumb */}
        <div className="flex items-center gap-2 mb-4 text-sm text-gray-600 dark:text-gray-400 px-2">
          <span>📁</span>
          <span className="truncate">{currentPath}</span>
        </div>

        {/* File List */}
        <div className="flex-1 overflow-y-auto mb-4 border border-gray-200 dark:border-gray-700 rounded-lg">
          {isLoading && (
            <div className="flex items-center justify-center py-8">
              <Loader className="animate-spin text-blue-600" size={24} />
            </div>
          )}

          {error && (
            <div className="flex items-center gap-3 p-4 text-red-600 dark:text-red-400">
              <AlertCircle size={20} />
              <span>{error}</span>
            </div>
          )}

          {!isLoading && !error && files.length === 0 && (
            <div className="flex items-center justify-center py-8 text-gray-400">
              <p>No files or folders found</p>
            </div>
          )}

          {!isLoading &&
            !error &&
            files.map((file) => (
              <button
                key={file.path}
                onClick={() => (file.isFolder ? handleSelectFolder(file) : handleSelectFile(file))}
                className="w-full flex items-center gap-3 px-4 py-2 text-left hover:bg-gray-100 dark:hover:bg-gray-800 border-b border-gray-100 dark:border-gray-800 last:border-b-0 transition-colors"
              >
                {file.isFolder ? (
                  <>
                    <Folder size={18} className="text-blue-500 flex-shrink-0" />
                    <span className="flex-1 truncate text-gray-900 dark:text-gray-100 font-medium">
                      {file.name}
                    </span>
                    <ChevronRight size={18} className="text-gray-400 flex-shrink-0" />
                  </>
                ) : (
                  <>
                    <File size={18} className="text-gray-400 flex-shrink-0" />
                    <span className="flex-1 truncate text-gray-900 dark:text-gray-100">
                      {file.name}
                    </span>
                  </>
                )}
              </button>
            ))}
        </div>

        {/* Actions */}
        <div className="flex gap-2">
          {pathStack.length > 1 && (
            <button
              onClick={handleBack}
              className="px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-900 dark:text-white rounded-lg font-medium hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
            >
              Back
            </button>
          )}
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 bg-gray-900 dark:bg-white text-white dark:text-gray-900 rounded-lg font-medium hover:opacity-90 transition-opacity"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
