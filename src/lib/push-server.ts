import {
  createCipheriv,
  createECDH,
  createHmac,
  createPrivateKey,
  createSign,
  generateKeyPairSync,
  randomBytes,
} from "node:crypto";

export type WebPushSubscriptionRecord = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  deviceLabel?: string;
  platform?: string;
};

export type PushSendOutcome = {
  ok: boolean;
  status: "accepted_by_push_service" | "revoked" | "retryable_error" | "permanent_error" | "unconfigured";
  httpStatus?: number;
  reason?: string;
};

function base64UrlEncode(buf: Buffer | Uint8Array): string {
  return Buffer.from(buf)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlDecode(str: string): Buffer {
  const norm = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = "=".repeat((4 - (norm.length % 4)) % 4);
  return Buffer.from(norm + pad, "base64");
}

function hmacSha256(key: Buffer, data: Buffer): Buffer {
  return createHmac("sha256", key).update(data).digest();
}

function hkdfExtractAndExpand(salt: Buffer, ikm: Buffer, info: Buffer, length: number): Buffer {
  const prk = hmacSha256(salt, ikm);
  const okm = hmacSha256(prk, Buffer.concat([info, Buffer.from([1])]));
  return okm.subarray(0, length);
}

/**
 * Generates a fresh ES256 (P-256) VAPID keypair in URL-safe base64 format.
 * Useful for local setup or automated testing without external dependencies.
 */
export function generateVapidKeyPair(): { publicKey: string; privateKey: string } {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const pubJwk = publicKey.export({ format: "jwk" }) as { x: string; y: string };
  const privJwk = privateKey.export({ format: "jwk" }) as { d: string };
  const rawPub = Buffer.concat([
    Buffer.from([0x04]),
    base64UrlDecode(pubJwk.x),
    base64UrlDecode(pubJwk.y),
  ]);
  return {
    publicKey: base64UrlEncode(rawPub),
    privateKey: privJwk.d,
  };
}

export function getVapidConfig(): {
  configured: boolean;
  publicKey: string;
  privateKey: string;
  subject: string;
} {
  const publicKey = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY || "").trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || "").trim();
  const subject = (process.env.VAPID_SUBJECT || "mailto:reminders@august.local").trim();
  return {
    configured: Boolean(publicKey && privateKey),
    publicKey,
    privateKey,
    subject,
  };
}

/**
 * Builds an RFC 8292 VAPID Authorization header (`vapid t=<jwt>, k=<pub>`).
 */
