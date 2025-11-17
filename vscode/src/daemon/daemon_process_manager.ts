import * as vscode from 'vscode';
import * as cp from 'child_process';
import * as path from 'path';
import * as os from 'os';
import { DaemonMessage, AnyDaemonMessage } from '../types/messages';
import { DaemonManagerConfig } from '../types/config';

/**
 * Manages the lifecycle and communication with the Dart daemon process
 */
export class DaemonProcessManager implements vscode.Disposable {
  private process: cp.ChildProcess | undefined;
  private config: DaemonManagerConfig;
  private outputChannel: vscode.OutputChannel | undefined;
  private statusCallbacks: Array<(status: string) => void> = [];
  private errorCallbacks: Array<(error: string) => void> = [];
  private messageCallbacks: Map<string, (message: AnyDaemonMessage) => void> = new Map();
  private messageListeners: Array<(message: AnyDaemonMessage) => void> = [];
  private messageBuffer: string = '';
  private daemonBinaryPath: string;
  
  /**
   * Whether the daemon process is currently running
   */
  get isRunning(): boolean {
    return !!this.process;
  }

  constructor(config: DaemonManagerConfig) {
    this.config = config;
    this.outputChannel = config.outputChannel;
    this.daemonBinaryPath = this.resolveDaemonBinary();
  }

  /**
   * Resolve the path to the daemon binary
   */
  private resolveDaemonBinary(): string {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders) {
      throw new Error('No workspace folder found');
    }

    // Try to find dart executable
    const isDarwin = process.platform === 'darwin';
    const isWindows = process.platform === 'win32';

