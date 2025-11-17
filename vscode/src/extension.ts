import * as vscode from 'vscode';
import { RuntimeViewProvider } from './views/runtimeView';

let statusBar: vscode.StatusBarItem | undefined;
let daemonManager: any | undefined;
let fileWatcher: any | undefined;
let outputChannel: vscode.OutputChannel | undefined;

/**
 * Activation function for the JetLeaf Dev Tools extension.
 * 
 * This function is called when:
 * 1. The extension is first loaded
 * 2. A workspace contains pubspec.yaml (from activationEvents)
 * 3. On VS Code startup if a JetLeaf project is open
 */
export async function activate(context: vscode.ExtensionContext) {
  try {
    // Create output channel for logging
    outputChannel = vscode.window.createOutputChannel('JetLeaf Dev Tools');
    outputChannel.appendLine('[JetLeaf] Extension activating...');
    outputChannel.appendLine(`[JetLeaf] Workspace: ${vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || 'No workspace'}`);

    // Check if this is a JetLeaf project (only jetleaf_devtool as dependency)
    if (!(await isJetLeafProject())) {
      outputChannel.appendLine('[JetLeaf] Not a JetLeaf project. Extension inactive.');
      return;
    }

    outputChannel.appendLine('[JetLeaf] JetLeaf project detected');
    // Minimal behavior: show notification and provide panel in bottom panel. Do not auto-start daemon or file watchers.
    vscode.window.showInformationMessage('🍃 JetLeaf project detected in workspace');

    // Create a small status bar indicator (only when detected)
    statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    statusBar.text = '🍃 JetLeaf';
    statusBar.tooltip = 'JetLeaf project detected';
    statusBar.command = 'jetleaf.showRuntimeInfo';
    statusBar.show();
    context.subscriptions.push(statusBar);

    // Register command to show the runtime panel in the bottom Panel area
      const showCmd = vscode.commands.registerCommand('jetleaf.showRuntimeInfo', async () => {
        // Prefer the provider's reveal fallback if available (this is immediate and
        // avoids relying on workbench commands which may fail in some layouts).
        try {
          if (RuntimeViewProvider.viewProvider) {
            try {
              RuntimeViewProvider.viewProvider.revealAsEditor();
              return;
            } catch (e) {
              // ignore and fallback to workbench commands
              outputChannel?.appendLine('[JetLeaf] revealAsEditor failed: ' + String(e));
            }
          }

          // Try to open and reveal the dedicated panel view (best-effort). Don't
          // show an instructional message to the user if this fails — instead log
          // and attempt the editor fallback below.
          try {
            await vscode.commands.executeCommand('workbench.action.openPanel');
            await vscode.commands.executeCommand('workbench.view.extension.jetleafPanel');
            await vscode.commands.executeCommand('workbench.views.panel.openView', 'jetleaf.runtimeView');
            return;
          } catch (e) {
            outputChannel?.appendLine('[JetLeaf] workbench reveal failed: ' + String(e));
          }

          // Final fallback: if we still don't have a visible view, create an editor
          // webview directly so the user always sees the runtime UI.
          try {
            const provider = RuntimeViewProvider.viewProvider;
            if (provider) {
              provider.revealAsEditor();
              return;
            }
          } catch (e) {
            outputChannel?.appendLine('[JetLeaf] final revealAsEditor attempt failed: ' + String(e));
          }

          // As a last resort, open the panel so the user can manually find the view.
          try {
            await vscode.commands.executeCommand('workbench.action.openPanel');
          } catch (_) {}
        } catch (e) {
          // Never show the 'Open the JetLeaf Runtime panel...' notification —
          // instead log the issue for debugging and keep the UI silent.
          outputChannel?.appendLine('[JetLeaf] showRuntimeInfo error: ' + String(e));
        }
      });
    context.subscriptions.push(showCmd);

    // Register the runtime view provider (panel view at bottom)
  const provider = new RuntimeViewProvider(context.extensionUri);
  context.subscriptions.push(vscode.window.registerWebviewViewProvider('jetleaf.runtimeView', provider));

  // Register a debug configuration provider for 'dart' to intercept run/debug
    const debugProvider: vscode.DebugConfigurationProvider = {
      async resolveDebugConfiguration(folder, config, token) {
        // Intercept only when inside a JetLeaf project
        if (!(await isJetLeafProject())) {
          return config;
        }

  // Build jl command from existing debug args (use `jl dev` for run/debug)
  const args = (config && config.args) ? config.args : [];
  const cmd = ['jl', 'dev', ...args].join(' ');
        const t = vscode.window.createTerminal('JetLeaf JL');
        t.show(true);
        t.sendText(cmd);
        outputChannel?.appendLine(`[JetLeaf] Intercepted debug/run - executed: ${cmd}`);

        // Returning undefined cancels default debug launch
        return undefined;
      }
    };

    context.subscriptions.push(vscode.debug.registerDebugConfigurationProvider('dart', debugProvider));

    // Register overrides for some common Dart commands to map to jl commands
    try {
      const existing = await vscode.commands.getCommands(true);
      if (!existing.includes('dart.run')) {
        const runOverride = vscode.commands.registerCommand('dart.run', async (...args: any[]) => {
          if (!(await isJetLeafProject())) return vscode.commands.executeCommand('dart.run', ...args);
          runJlCommand(['dev', ...flattenArgs(args)]);
        });
        context.subscriptions.push(runOverride);
      } else {
        outputChannel?.appendLine('[JetLeaf] dart.run command already provided by another extension; skipping override');
      }

      if (!existing.includes('dart.hotReload')) {
        const hotReloadOverride = vscode.commands.registerCommand('dart.hotReload', async (...args: any[]) => {
          if (!(await isJetLeafProject())) return vscode.commands.executeCommand('dart.hotReload', ...args);
          runJlCommand(['dev', 'reload', ...flattenArgs(args)]);
        });
        context.subscriptions.push(hotReloadOverride);
      } else {
        outputChannel?.appendLine('[JetLeaf] dart.hotReload command already provided by another extension; skipping override');
      }
      // Provide fallbacks for the common Dart run/debug commands if they are not present
      if (!existing.includes('dart.startDebugging')) {
        const startDebuggingOverride = vscode.commands.registerCommand('dart.startDebugging', async (...args: any[]) => {
          if (!(await isJetLeafProject())) return vscode.commands.executeCommand('dart.startDebugging', ...args);
          runJlCommand(['dev', ...flattenArgs(args)]);
        });
        context.subscriptions.push(startDebuggingOverride);
      } else {
        outputChannel?.appendLine('[JetLeaf] dart.startDebugging provided by another extension; skipping override');
      }

      if (!existing.includes('dart.startWithoutDebugging')) {
        const startNoDebugOverride = vscode.commands.registerCommand('dart.startWithoutDebugging', async (...args: any[]) => {
          if (!(await isJetLeafProject())) return vscode.commands.executeCommand('dart.startWithoutDebugging', ...args);
          runJlCommand(['dev', ...flattenArgs(args)]);
        });
        context.subscriptions.push(startNoDebugOverride);
      } else {
        outputChannel?.appendLine('[JetLeaf] dart.startWithoutDebugging provided by another extension; skipping override');
      }
    } catch (e) {
      outputChannel?.appendLine('[JetLeaf] Error checking existing commands: ' + String(e));
    }

  // runOverride/hotReloadOverride were pushed conditionally above
    const pauseCmd = vscode.commands.registerCommand('jetleaf.pause', async (...args: any[]) => {
      runJlCommand(['pause', ...flattenArgs(args)]);
    });
    context.subscriptions.push(pauseCmd);

    const runCmd = vscode.commands.registerCommand('jetleaf.runApp', async (...args: any[]) => {
      runJlCommand(['dev', ...flattenArgs(args)]);
      // notify view that we started (best-effort)
      try { RuntimeViewProvider.viewProvider?.postMessage({ type: 'started', url: '' }); } catch {}
    });
    context.subscriptions.push(runCmd);

    const stopCmd = vscode.commands.registerCommand('jetleaf.stopApp', async (...args: any[]) => {
      runJlCommand(['stop', ...flattenArgs(args)]);
      try { RuntimeViewProvider.viewProvider?.postMessage({ type: 'stopped' }); } catch {}
    });
    context.subscriptions.push(stopCmd);

    const refreshCmd = vscode.commands.registerCommand('jetleaf.refreshApp', async (...args: any[]) => {
      runJlCommand(['refresh', ...flattenArgs(args)]);
      try { RuntimeViewProvider.viewProvider?.postMessage({ type: 'refreshed' }); } catch {}
    });
    context.subscriptions.push(refreshCmd);

    const hotReloadCmd = vscode.commands.registerCommand('jetleaf.hotReload', async (...args: any[]) => {
      runJlCommand(['dev', 'reload', ...flattenArgs(args)]);
      try { RuntimeViewProvider.viewProvider?.postMessage({ type: 'hotReloaded' }); } catch {}
    });
    context.subscriptions.push(hotReloadCmd);

    // Helper to flatten arguments passed from various command invocations
    function flattenArgs(args: any[]): string[] {
      if (!args) return [];
      const out: string[] = [];
      for (const a of args) {
        if (Array.isArray(a)) out.push(...a.map(String));
        else if (typeof a === 'string') out.push(a);
        else if (a && typeof a === 'object' && a['args']) out.push(...(a['args'] as string[]));
        else out.push(String(a));
      }
      return out.filter((v) => v && v.length > 0);
    }

    function runJlCommand(parts: string[]) {
      const cmd = parts.join(' ');
      const t = vscode.window.createTerminal('JetLeaf JL');
      t.show(true);
      t.sendText(cmd);
      outputChannel?.appendLine(`[JetLeaf] Executed: ${cmd}`);
    }

    // Register simple handlers for view interactions (no daemon by default)
    context.subscriptions.push(vscode.commands.registerCommand('jetleaf.openWeb', async () => {
      vscode.window.showWarningMessage('JetLeaf: No runtime URL available (daemon not started)');
    }));

    context.subscriptions.push(vscode.commands.registerCommand('jetleaf.podSelected', async (podName: string) => {
      vscode.window.showInformationMessage(`JetLeaf: pod selected: ${podName} (no daemon connected)`);
    }));

  outputChannel.appendLine('[JetLeaf] Extension activated successfully');

  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    outputChannel?.appendLine(`[JetLeaf] Activation failed: ${message}`);
    vscode.window.showErrorMessage(`Failed to activate JetLeaf Dev Tools: ${message}`);
  }
}

