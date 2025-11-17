import * as vscode from 'vscode';
import { DaemonProcessManager } from '../daemon/daemon_process_manager';
import { FileWatcher } from '../file_watcher/file_watcher';
import { CommandHandlerConfig } from '../types/config';
import { RuntimeInfoResponse, AnyDaemonMessage } from '../types/messages';
import { RuntimePanel } from '../views/runtimePanel';

/**
 * Handles VS Code commands and forwards them to the daemon
 */
export class CommandHandler implements vscode.Disposable {
  private config: CommandHandlerConfig;
  private isRunning: boolean = false;
  private _context?: vscode.ExtensionContext;

  constructor(config: CommandHandlerConfig) {
    this.config = config;
  }

  /**
   * Register all commands
   */
  registerCommands(context: vscode.ExtensionContext): void {
    this._context = context;
    context.subscriptions.push(
      vscode.commands.registerCommand('jetleaf.runApp', () => this.runApp()),
      vscode.commands.registerCommand('jetleaf.stopApp', () => this.stopApp()),
      vscode.commands.registerCommand('jetleaf.refreshApp', () => this.refreshApp()),
      vscode.commands.registerCommand('jetleaf.hotReload', () => this.hotReload()),
  vscode.commands.registerCommand('jetleaf.showRuntimeInfo', () => this.showRuntimeInfo()),
      vscode.commands.registerCommand('jetleaf.toggleDaemonLogs', () => this.toggleDaemonLogs())
    );
  }

  /**
   * Run the application
   */
  private async runApp(): Promise<void> {
    try {
      this.config.outputChannel?.appendLine('[Commands] Running application...');

      if (this.isRunning) {
        vscode.window.showWarningMessage('Application is already running');
        return;
      }

      const response = await this.config.daemonManager.sendMessageAndWait(
        { type: 'command', command: 'run' },
        10000
      );

      this.isRunning = true;
      this.config.outputChannel?.appendLine('[Commands] Application started');
      vscode.window.showInformationMessage('🍃 Application running');

    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.config.outputChannel?.appendLine(`[Commands] Run failed: ${message}`);
      vscode.window.showErrorMessage(`Failed to run application: ${message}`);
    }
  }

  /**
   * Stop the application
   */
  private async stopApp(): Promise<void> {
    try {
      this.config.outputChannel?.appendLine('[Commands] Stopping application...');

      if (!this.isRunning) {
        vscode.window.showWarningMessage('Application is not running');
        return;
      }

      const response = await this.config.daemonManager.sendMessageAndWait(
        { type: 'command', command: 'stop' },
        5000
      );

      this.isRunning = false;
      this.config.outputChannel?.appendLine('[Commands] Application stopped');
      vscode.window.showInformationMessage('Application stopped');

    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.config.outputChannel?.appendLine(`[Commands] Stop failed: ${message}`);
      vscode.window.showErrorMessage(`Failed to stop application: ${message}`);
    }
  }

  /**
   * Refresh runtime metadata
   */
  private async refreshApp(): Promise<void> {
    try {
      this.config.outputChannel?.appendLine('[Commands] Refreshing runtime...');

      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: 'JetLeaf: Refreshing runtime metadata...',
          cancellable: false,
        },
        async () => {
          const response = await this.config.daemonManager.sendMessageAndWait(
            { type: 'command', command: 'refresh' },
            30000
          );

          this.config.outputChannel?.appendLine('[Commands] Runtime refreshed');
          vscode.window.showInformationMessage('🔄 Runtime metadata refreshed');
        }
      );

    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.config.outputChannel?.appendLine(`[Commands] Refresh failed: ${message}`);
      vscode.window.showErrorMessage(`Failed to refresh runtime: ${message}`);
    }
  }

  /**
   * Hot reload the application
   */
  private async hotReload(): Promise<void> {
    try {
      this.config.outputChannel?.appendLine('[Commands] Hot reloading...');

      if (!this.isRunning) {
        vscode.window.showWarningMessage('Application is not running');
        return;
      }

      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: 'JetLeaf: Hot reloading...',
          cancellable: false,
        },
        async () => {
          const response = await this.config.daemonManager.sendMessageAndWait(
            { type: 'command', command: 'hot_reload' },
            10000
          );

          this.config.outputChannel?.appendLine('[Commands] Hot reload successful');
          vscode.window.showInformationMessage('⚡ Hot reload successful');
        }
      );

    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.config.outputChannel?.appendLine(`[Commands] Hot reload failed: ${message}`);
      vscode.window.showErrorMessage(`Hot reload failed: ${message}`);
    }
  }

  /**
   * Show runtime information
   */
  private async showRuntimeInfo(): Promise<void> {
    try {
      // If we have the extension context available, open the runtime webview panel.
      if (this._context) {
        RuntimePanel.createOrShow(this._context.extensionUri);
        return;
      }

      // Fallback to asking the daemon for runtime info
      const response = (await this.config.daemonManager.sendMessageAndWait(
        { type: 'get_runtime_info' },
        5000
      )) as RuntimeInfoResponse;

      if (response.type === 'runtime_info') {
        const info = response.data;
        const message = `JetLeaf Runtime Information: Classes: ${info.classesCount}, Libraries: ${info.librariesCount}, Packages: ${info.packagesCount}`;
        vscode.window.showInformationMessage(message);
        this.config.outputChannel?.appendLine(`[Commands] Runtime info: ${message}`);
      }

    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.config.outputChannel?.appendLine(`[Commands] Failed to get runtime info: ${message}`);
      vscode.window.showErrorMessage(`Failed to get runtime information: ${message}`);
    }
  }

  /**
   * Toggle daemon logs visibility
   */
  private toggleDaemonLogs(): void {
    const config = vscode.workspace.getConfiguration('jetleaf');
    const currentValue = config.get<boolean>('showDaemonLogs', false);
    config.update('showDaemonLogs', !currentValue, vscode.ConfigurationTarget.Global);

    vscode.window.showInformationMessage(
      `Daemon logs ${!currentValue ? 'enabled' : 'disabled'}`
    );
  }

  /**
   * Dispose resources
   */
  dispose(): void {
    // Cleanup if needed
  }
}
