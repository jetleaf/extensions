import * as vscode from 'vscode';

export class RuntimePanel {
  public static currentPanel: RuntimePanel | undefined;

  private readonly _panel: vscode.WebviewPanel;
  private readonly _extensionUri: vscode.Uri;

  public static createOrShow(extensionUri: vscode.Uri) {
    const column = vscode.ViewColumn.Beside;

    if (RuntimePanel.currentPanel) {
      RuntimePanel.currentPanel._panel.reveal(column);
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      'jetleafRuntime',
      'JetLeaf Runtime',
      column,
      {
        enableScripts: true,
        localResourceRoots: [vscode.Uri.joinPath(extensionUri, 'media')],
      }
    );

    RuntimePanel.currentPanel = new RuntimePanel(panel, extensionUri);
  }

  private constructor(panel: vscode.WebviewPanel, extensionUri: vscode.Uri) {
    this._panel = panel;
    this._extensionUri = extensionUri;

    this._panel.webview.html = this._getHtmlForWebview(this._panel.webview);

    this._panel.onDidDispose(() => this.dispose(), null, []);

    // Handle messages from the webview (user actions)
    this._panel.webview.onDidReceiveMessage((message) => {
      switch (message.command) {
        case 'pause':
          vscode.commands.executeCommand('jetleaf.pause');
          break;
        case 'stop':
          vscode.commands.executeCommand('jetleaf.stopApp');
          break;
        case 'refresh':
          vscode.commands.executeCommand('jetleaf.refreshApp');
          break;
        case 'selectPod':
          // Forward selection so the extension can request details and reply
          vscode.commands.executeCommand('jetleaf.podSelected', message.pod);
          break;
        case 'openWeb':
          vscode.commands.executeCommand('jetleaf.openWeb');
          break;
      }
    });
  }

  public dispose() {
    RuntimePanel.currentPanel = undefined;
    this._panel.dispose();
  }

  /**
   * Post a message into the webview. Use this to send pods, urls, details, etc.
   */
  public postMessage(message: any) {
    try {
      this._panel.webview.postMessage(message);
    } catch (e) {
      // ignore
    }
  }

  private _getHtmlForWebview(webview: vscode.Webview): string {
    // Basic two-column layout with control buttons at top-left
    const style = `
      .container { display: flex; height: 100%; font-family: sans-serif; }
      .left { width: 280px; border-right: 1px solid #ddd; padding: 12px; box-sizing: border-box; }
      .right { flex: 1; padding: 12px; box-sizing: border-box; }
      .controls { display:flex; gap:8px; margin-bottom:12px; }
      button { padding:6px 10px; }
      .pod-item { padding:8px; border-radius:4px; cursor:pointer; }
      .pod-item:hover { background:#f3f3f3; }
    `;

    // Initially no pods; left column will be empty list
    const html = `<!doctype html>
    <html lang="en">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <style>${style}</style>
    </head>
    <body>
      <div class="container">
        <div class="left">
          <div class="controls">
            <button id="pause">Pause</button>
            <button id="stop">Stop</button>
            <button id="refresh">Refresh</button>
          </div>
          <h3>Active Pods</h3>
          <div id="pods">
            <div class="pod-item">No active pods</div>
          </div>
        </div>
        <div class="right">
          <div class="header" style="display:flex;justify-content:space-between;align-items:center;">
            <div></div>
            <div><button id="viewWeb">View on web</button></div>
          </div>
          <div id="details">Select a pod to view</div>
        </div>
      </div>

      <script>
        const vscode = acquireVsCodeApi();
        const podsEl = document.getElementById('pods');
        const detailsEl = document.getElementById('details');

        document.getElementById('pause').addEventListener('click', () => vscode.postMessage({ command: 'pause' }));
        document.getElementById('stop').addEventListener('click', () => vscode.postMessage({ command: 'stop' }));
        document.getElementById('refresh').addEventListener('click', () => vscode.postMessage({ command: 'refresh' }));
        document.getElementById('viewWeb').addEventListener('click', () => vscode.postMessage({ command: 'openWeb' }));

        // Handle incoming messages from extension
        window.addEventListener('message', event => {
          const msg = event.data;
          if (!msg || !msg.type) return;

          if (msg.type === 'setPods') {
            const pods = msg.pods || [];
            podsEl.innerHTML = '';
            if (pods.length === 0) {
              podsEl.innerHTML = '<div class="pod-item">No active pods</div>';
            } else {
              for (const p of pods) {
                const d = document.createElement('div');
                d.className = 'pod-item';
                d.textContent = p;
                d.onclick = () => { vscode.postMessage({ command: 'selectPod', pod: p }); };
                podsEl.appendChild(d);
              }
            }
          }

          if (msg.type === 'setUrl') {
            // store or show url somewhere; for now update details header
            const url = msg.url || '';
            // show url in details area when no pod selected
            if (!detailsEl.dataset['pod']) {
              detailsEl.textContent = 'Web UI: ' + url;
            }
          }

          if (msg.type === 'podDetails') {
            const pod = msg.pod || '';
            const details = msg.details || '';
            detailsEl.dataset['pod'] = pod;
            detailsEl.innerHTML = '<h3>' + pod + '</h3><pre>' + JSON.stringify(details, null, 2) + '</pre>';
          }
        });
      </script>
    </body>
    </html>`;

    return html;
  }
}

export default RuntimePanel;
