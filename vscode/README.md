# JetLeaf Dev Tools - VS Code Extension

A powerful VS Code extension that integrates with the JetLeaf framework, providing seamless development experience with:

- **Live Runtime Scanning**: Automatically maintains an in-memory Runtime object in a background Dart daemon
- **Hot Reload**: Reload code changes without restarting the application
- **File Watching**: Detects file changes and updates metadata incrementally
- **Command Integration**: Run, Stop, Refresh, and Hot Reload commands
- **Runtime Information**: View runtime metadata and discovered entities

## Features

- 🚀 Automatic daemon startup on JetLeaf project detection
- 📁 File system watching with incremental runtime updates
- ⚡ Commands for Run, Stop, Refresh, and Hot Reload
- 🔍 Real-time runtime information display
- 🐛 Debug daemon processes through VS Code output channel
- 🔄 Graceful fallback to local scanning if daemon unavailable

## Installation

1. Build the extension:
```bash
npm install
npm run compile
```

2. Package as .vsix:
```bash
npm install -g @vscode/vsce
vsce package
```

3. Install in VS Code:
   - Open VS Code
   - Go to Extensions (Ctrl+Shift+X / Cmd+Shift+X)
   - Click "Install from VSIX..."
   - Select the generated `.vsix` file

## Usage

The extension activates automatically when you open a folder containing `pubspec.yaml` with `jetleaf` dependency.

### Commands

- **JetLeaf: Run Application** - Start the application
- **JetLeaf: Stop Application** - Stop the running application
- **JetLeaf: Refresh Runtime Metadata** - Force a full runtime refresh
- **JetLeaf: Hot Reload** - Hot reload without full restart
- **JetLeaf: Show Runtime Information** - Display runtime stats
- **JetLeaf: Toggle Daemon Logs** - Show/hide daemon process logs

### Settings

Configure in VS Code settings (`.vscode/settings.json`):

```json
{
  "jetleaf.enableDaemon": true,
  "jetleaf.daemonPort": 9876,
  "jetleaf.autoRefreshOnChange": true,
  "jetleaf.showDaemonLogs": false,
  "jetleaf.excludePatterns": [
    "**/.dart_tool/**",
    "**/build/**",
    "**/output/**",
    "**/test/**"
  ]
}
```

## Architecture

See [ARCHITECTURE.md](./ARCHITECTURE.md) for detailed system design and communication protocol.

## Development

Build and watch for changes:
```bash
npm run watch
```

Run tests:
```bash
npm test
```

Lint code:
```bash
npm run lint
```

## License

See LICENSE in the root directory.
