import * as vscode from 'vscode';

export class RuntimeViewProvider implements vscode.WebviewViewProvider {
  public static viewProvider: RuntimeViewProvider | undefined;
  private _view?: vscode.WebviewView;
  private readonly _extensionUri: vscode.Uri;

  constructor(extensionUri: vscode.Uri) {
    this._extensionUri = extensionUri;
    RuntimeViewProvider.viewProvider = this;
  }

  public resolveWebviewView(webviewView: vscode.WebviewView, context: vscode.WebviewViewResolveContext, _token: vscode.CancellationToken) {
    this._view = webviewView;
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this._extensionUri, 'media')]
    };

    webviewView.webview.html = this._getHtml(webviewView.webview);

    webviewView.webview.onDidReceiveMessage((message) => {
      switch (message.command) {
        case 'run':
          vscode.commands.executeCommand('jetleaf.runApp');
          break;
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
          vscode.commands.executeCommand('jetleaf.podSelected', message.pod);
          break;
        case 'requestPods':
          vscode.commands.executeCommand('jetleaf.refreshApp');
          break;
        case 'openWeb':
          vscode.commands.executeCommand('jetleaf.openWeb');
          break;
      }
    });
  }

  public postMessage(message: any) {
    try {
      this._view?.webview.postMessage(message);
    } catch (e) {
      // ignore
    }
  }

  /**
   * If the WebviewView is not available (for example, VS Code didn't attach
   * the view to a visible panel because of layout or placement), create a
   * standalone WebviewPanel as a fallback so the user still sees the UI.
   */
  public revealAsEditor() {
    try {
      const panel = vscode.window.createWebviewPanel('jetleaf.runtimeView.editor', 'JetLeaf Runtime', { viewColumn: vscode.ViewColumn.Beside, preserveFocus: false }, {
        enableScripts: true,
        localResourceRoots: [vscode.Uri.joinPath(this._extensionUri, 'media')]
      });

      panel.webview.html = this._getHtml(panel.webview);

      panel.webview.onDidReceiveMessage((message) => {
        switch (message.command) {
          case 'run': vscode.commands.executeCommand('jetleaf.runApp'); break;
          case 'pause': vscode.commands.executeCommand('jetleaf.pause'); break;
          case 'stop': vscode.commands.executeCommand('jetleaf.stopApp'); break;
          case 'refresh': vscode.commands.executeCommand('jetleaf.refreshApp'); break;
          case 'selectPod': vscode.commands.executeCommand('jetleaf.podSelected', message.pod); break;
          case 'openWeb': vscode.commands.executeCommand('jetleaf.openWeb'); break;
          case 'requestPods': vscode.commands.executeCommand('jetleaf.refreshApp'); break;
        }
      });
    } catch (e) {
      // ignore errors; creating the editor fallback is best-effort
    }
  }

  private _getHtml(webview: vscode.Webview) {
    // Use the detailed design provided by the user for the runtime panel UI
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Jetleaf Runtime</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif; background: #1a1a1a; color: #e0e0e0; height: 100vh; overflow: hidden; }
        .container { display: flex; flex-direction: column; height: 100vh; }
        .top-row { display: flex; justify-content: space-between; align-items: center; padding: 16px 20px; background: #242424; border-bottom: 1px solid #333; gap: 16px; flex-shrink: 0; }
        .control-group { display: flex; gap: 8px; align-items: center; }
        .control-btn { width: 32px; height: 32px; border: 1px solid #333; background: #2a2a2a; border-radius: 6px; cursor: pointer; transition: all 0.2s ease; display: flex; align-items: center; justify-content: center; padding: 0; font-size: 16px; }
        .control-btn:hover { background: #333; border-color: #00d4ff; box-shadow: 0 0 12px rgba(0, 212, 255, 0.2); }
        .control-btn:active { transform: scale(0.95); }
        .control-btn:nth-child(1) { color: #00ff88; } .control-btn:nth-child(2) { color: #ffaa00; } .control-btn:nth-child(3) { color: #ff4444; } .control-btn:nth-child(4) { color: #00ccff; }
        .view-web-btn { padding: 8px 16px; background: linear-gradient(135deg, #00ff88 0%, #00cc66 100%); border: none; border-radius: 6px; cursor: pointer; color: #000; font-weight: 600; font-size: 12px; transition: all 0.2s ease; box-shadow: 0 4px 12px rgba(0, 255, 136, 0.3); display: flex; align-items: center; gap: 6px; }
        .view-web-btn:hover { transform: translateY(-2px); box-shadow: 0 6px 16px rgba(0, 255, 136, 0.4); }
        .view-web-btn:active { transform: scale(0.98); }
        .bottom-row { display: flex; flex: 1; gap: 0; min-height: 0; }
        .left-column { width: 300px; background: #1f1f1f; border-right: 1px solid #333; display: flex; flex-direction: column; overflow: hidden; }
        .search-bar { padding: 12px 16px; border-bottom: 1px solid #333; }
        .search-input { width: 100%; padding: 8px 12px; background: #2a2a2a; border: 1px solid #333; border-radius: 4px; color: #e0e0e0; font-size: 12px; transition: all 0.2s ease; }
        .search-input:focus { outline: none; border-color: #00d4ff; box-shadow: 0 0 8px rgba(0, 212, 255, 0.2); }
        .overview-btn { padding: 8px 12px; margin: 12px 16px 0 16px; background: #2a2a2a; border: 1px solid #333; border-radius: 4px; color: #00d4ff; font-size: 12px; font-weight: 500; cursor: pointer; transition: all 0.2s ease; }
        .overview-btn:hover { background: #333; border-color: #00d4ff; box-shadow: 0 0 8px rgba(0, 212, 255, 0.2); }
        .pods-list { flex: 1; overflow-y: auto; padding: 12px 0; }
        .pod-item { padding: 10px 16px; cursor: pointer; transition: all 0.2s ease; border-left: 2px solid transparent; color: #b0b0b0; font-size: 12px; display: flex; align-items: center; gap: 8px; }
        .pod-item:hover { background: #2a2a2a; color: #e0e0e0; }
        .pod-item.active { background: #2a3a4a; border-left-color: #00d4ff; color: #00d4ff; }
        .pod-status { width: 6px; height: 6px; border-radius: 50%; background: #00ff88; flex-shrink: 0; }
        .pod-item.inactive .pod-status { background: #ff4444; }
        .right-column { flex: 1; background: #1a1a1a; display: flex; flex-direction: column; overflow-y: auto; padding: 24px; }
        .content { display: none; } .content.active { display: block; }
        .default-view { display: none; } .default-view.active { display: block; }
        .pod-title { font-size: 20px; font-weight: 600; margin-bottom: 20px; color: #00d4ff; letter-spacing: -0.5px; }
        .metrics-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px; margin-bottom: 24px; }
        .metric-card { background: linear-gradient(135deg, #242424 0%, #2a2a2a 100%); border: 1px solid #333; border-radius: 12px; padding: 14px; transition: all 0.3s ease; position: relative; overflow: hidden; }
        .metric-card::before { content: ''; position: absolute; top: 0; left: 0; right: 0; height: 2px; background: linear-gradient(90deg, #00d4ff 0%, transparent 100%); opacity: 0; transition: opacity 0.3s ease; }
        .metric-card:hover { border-color: #00d4ff; box-shadow: 0 4px 16px rgba(0, 212, 255, 0.15); transform: translateY(-2px); }
        .metric-card:hover::before { opacity: 1; }
        .metric-label { color: #888; font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px; font-weight: 500; }
        .metric-value { font-size: 18px; font-weight: 700; color: #00ff88; letter-spacing: -0.5px; }
        .default-message { text-align: center; color: #666; font-size: 14px; padding: 40px 20px; }
        .default-title { font-size: 22px; font-weight: 600; margin-bottom: 12px; color: #e0e0e0; letter-spacing: -0.5px; }
        .default-subtitle { color: #888; font-size: 11px; margin-bottom: 24px; font-weight: 400; }
        .system-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 28px; }
        .stat-box { background: linear-gradient(135deg, #242424 0%, #2a2a2a 100%); border: 1px solid #333; border-radius: 12px; padding: 14px; text-align: center; transition: all 0.3s ease; position: relative; overflow: hidden; }
        .stat-box::before { content: ''; position: absolute; top: 0; left: 0; right: 0; height: 2px; background: linear-gradient(90deg, #00ff88 0%, transparent 100%); opacity: 0; transition: opacity 0.3s ease; }
        .stat-box:hover { border-color: #00ff88; box-shadow: 0 4px 16px rgba(0, 255, 136, 0.15); transform: translateY(-2px); }
        .stat-box:hover::before { opacity: 1; }
        .stat-number { font-size: 20px; font-weight: 700; color: #00ff88; margin-bottom: 6px; letter-spacing: -0.5px; }
        .stat-label { font-size: 10px; color: #888; text-transform: uppercase; letter-spacing: 0.5px; font-weight: 500; }
        ::-webkit-scrollbar { width: 8px; }
        ::-webkit-scrollbar-track { background: #1a1a1a; }
        ::-webkit-scrollbar-thumb { background: #444; border-radius: 4px; }
        ::-webkit-scrollbar-thumb:hover { background: #555; }
    </style>
</head>
<body>
    <div class="container">
        <!-- TOP ROW -->
        <div class="top-row">
            <div class="control-group">
                <button class="control-btn" id="runBtn" title="Run">▶</button>
                <button class="control-btn" id="pauseBtn" title="Pause">⏸</button>
                <button class="control-btn" id="stopBtn" title="Stop">⏹</button>
                <button class="control-btn" id="refreshBtn" title="Refresh">🔄</button>
            </div>
            <button class="view-web-btn" id="viewWebBtn">🌐 View on Web</button>
        </div>

        <!-- BOTTOM ROW -->
        <div class="bottom-row">
            <!-- LEFT COLUMN -->
            <div class="left-column">
                <div class="search-bar">
                    <input type="text" class="search-input" id="searchInput" placeholder="Search pods...">
                </div>
                <button class="overview-btn" id="overviewBtn">← Overview</button>
                <div class="pods-list" id="podsList"></div>
            </div>

            <!-- RIGHT COLUMN -->
            <div class="right-column">
                <!-- Default Overview View -->
                <div class="default-view active" id="overviewView">
                    <div class="default-title">Systems Overview</div>
                    <div class="default-subtitle">Real-time monitoring and management</div>
                    <div class="system-stats">
                        <div class="stat-box"><div class="stat-number">12</div><div class="stat-label">Total Pods</div></div>
                        <div class="stat-box"><div class="stat-number">8</div><div class="stat-label">Active</div></div>
                        <div class="stat-box"><div class="stat-number">87%</div><div class="stat-label">Health</div></div>
                    </div>
                    <div class="metrics-grid">
                        <div class="metric-card"><div class="metric-label">Avg CPU</div><div class="metric-value">42%</div></div>
                        <div class="metric-card"><div class="metric-label">Avg Memory</div><div class="metric-value">1.2 GB</div></div>
                        <div class="metric-card"><div class="metric-label">Uptime</div><div class="metric-value">98.5%</div></div>
                        <div class="metric-card"><div class="metric-label">Requests/s</div><div class="metric-value">2,847</div></div>
                    </div>
                </div>

                <!-- Pod Details View (hidden by default) -->
                <div class="content" id="podContent"></div>
            </div>
        </div>
    </div>

    <script>
        const vscode = acquireVsCodeApi();
        const pods = [
            { id: 1, name: 'user_service', status: 'active', cpu: 34, memory: 256, uptime: 99.2 },
            { id: 2, name: 'api_gateway', status: 'active', cpu: 45, memory: 512, uptime: 98.9 },
            { id: 3, name: 'database_handler', status: 'active', cpu: 28, memory: 1024, uptime: 99.5 },
            { id: 4, name: 'auth_service', status: 'inactive', cpu: 0, memory: 0, uptime: 0 },
            { id: 5, name: 'cache_manager', status: 'active', cpu: 12, memory: 128, uptime: 99.8 },
            { id: 6, name: 'notification_hub', status: 'active', cpu: 8, memory: 64, uptime: 97.2 },
            { id: 7, name: 'log_aggregator', status: 'active', cpu: 15, memory: 256, uptime: 98.1 },
            { id: 8, name: 'metrics_collector', status: 'inactive', cpu: 0, memory: 0, uptime: 0 },
        ];

    function formatPodName(name) {
      return name.split('_').map(function(word){ return word.charAt(0).toUpperCase() + word.slice(1); }).join('') + ' (' + name + ')';
    }

        function renderPods(filter = '') {
            const podsList = document.getElementById('podsList');
            podsList.innerHTML = '';
            const filtered = pods.filter(pod => pod.name.toLowerCase().includes(filter.toLowerCase()));
            filtered.forEach(pod => {
                const podEl = document.createElement('div');
                podEl.className = 'pod-item ' + (pod.status === 'active' ? '' : 'inactive');
                podEl.innerHTML = '<div class="pod-status"></div><span>' + formatPodName(pod.name) + '</span>';
                podEl.onclick = () => showPodDetails(pod);
                podsList.appendChild(podEl);
            });
        }

        function showPodDetails(pod) {
            const overviewView = document.getElementById('overviewView');
            const podContent = document.getElementById('podContent');
            overviewView.classList.remove('active');
            podContent.innerHTML = ' <div class="pod-title">' + formatPodName(pod.name) + '</div> <div class="metrics-grid"> <div class="metric-card"> <div class="metric-label">Status</div> <div class="metric-value" style="color: ' + (pod.status === 'active' ? '#00ff88' : '#ff4444') + '"> ' + (pod.status.charAt(0).toUpperCase() + pod.status.slice(1)) + ' </div> </div> <div class="metric-card"> <div class="metric-label">CPU Usage</div> <div class="metric-value">' + pod.cpu + '%</div> </div> <div class="metric-card"> <div class="metric-label">Memory</div> <div class="metric-value">' + pod.memory + ' MB</div> </div> <div class="metric-card"> <div class="metric-label">Uptime</div> <div class="metric-value">' + pod.uptime + '%</div> </div> </div>';
            podContent.classList.add('active');
        }

        function showOverview() { document.getElementById('overviewView').classList.add('active'); document.getElementById('podContent').classList.remove('active'); }

        document.getElementById('searchInput').addEventListener('input', (e) => renderPods(e.target.value));
        document.getElementById('overviewBtn').addEventListener('click', showOverview);
        document.getElementById('runBtn').addEventListener('click', () => vscode.postMessage({ command: 'run' }));
        document.getElementById('pauseBtn').addEventListener('click', () => vscode.postMessage({ command: 'pause' }));
        document.getElementById('stopBtn').addEventListener('click', () => vscode.postMessage({ command: 'stop' }));
        document.getElementById('refreshBtn').addEventListener('click', () => vscode.postMessage({ command: 'refresh' }));
        document.getElementById('viewWebBtn').addEventListener('click', () => vscode.postMessage({ command: 'openWeb' }));

        renderPods();

        window.addEventListener('message', event => {
            const msg = event.data;
            if (!msg || !msg.type) return;
          const viewWebBtn = document.getElementById('viewWebBtn');
          const podsListEl = document.getElementById('podsList');
          const overviewView = document.getElementById('overviewView');
          const podContent = document.getElementById('podContent');

          if (msg.type === 'setPods') {
            const items = Array.isArray(msg.pods) ? msg.pods : (msg.pods && msg.pods.items) || [];
            // replace pods array for UI
            while (pods.length) pods.pop();
            for (const it of items) pods.push({ id: 0, name: it, status: 'active', cpu: 0, memory: 0, uptime: 0 });
            renderPods();
            return;
          }

          if (msg.type === 'setUrl') {
            const url = msg.url || '';
            if (viewWebBtn) viewWebBtn.style.display = 'inline-flex';
            // store url on the view for later open
            (window as any)._jetleaf_url = url;
            return;
          }

          if (msg.type === 'podDetails') {
            const pod = msg.pod || {};
            // show pod details in the right column
            overviewView.classList.remove('active');
            podContent.classList.add('active');
            podContent.innerHTML = '<div class="pod-title">' + (pod.name || '') + '</div><pre>' + JSON.stringify(pod, null, 2) + '</pre>';
            return;
          }

          if (msg.type === 'started') {
            if (viewWebBtn) viewWebBtn.style.display = 'inline-flex';
            return;
          }

          if (msg.type === 'stopped') {
            if (viewWebBtn) viewWebBtn.style.display = 'none';
            return;
          }

          if (msg.type === 'refreshed') {
            // trigger a refresh animation or snackbar in the webview
            // for now we simply re-request pods
            vscode.postMessage({ command: 'requestPods' });
            return;
          }
        });
    </script>
</body>
</html>`;
  }
}
