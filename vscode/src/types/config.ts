/**
 * Configuration options for different components
 */

export interface DaemonManagerConfig {
  port: number;
  outputChannel?: any; // vscode.OutputChannel
  showLogs?: boolean;
  extensionPath: string;
}

export interface FileWatcherConfig {
  daemonManager: any; // DaemonProcessManager
  outputChannel?: any; // vscode.OutputChannel
  config: any; // vscode.WorkspaceConfiguration (typed as any to avoid strict check issues)
}

export interface CommandHandlerConfig {
  daemonManager: any; // DaemonProcessManager
  fileWatcher: any; // FileWatcher
  outputChannel?: any; // vscode.OutputChannel
  statusBar: any; // vscode.StatusBarItem
}

export interface DaemonProcessOptions {
  cwd?: string;
  env?: Record<string, string>;
}