export function buildVapidAuthHeader(
  endpoint: string,
  vapid: { publicKey: string; privateKey: string; subject: string },
  nowSec = Math.floor(Date.now() / 1000),
): string {
  const parsed = new URL(endpoint);
  const audience = `${parsed.protocol}//${parsed.host}`;
  const header = base64UrlEncode(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const payload = base64UrlEncode(
    Buffer.from(
      JSON.stringify({
        aud: audience,
        exp: nowSec + 12 * 3600,
        sub: vapid.subject,
      }),
    ),
  );
  const signingInput = `${header}.${payload}`;

  const rawPub = base64UrlDecode(vapid.publicKey);
  if (rawPub.length !== 65 || rawPub[0] !== 0x04) {
    throw new Error("Invalid VAPID public key format.");
  }
  const x = base64UrlEncode(rawPub.subarray(1, 33));
  const y = base64UrlEncode(rawPub.subarray(33, 65));
  const keyObj = createPrivateKey({
    key: {
      kty: "EC",
      crv: "P-256",
      x,
      y,
      d: vapid.privateKey,
    },
    format: "jwk",
  });

  const signer = createSign("SHA256");
  signer.update(signingInput);
  const sig = signer.sign({ key: keyObj, dsaEncoding: "ieee-p1363" });
  const jwt = `${signingInput}.${base64UrlEncode(sig)}`;
  return `vapid t=${jwt}, k=${vapid.publicKey}`;
}

/**
 * Encrypts a UTF-8 Web Push payload using RFC 8291 (`aes128gcm` content coding).
 */
export function encryptWebPushPayload(
  plaintext: string,
  clientPublicKeyB64Url: string,
  clientAuthB64Url: string,
): Buffer {
  const uaPublic = base64UrlDecode(clientPublicKeyB64Url);
  const authSecret = base64UrlDecode(clientAuthB64Url);
  if (uaPublic.length !== 65 || uaPublic[0] !== 0x04) {
    throw new Error("Invalid subscription p256dh key.");
  }
  if (authSecret.length !== 16) {
    throw new Error("Invalid subscription auth secret.");
  }

  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const ecdhSecret = ecdh.computeSecret(uaPublic);

  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0", "utf8"), uaPublic, asPublic]);
  const ikm = hkdfExtractAndExpand(authSecret, ecdhSecret, keyInfo, 32);

  const salt = randomBytes(16);
  const cek = hkdfExtractAndExpand(salt, ikm, Buffer.from("Content-Encoding: aes128gcm\0", "utf8"), 16);
  const nonce = hkdfExtractAndExpand(salt, ikm, Buffer.from("Content-Encoding: nonce\0", "utf8"), 12);

  const payloadBuf = Buffer.from(plaintext, "utf8");
  const padded = Buffer.concat([payloadBuf, Buffer.from([0x02])]); // RFC 8188 delimiter for final record

  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const encrypted = Buffer.concat([cipher.update(padded), cipher.final()]);
  const authTag = cipher.getAuthTag();

  // RFC 8188 header: salt (16) || rs (4, uint32be=4096) || idlen (1, 65) || keyid (asPublic, 65)
  const rsBuf = Buffer.alloc(4);
  rsBuf.writeUInt32BE(4096, 0);
  const header = Buffer.concat([salt, rsBuf, Buffer.from([asPublic.length]), asPublic]);

  return Buffer.concat([header, encrypted, authTag]);
}

/**
 * Validates that a push endpoint is an HTTPS URL (never exposes private endpoints in logs).
 */
export function isValidPushEndpoint(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Sends a single standards-based Web Push notification to one subscription.
 * Distinguishes push-service acceptance (201/200/202), stale subscription (404/410 -> revoked),
 * transient errors (429/5xx -> retryable), and unconfigured keys.
 * NEVER logs subscription endpoints or raw user content!
 */
export async function sendWebPush(
  subscription: WebPushSubscriptionRecord,
  payload: Record<string, unknown>,
  options: {
    ttlSeconds?: number;
    topic?: string;
    urgency?: "very-low" | "low" | "normal" | "high";
    vapid?: { publicKey: string; privateKey: string; subject: string };
    fetcher?: typeof fetch;
  } = {},
): Promise<PushSendOutcome> {
  const vapid = options.vapid || getVapidConfig();
  if (!vapid.publicKey || !vapid.privateKey) {
    return {
      ok: false,
      status: "unconfigured",
      reason: "VAPID keys are not configured on the server.",
    };
  }

  if (!isValidPushEndpoint(subscription.endpoint)) {
    return {
      ok: false,
      status: "permanent_error",
      reason: "Invalid push subscription endpoint.",
    };
  }

  try {
    const body = encryptWebPushPayload(
      JSON.stringify(payload),
      subscription.p256dh,
      subscription.auth,
    );
    const authorization = buildVapidAuthHeader(subscription.endpoint, vapid);
    const headers: Record<string, string> = {
      Authorization: authorization,
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: String(options.ttlSeconds ?? 3600),
      Urgency: options.urgency ?? "normal",
    };
    if (options.topic && /^[A-Za-z0-9_-]{1,32}$/.test(options.topic)) {
      headers.Topic = options.topic;
    }

    const doFetch = options.fetcher || fetch;
    const response = await doFetch(subscription.endpoint, {
      method: "POST",
      headers,
      body: new Uint8Array(body),
      signal: AbortSignal.timeout(10_000),
    });

    if (response.status >= 200 && response.status < 300) {
      return {
        ok: true,
        status: "accepted_by_push_service",
        httpStatus: response.status,
      };
    }

    if (response.status === 404 || response.status === 410) {
      return {
        ok: false,
        status: "revoked",
        httpStatus: response.status,
        reason: "Subscription expired or revoked by push service.",
      };
    }

    if (response.status === 429 || response.status >= 500) {
      return {
        ok: false,
        status: "retryable_error",
        httpStatus: response.status,
        reason: `Push service temporarily unavailable (HTTP ${response.status}).`,
      };
    }

    return {
      ok: false,
      status: "permanent_error",
      httpStatus: response.status,
      reason: `Push service rejected request (HTTP ${response.status}).`,
    };
  } catch (err) {
    return {
      ok: false,
      status: "retryable_error",
      reason: err instanceof Error ? err.message.slice(0, 120) : "Push network error.",
    };
  }
}
