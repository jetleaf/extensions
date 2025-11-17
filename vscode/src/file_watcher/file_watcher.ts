import * as vscode from 'vscode';
import { DaemonProcessManager } from '../daemon/daemon_process_manager';
import { FileChangeMessage } from '../types/messages';
import { FileWatcherConfig } from '../types/config';

/**
 * Manages file watching and sends change notifications to the daemon
 */
export class FileWatcher implements vscode.Disposable {
  private config: FileWatcherConfig;
  private watchers: vscode.FileSystemWatcher[] = [];
  private debounceTimers: Map<string, NodeJS.Timeout> = new Map();
  private debounceDelay: number = 300; // ms

  constructor(config: FileWatcherConfig) {
    this.config = config;
  }

  /**
   * Start watching for file changes
   */
  async start(): Promise<void> {
    const config = this.config.config as any;
    const excludePatterns = config.get('excludePatterns', []) as string[];

    // Create watcher for Dart files
    const dartWatcher = vscode.workspace.createFileSystemWatcher('**/*.dart', false, false, false);
    this.watchers.push(dartWatcher);

    dartWatcher.onDidCreate((uri) => this.onFileChange(uri, 'created'));
    dartWatcher.onDidChange((uri) => this.onFileChange(uri, 'modified'));
    dartWatcher.onDidDelete((uri) => this.onFileChange(uri, 'deleted'));

    // Create watchers for YAML files (pubspec, config)
    const yamlWatcher = vscode.workspace.createFileSystemWatcher('**/*.yaml', false, false, false);
    this.watchers.push(yamlWatcher);

    yamlWatcher.onDidCreate((uri) => this.onFileChange(uri, 'created'));
    yamlWatcher.onDidChange((uri) => this.onFileChange(uri, 'modified'));
    yamlWatcher.onDidDelete((uri) => this.onFileChange(uri, 'deleted'));

    // Create watchers for JSON files
    const jsonWatcher = vscode.workspace.createFileSystemWatcher('**/*.json', false, false, false);
    this.watchers.push(jsonWatcher);

    jsonWatcher.onDidChange((uri) => this.onFileChange(uri, 'modified'));
  }

  /**
   * Stop watching for file changes
   */
  async stop(): Promise<void> {
    for (const watcher of this.watchers) {
      watcher.dispose();
    }
    this.watchers = [];

    // Clear any pending debounce timers
    for (const timer of this.debounceTimers.values()) {
      clearTimeout(timer);
    }
    this.debounceTimers.clear();
  }

  /**
   * Handle file change event
   */
  private onFileChange(
    uri: vscode.Uri,
    changeType: 'created' | 'modified' | 'deleted'
  ): void {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders) {
      return;
    }

    // Get relative path
    const workspaceRoot = workspaceFolders[0].uri.fsPath;
    const filePath = uri.fsPath;
    const relativePath = filePath.replace(workspaceRoot + '/', '');

    // Check if file should be excluded
    if (this.isExcluded(relativePath)) {
      return;
    }

    // Debounce rapid changes
    const key = filePath;
    if (this.debounceTimers.has(key)) {
      clearTimeout(this.debounceTimers.get(key)!);
    }

    const timer = setTimeout(() => {
      this.debounceTimers.delete(key);
      this.sendFileChangeNotification(relativePath, changeType);
    }, this.debounceDelay);

    this.debounceTimers.set(key, timer);
  }

  /**
   * Check if file should be excluded from watching
   */
  private isExcluded(relativePath: string): boolean {
    const config = this.config.config as any;
    const excludePatterns = config.get('excludePatterns', []) as string[];

    for (const pattern of excludePatterns) {
      if (this.matchesPattern(relativePath, pattern)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Simple pattern matching (glob-like)
   */
  private matchesPattern(path: string, pattern: string): boolean {
    // Simple glob matching
    const regexPattern = pattern
      .replace(/\./g, '\\.')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.');
    const regex = new RegExp(`^${regexPattern}$`);
    return regex.test(path);
  }

  /**
   * Send file change notification to daemon
   */
  private sendFileChangeNotification(
    path: string,
    changeType: 'created' | 'modified' | 'deleted'
  ): void {
    try {
      const config = this.config.config as any;
      const shouldRefresh = config.get('autoRefreshOnChange', true) as boolean;

      if (shouldRefresh) {
        const message: FileChangeMessage = {
          type: 'file_changed',
          path,
          changeType,
        };

        this.config.daemonManager.sendMessage(message);
        this.config.outputChannel?.appendLine(
          `[FileWatcher] Change detected: ${changeType} - ${path}`
        );
      }
    } catch (error) {
      this.config.outputChannel?.appendLine(
        `[FileWatcher] Error sending notification: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    }
  }

  /**
   * Dispose resources
   */
  dispose(): void {
    this.stop().catch(() => {
      // Ignored
    });
  }
}
