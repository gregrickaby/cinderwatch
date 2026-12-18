// CDP message types shared by the tools scripts.
export interface CdpTarget {
  type: string
  webSocketDebuggerUrl: string
}

export interface CdpRemoteObject {
  value?: unknown
  description?: string
}

export interface CdpException {
  description: string
}

export interface CdpExceptionDetails {
  exception: CdpException
  text: string
  lineNumber: number
}

export interface CdpLogEntry {
  level: string
  text: string
}

export interface CdpParams {
  type?: string
  args?: CdpRemoteObject[]
  exceptionDetails?: CdpExceptionDetails
  entry?: CdpLogEntry
  payload?: string
}

export interface CdpError {
  code?: number
  message: string
}

export interface CdpEvaluateResult {
  result: CdpRemoteObject
  exceptionDetails?: CdpExceptionDetails
}

export interface CdpResult extends CdpEvaluateResult {
  data: string
}

export interface CdpMessage {
  id?: number
  method?: string
  params?: CdpParams
  result?: CdpResult
  error?: CdpError
}
