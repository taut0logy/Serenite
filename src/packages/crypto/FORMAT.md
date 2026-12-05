# Serenite crypto format, version 1

Normative. An implementation needs nothing else. Algorithms are WebCrypto's
(`crypto.subtle`); the package uses only `crypto.subtle`, `crypto.getRandomValues`,
`TextEncoder`, `TextDecoder` and `String.prototype.normalize` (NFKC).

## Encodings

- Binary values travel as base64url (RFC 4648 section 5) without padding.
  Decoders reject any other character, a length of 1 mod 4, and non-zero
  trailing bits.
- Text is UTF-8. Integers are single bytes.
- Every blob starts with a version byte. Version `0x01` is this document.
  `0x02` is reserved for Argon2id key wrapping. Any other version is rejected.

## Master key

32 random bytes (`getRandomValues`), generated once per user in the browser.
It is used directly for exactly two things: being wrapped (below) and being
sealed by the server in managed mode. Data is never encrypted under it.

## Key wrap (unchanged since M1)

The master key is wrapped twice, once per secret.

- `passphrase` secret: the passphrase is NFKC-normalised, then UTF-8 encoded.
  It is never trimmed. The `recovery` secret is the raw recovery bytes.
- `salt`: 16 random bytes, shared by both wraps, stored as `salt`.
- Key-encryption key (KEK): PBKDF2-HMAC-SHA256, 600,000 iterations, 256-bit
  output, PBKDF2 salt = `salt` followed by the UTF-8 bytes of the purpose
  (`passphrase` or `recovery`). The purpose keeps the two KEKs distinct.
- Seal: AES-256-GCM, 12-byte random IV, 128-bit tag, AAD = the version byte,
  plaintext = the 32-byte master key.
- Blob = `version | iv | ciphertext | tag` (1 + 12 + 32 + 16 = 61 bytes),
  stored as `passphraseWrapped` and `recoveryWrapped`.
- Opening fails with one undifferentiated error when the salt is not 16
  bytes, the unwrapped key is not 32 bytes, the blob is shorter than 29 bytes, the version is unknown, or
  authentication fails.

## Data key

`dataKey = HKDF-SHA256(ikm = master, salt = empty, info = UTF-8("serenite:data:v1"))`,
32 bytes, used as an AES-256-GCM key. Derived per call; never stored. A future
purpose uses a different `info`, never the raw master key.

## Data envelope

- IV: 12 random bytes per message. One data key encrypts far fewer than 2^32
  messages per user, which keeps random 96-bit IVs safe.
- AAD = `version | UTF-8(context)`.
- Envelope = `version | iv | ciphertext | tag`, minimum 29 bytes.
- `context` is a caller-defined, non-empty string of the form
  `<purpose>:<userId>[:<recordId>]`. Components are non-empty and must not
  contain `:` (the package's `makeContext` enforces this and throws `ContextError`). Encrypt and decrypt must be given the same
  string, so a blob cannot be replayed under another purpose, user or record.
  The context is not stored in the envelope.
- JSON helpers: plaintext is the UTF-8 of `JSON.stringify(value)`.

## Failure behavior

Decryption fails closed with one error type and no detail for: wrong key,
wrong context, any bit flipped, truncation below the minimum, unknown
version, invalid base64url, or (JSON helper) plaintext that is not valid
UTF-8 JSON. No partial plaintext is ever returned. Unwrapping failures use a
separate error (`UnlockError`) with the same property. Encrypt or wrap with a
master key that is not 32 bytes, or an empty context, is a programming error.

## Memory

No zeroization of keys or plaintext is done; JavaScript offers no reliable way to do it.

## Open item for M9

Measure PBKDF2 cost at 600,000 iterations on low-end phones, and confirm
WebCrypto HKDF, `TextDecoder` and `normalize` (NFKC) support in `react-native-quick-crypto` and the
Hermes runtime. If either fails, move
wrapping to Argon2id under version `0x02`.
