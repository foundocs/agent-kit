import { SetupError } from './setup.mjs';

export function cliError(error, command) {
  if (error instanceof SetupError) return { stage: error.stage, message: error.message, ...error.details };
  // Node's parseArgs diagnostics can contain private JSON or positional values.
  // Only show a bounded option name, never the whole diagnostic or argv.
  const input = message => ({ stage: 'input', message });
  if (error?.code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION') {
    const option = /^Unknown option '(-{1,2}[a-zA-Z][a-zA-Z0-9-]{0,63})'/.exec(error.message)?.[1];
    if (command === 'context' && (option === '--rules' || option === '--known-rules')) {
      return input(`${option} is not valid for context. Run call --rules --root ROOT --client HOST --session-id UUID separately.`);
    }
    if (option === '--batch' && command !== 'context') {
      return input(`--batch is not valid for ${/^[a-z-]{1,32}$/.test(command ?? '') ? command : 'this command'}. Batch questions use: foundocs context --root ROOT --client HOST --brief --batch -- "Q1" "Q2".`);
    }
    return input(`Unknown option${option ? ' ' + option : ''}. See foundocs --help.`);
  }
  if (error?.code === 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE') {
    const option = /^Option '(-{1,2}[a-zA-Z][a-zA-Z0-9-]{0,63})(?: <value>)?'/.exec(error.message)?.[1];
    return input(`Missing or invalid option value${option ? ' for ' + option : ''}. See foundocs --help.`);
  }
  if (error?.code === 'ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL') {
    return input('Unexpected positional argument. See foundocs --help.');
  }
  return unexpectedError(error);
}

// Only exact matches may reach stderr, even for codes supplied by a remote server.
const networkCodes = new Set([
  'EAI_AGAIN', 'EAI_FAIL', 'EAI_NONAME', 'ENOTFOUND', 'ENODATA', 'ESERVFAIL', 'EREFUSED',
  'ECONNREFUSED', 'ECONNRESET', 'ECONNABORTED', 'ETIMEDOUT', 'ETIMEOUT', 'EHOSTUNREACH',
  'EHOSTDOWN', 'ENETUNREACH', 'ENETDOWN', 'ENETRESET', 'EADDRNOTAVAIL',
  'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT', 'UND_ERR_SOCKET',
  'ERR_TLS_CERT_ALTNAME_INVALID', 'ERR_TLS_HANDSHAKE_TIMEOUT', 'ERR_SSL_WRONG_VERSION_NUMBER',
  'CERT_HAS_EXPIRED', 'CERT_NOT_YET_VALID', 'DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'CERT_UNTRUSTED',
]);
const filesystemCodes = new Set([
  'EACCES', 'EPERM', 'EROFS', 'ENOSPC', 'EDQUOT', 'EMFILE', 'ENFILE', 'EISDIR', 'ENOTDIR',
  'ELOOP', 'EEXIST', 'ENOTEMPTY', 'ENAMETOOLONG', 'EXDEV', 'EFBIG', 'EBUSY', 'EIO',
]);
const remoteCodes = new Set([
  'UNAUTHENTICATED', 'FORBIDDEN', 'RATE_LIMITED', 'REMOTE_HTTP_ERROR', 'REMOTE_PROTOCOL_ERROR',
  'INVALID_REMOTE_RESPONSE', 'OUTPUT_VALIDATION_ERROR', 'REQUEST_FAILED',
]);

function unexpectedError(error) {
  const doctor = 'Run foundocs doctor --root ROOT for diagnostics.';
  const preserved = 'existing files and saved credentials are preserved.';
  const network = code => ({ stage: 'network', code,
    message: `Network request failed (${code}). Check network access and sandbox network permissions. ${doctor}` });

  // Bound both depth and total work for cyclic causes and wide AggregateErrors.
  const pending = [error];
  const limit = 32;
  for (const current of pending) {
    if (!current || typeof current !== 'object') continue;
    const { code, data, cause, errors } = current;
    // A sandbox can deny a socket operation with the same errno as a file operation.
    const socketDenied = (code === 'EPERM' || code === 'EACCES') &&
      ['connect', 'getaddrinfo', 'listen', 'bind', 'sendto'].includes(current.syscall);
    if (networkCodes.has(code) || socketDenied) return network(code);
    if (filesystemCodes.has(code) || (code === 'ENOENT' && typeof current.path === 'string')) {
      return { stage: 'filesystem', code,
        message: `Filesystem operation failed (${code}). Check read/write permissions for the project folder and private Foundocs storage. Rerun with the required permission; ${preserved}` };
    }
    const category = data?.code;
    if (category === 'CONNECTION_ERROR' || category === 'REQUEST_TIMEOUT') return network(category);
    if (remoteCodes.has(category)) {
      return { stage: 'remote', code: category, message: `Remote MCP request failed (${category}). ${doctor}` };
    }
    if (cause && pending.length < limit) pending.push(cause);
    if (Array.isArray(errors)) {
      for (let i = 0; i < errors.length && pending.length < limit; i++) pending.push(errors[i]);
    }
  }
  return { stage: 'local', message: `Local operation failed. Check permissions and rerun; ${preserved} ${doctor}` };
}