/**
 * Deactivation function - called when the extension is disabled
 */
export async function deactivate() {
  if (outputChannel) {
    outputChannel.appendLine('[JetLeaf] Extension deactivating...');
  }

  // Clean up daemon
  if (daemonManager) {
    await daemonManager.stop();
  }

  // Clean up file watcher
  if (fileWatcher) {
    await fileWatcher.stop();
  }

  if (outputChannel) {
    outputChannel.appendLine('[JetLeaf] Extension deactivated');
    outputChannel.dispose();
  }
}

/**
 * Check if the current workspace is a JetLeaf project
 */
async function isJetLeafProject(): Promise<boolean> {
  const workspaceFolders = vscode.workspace.workspaceFolders;
  if (!workspaceFolders) {
    return false;
  }

  for (const folder of workspaceFolders) {
    const pubspecPath = vscode.Uri.joinPath(folder.uri, 'pubspec.yaml');
    try {
      // Check if pubspec.yaml exists
      await vscode.workspace.fs.stat(pubspecPath);
      // If stat succeeds, file exists
      // Read the file and look for any dependency that indicates a JetLeaf project
      try {
        const bytes = await vscode.workspace.fs.readFile(pubspecPath);
        const text = Buffer.from(bytes).toString('utf8');

        // Check specifically for jetleaf_devtool as a dependency or dev_dependency
        const devtoolPattern = /(^|\s)jetleaf_devtool\s*:\s*/mi;
        if (devtoolPattern.test(text)) {
          return true;
        }
      } catch (e) {
        // If we can't read/parse, fall back to existence of pubspec.yaml
        return true;
      }
    } catch {
      // File doesn't exist
    }
  }

  return false;
}