    // First check if dart is in PATH
    return 'dart';
  }

  /**
   * Start the daemon process
   */
  async start(): Promise<boolean> {
    try {
      this.log('Starting JetLeaf daemon...');
      this.emitStatus('loading');

      const workspaceFolders = vscode.workspace.workspaceFolders;
      if (!workspaceFolders || workspaceFolders.length === 0) {
        throw new Error('No workspace folder found');
      }

      const workspaceRoot = workspaceFolders[0].uri.fsPath;
      const daemonScriptPath = await this.findDaemonScript(workspaceRoot);

      if (!daemonScriptPath) {
        this.log('Daemon script not found in workspace');

        // Try user-configured fallback
        const userConfig = vscode.workspace.getConfiguration('jetleaf');
        const enableFallback = userConfig.get<boolean>('enableDaemonFallback', false);
        const fallbackPath = userConfig.get<string>('daemonFallbackPath', '');

        if (enableFallback && fallbackPath) {
          try {
            // Verify fallback file exists
            await vscode.workspace.fs.stat(vscode.Uri.file(fallbackPath));
            this.log(`Using configured fallback daemon at ${fallbackPath}`);
            // Use the configured fallback
            // Note: keep daemonScriptPath variable for later spawn args
            // @ts-ignore - assign for spawn
            (daemonScriptPath as any) = fallbackPath;
          } catch {
            this.log(`Configured fallback not found at ${fallbackPath}`);
          }
        }

        // If no user fallback, try bundled daemon inside extension
        if (!daemonScriptPath) {
          const bundled = path.join(this.config.extensionPath, 'jetleaf_daemon', 'bin', 'jetleaf_daemon.dart');
          try {
            await vscode.workspace.fs.stat(vscode.Uri.file(bundled));
            this.log(`Using bundled daemon at ${bundled}`);
            // @ts-ignore
            (daemonScriptPath as any) = bundled;
          } catch {
            this.log('No bundled daemon found in extension');
          }
        }

        if (!daemonScriptPath) {
          this.log('Daemon script not found, will not start workspace daemon');
          return false;
        }
      }

      // Start the Dart daemon process
      this.process = cp.spawn(
        this.daemonBinaryPath,
        ['run', daemonScriptPath, '--port', this.config.port.toString()],
        {
          cwd: workspaceRoot,
          stdio: ['pipe', 'pipe', 'pipe'],
          detached: false,
        }
      );

      if (!this.process.stdin || !this.process.stdout) {
        throw new Error('Failed to create process streams');
      }

      // Handle process output
      this.process.stdout.on('data', (data) => {
        this.handleDaemonOutput(data.toString());
      });

      this.process.stderr?.on('data', (data) => {
        const message = data.toString();
        this.log(`Daemon stderr: ${message}`);
        this.emitError(message);
      });

      this.process.on('exit', (code, signal) => {
        this.log(`Daemon process exited with code ${code}, signal ${signal}`);
        this.process = undefined;
        this.emitStatus('stopped');
        this.emitError(`Daemon exited unexpectedly with code ${code}`);
      });

      this.process.on('error', (error) => {
        this.log(`Daemon process error: ${error.message}`);
        this.emitError(`Daemon error: ${error.message}`);
      });

      // Wait for daemon to be ready
  // Wait for the process to be spawned and become responsive to pings
  await this.waitForReady(5000);
  this.log('Daemon process started (waiting for runtime initialization)');
  // mark as running; the daemon will emit a 'daemon_ready' message after it
  // completes its runtime scan. The extension should wait for the 'ready'
  // status emitted when preloadRuntime finishes.
  this.emitStatus('running');
      return true;

    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.log(`Failed to start daemon: ${message}`);
      this.emitError(message);
      return false;
    }
  }

  /**
   * Stop the daemon process
   */
  async stop(): Promise<void> {
    if (!this.process) {
      return;
    }

    this.log('Stopping daemon...');
    this.emitStatus('stopped');

    return new Promise((resolve) => {
      if (!this.process) {
        resolve();
        return;
      }

      const timeout = setTimeout(() => {
        if (this.process) {
          this.process.kill('SIGKILL');
        }
        resolve();
      }, 5000);

      this.process.on('exit', () => {
        clearTimeout(timeout);
        resolve();
      });

      // Send graceful shutdown signal
      try {
        this.sendMessage({
          type: 'shutdown',
        });
      } catch (e) {
        // Ignored
      }

      // Force kill after 2 seconds if still running
      setTimeout(() => {
        if (this.process) {
          this.process.kill('SIGTERM');
        }
      }, 2000);
    });
  }

  /**
   * Send a message to the daemon
   */
  sendMessage(message: DaemonMessage): void {
    if (!this.process || !this.process.stdin) {
      throw new Error('Daemon process not running');
    }

    const json = JSON.stringify(message) + '\n';
    this.log(`Sending to daemon: ${message.type}`);
    this.process.stdin.write(json);
  }

  /**
   * Send a message and wait for a response
   */
  async sendMessageAndWait(
    message: DaemonMessage,
    timeout: number = 5000
  ): Promise<AnyDaemonMessage> {
    const id = `msg_${Date.now()}_${Math.random()}`;
    message.id = id;

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.messageCallbacks.delete(id);
        reject(new Error(`Message timeout: ${message.type}`));
      }, timeout);

      this.messageCallbacks.set(id, (response) => {
        clearTimeout(timer);
        this.messageCallbacks.delete(id);
        resolve(response);
      });

      try {
        this.sendMessage(message);
      } catch (error) {
        clearTimeout(timer);
        this.messageCallbacks.delete(id);
        reject(error);
      }
    });
  }

  /**
   * Handle output from daemon
   */
  private handleDaemonOutput(data: string): void {
    this.messageBuffer += data;

    // Process complete messages (separated by newline)
    const lines = this.messageBuffer.split('\n');
    this.messageBuffer = lines.pop() || ''; // Keep incomplete line

    for (const line of lines) {
      if (!line.trim()) {
        continue;
      }

      try {
        const message = JSON.parse(line) as AnyDaemonMessage;
        this.handleMessage(message);
      } catch (error) {
        // If the line does not look like JSON, treat it as a plain log
        // message emitted by the daemon (scanner output, progress, etc.).
        const trimmed = line.trim();
        this.log(trimmed);
      }
    }
  }

  /**
   * Handle a message from daemon
   */
  private handleMessage(message: AnyDaemonMessage): void {
    this.log(`Received from daemon: ${message.type}`);

    // Check if this is a response to a pending message
    if (message.id && this.messageCallbacks.has(message.id)) {
      const callback = this.messageCallbacks.get(message.id)!;
      callback(message);
      return;
    }

    // Handle daemon ready signal - trigger runtime pre-loading
    if (message.type === 'daemon_ready') {
      this.log('Daemon is ready, starting runtime initialization...');
      this.emitStatus('initializing');
      this.preloadRuntime().catch((error) => {
        this.log(`Failed to preload runtime: ${error instanceof Error ? error.message : String(error)}`);
      });
    }

    // Handle status messages
    if (message.type === 'status') {
      const statusMsg = message as any;
      this.emitStatus(statusMsg.status);
    }

    // Handle error messages
    if (message.type === 'error') {
      const errorMsg = message as any;
      this.emitError(errorMsg.error);
    }

    // Notify any generic message listeners (useful for UI updates)
    for (const listener of this.messageListeners) {
      try {
        listener(message);
      } catch (e) {
        // ignore listener errors
      }
    }
  }

  /**
   * Register a listener for all incoming daemon messages.
   */
  onMessage(callback: (message: AnyDaemonMessage) => void): void {
    this.messageListeners.push(callback);
  }

  /**
   * Wait for daemon to be ready
   */
  private waitForReady(timeout: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const startTime = Date.now();
      const checkInterval = setInterval(() => {
        if (Date.now() - startTime > timeout) {
          clearInterval(checkInterval);
          reject(new Error('Daemon startup timeout'));
          return;
        }

        // Try to send a ping message
        try {
          this.sendMessage({ type: 'ping' });
          clearInterval(checkInterval);
          resolve();
        } catch {
          // Not ready yet
        }
      }, 100);
    });
  }

  /**
   * Preload the runtime from the daemon to prepare for application startup
   * 
   * This sends a request to the daemon to get the runtime info early,
   * warming up the daemon and ensuring it's responsive before the application
   * tries to connect.
   */
  private async preloadRuntime(): Promise<void> {
    try {
      this.log('Preloading runtime from daemon...');
      
      const runtimeInfo = await this.sendMessageAndWait(
        { type: 'get_runtime_info' },
        10000 // 10 second timeout for initial runtime load
      );

      if (runtimeInfo.type === 'runtime_info') {
        this.log(`Runtime preloaded successfully: ${JSON.stringify(runtimeInfo.data).substring(0, 100)}...`);
        this.emitStatus('ready');
      } else {
        this.log(`Unexpected response type when preloading runtime: ${runtimeInfo.type}`);
      }
    } catch (error) {
      this.log(`Error preloading runtime: ${error instanceof Error ? error.message : String(error)}`);
      // Don't fail, just log the error - daemon is still usable for other operations
    }
  }

  /**
   * Listen for status changes
   */
  onStatusChanged(callback: (status: string) => void): void {
    this.statusCallbacks.push(callback);
  }

  /**
   * Listen for errors
   */
  onError(callback: (error: string) => void): void {
    this.errorCallbacks.push(callback);
  }

  /**
   * Emit status change event
   */
  private emitStatus(status: string): void {
    for (const callback of this.statusCallbacks) {
      callback(status);
    }
  }

  /**
   * Emit error event
   */
  private emitError(error: string): void {
    for (const callback of this.errorCallbacks) {
      callback(error);
    }
  }

  /**
   * Log a message
   */
  private log(message: string): void {
    if (this.outputChannel && this.config.showLogs) {
      this.outputChannel.appendLine(`[Daemon] ${message}`);
    }
  }

  /**
   * Find the daemon script in the workspace
   */
  private async findDaemonScript(workspaceRoot: string): Promise<string | undefined> {
    // Look for the daemon script in multiple locations
    // First check workspace-local daemon scripts, then check framework daemon
    const possiblePaths = [
      path.join(workspaceRoot, 'tool', 'daemon', 'jetleaf_daemon.dart'),
      path.join(workspaceRoot, '.dart_tool', 'jetleaf_daemon.dart'),
      path.join(workspaceRoot, 'bin', 'jetleaf_daemon.dart'),
    ];

    // Also check if jetleaf_daemon package is available in the workspace dependencies
    // This handles monorepo setups where jetleaf_daemon might be a sibling package
    const monorepoPath = path.join(workspaceRoot, '..', 'jetleaf_daemon', 'bin', 'jetleaf_daemon.dart');
    possiblePaths.push(monorepoPath);

    for (const p of possiblePaths) {
      try {
        // Await the stat call so the promise resolves and errors are caught properly
        await vscode.workspace.fs.stat(vscode.Uri.file(p));
        return p;
      } catch {
        // File doesn't exist
      }
    }

    return undefined;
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
