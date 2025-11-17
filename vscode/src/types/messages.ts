/**
 * Core IPC message types between VS Code extension and Dart daemon
 */

export interface DaemonMessage {
  type: string;
  id?: string;
  [key: string]: unknown;
}

export interface FileChangeMessage extends DaemonMessage {
  type: 'file_changed';
  path: string;
  changeType: 'created' | 'modified' | 'deleted';
}

export interface CommandMessage extends DaemonMessage {
  type: 'command';
  command: 'run' | 'stop' | 'refresh' | 'hot_reload';
  args?: Record<string, unknown>;
}

export interface RuntimeInfoRequest extends DaemonMessage {
  type: 'get_runtime_info';
}

export interface RuntimeInfoResponse extends DaemonMessage {
  type: 'runtime_info';
  data: {
    classesCount: number;
    methodsCount: number;
    fieldsCount: number;
    librariesCount: number;
    packagesCount: number;
    assetsCount: number;
    lastUpdated: number;
  };
}

export interface DaemonStatusMessage extends DaemonMessage {
  type: 'status';
  status: 'ready' | 'scanning' | 'error';
  message?: string;
}

export interface ErrorMessage extends DaemonMessage {
  type: 'error';
  error: string;
  code?: number;
}

export interface DaemonReadyMessage extends DaemonMessage {
  type: 'daemon_ready';
  port: number;
  timestamp: number;
}

export type AnyDaemonMessage = 
  | FileChangeMessage 
  | CommandMessage 
  | RuntimeInfoRequest 
  | RuntimeInfoResponse 
  | DaemonStatusMessage 
  | ErrorMessage
  | DaemonReadyMessage;
