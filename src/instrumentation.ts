import type { Instrumentation } from 'next'

/** Errors on the server: saved for the owner, who also gets a message about each new one. */
export const onRequestError: Instrumentation.onRequestError = async (err, request) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  try {
    const { alertError, pushReady, serverCall } = await import('./lib/notify')
    if (!pushReady) return
    const e = err as Error, path = request.path.split('?')[0]
    if (await serverCall<boolean>('server_log_error', { p_message: e.message, p_detail: e.stack ?? '', p_path: path })) await alertError(e.message, e.stack ?? '', path)
  } catch (x) { console.error('error log', x) }
}