/**
 * Update the status bar item with current status
 */
function updateStatusBar(status: string) {
  if (!statusBar) {
    return;
  }

  const icons: { [key: string]: string } = {
    'ready': '$(debug-breakpoint-unsupported) JetLeaf Ready',
    'loading': '$(loading~spin) JetLeaf Loading',
    'running': '$(debug-start) JetLeaf Running',
    'stopped': '$(debug-stop) JetLeaf Stopped',
    'error': '$(error) JetLeaf Error',
  };

  statusBar.text = icons[status] || `JetLeaf ${status}`;
}

/**
 * Watch for pubspec.lock changes to detect when dart pub get is run
 * 
 * This allows the extension to detect and reinitialize when dependencies
 * are updated via `dart pub get` command
 */
function watchForPubspecLockChanges(context: vscode.ExtensionContext) {
  const workspaceFolders = vscode.workspace.workspaceFolders;
  if (!workspaceFolders) {
    return;
  }

  for (const folder of workspaceFolders) {
    const pubspecLockUri = vscode.Uri.joinPath(folder.uri, 'pubspec.lock');

    // Watch for changes to pubspec.lock
    const watcher = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(folder, 'pubspec.lock'),
      false, // ignoreCreateEvents
      false, // ignoreChangeEvents
      true   // ignoreDeleteEvents
    );

    watcher.onDidChange(async () => {
      outputChannel?.appendLine('[JetLeaf] pubspec.lock changed - dependencies may have been updated');
      
      // If daemon isn't started yet, try to start it. Otherwise request a refresh.
      try {
        if (!daemonManager) {
          // Create manager lazily and start it
          const config = vscode.workspace.getConfiguration('jetleaf');
          const daemonPort = config.get<number>('daemonPort', 9876);
          const showLogs = config.get<boolean>('showDaemonLogs', false);

          daemonManager = new (await import('./daemon/daemon_process_manager')).DaemonProcessManager({
            port: daemonPort,
            outputChannel,
            showLogs,
            extensionPath: context.extensionPath,
          });

          context.subscriptions.push(daemonManager);
          daemonManager.onError((e: any) => outputChannel?.appendLine(`[JetLeaf] Daemon error: ${e}`));
          daemonManager.onStatusChanged((s: any) => outputChannel?.appendLine(`[JetLeaf] Daemon status: ${s}`));
          outputChannel?.appendLine('[JetLeaf] Starting daemon due to pubspec.lock change...');
          await daemonManager.start();
        } else if (!daemonManager.isRunning) {
          outputChannel?.appendLine('[JetLeaf] Starting daemon due to pubspec.lock change...');
          await daemonManager.start();
        } else {
          // Daemon running - ask it to refresh
          daemonManager.sendMessage({
            type: 'command',
            command: 'refresh',
            id: `refresh_pubget_${Date.now()}`,
          });
          outputChannel?.appendLine('[JetLeaf] Requested runtime refresh after pub get');
        }
      } catch (error) {
        outputChannel?.appendLine(`[JetLeaf] Could not start or refresh daemon after pub get: ${error}`);
      }
    });

    context.subscriptions.push(watcher);
  }
}

